import { todayInDiaryZone } from "@/lib/entries";
import {
  type CafeState,
  type CompanionLetter,
  DAILY_CHECKIN_STUDY_BOND,
  MAX_COMPANION_LETTERS,
  type NookInventory,
  type NookRoomState,
  type OwnedCompanionCat,
  type StudyFeedState,
  buildReunionLetter,
  buildWelcomeLetter,
  calendarDaysBetween,
  normalizeCafeState,
  normalizeCompanionLetters,
  normalizeInventory,
  normalizeOwnedCats,
  normalizeRoomState,
  normalizeStudyCatIds,
  normalizeStudyFeedState,
} from "@/lib/nook-catalog";
import { getPrisma } from "@/lib/prisma";

export type CompanionSummary = {
  stamps: number;
  fish: number;
  unopenedPacks: number;
  activeThemeId: string;
  lastAppCheckinDate: string | null;
  newlyCheckedIn: boolean;
  today: string;
  serverNowMs: number;
  roamingCatId: string | null;
  studyCatIds: string[];
  studyFeedState: StudyFeedState;
  cafeState: CafeState;
  letters: CompanionLetter[];
  cats: OwnedCompanionCat[];
  inventory: NookInventory;
  roomState: NookRoomState;
};

type BootstrapRow = {
  stamps: number;
  fish: number;
  unopened_packs: number;
  active_theme_id: string;
  last_app_checkin_date: string | null;
  prev_nook_visit_date: string | null;
  newly_checked_in: boolean;
  roaming_cat_id: string | null;
  study_cat_ids: unknown;
  study_feed_state: unknown;
  cafe_state: unknown;
  letters: unknown;
  cats: unknown;
  inventory: unknown;
  room_state: unknown;
};

/**
 * Loads `/hachimi` currency, owned cats, multi-cat study placement, isolated Cat Cafe
 * state, paw-print letters, and room layout while atomically applying today's login
 * supply (`+1 stamp`, `+10 fish`, and `+8` affection for Study cats) in one PostgreSQL CTE.
 */
export async function getHachimiBootstrap(ownerId: string): Promise<CompanionSummary> {
  const today = todayInDiaryZone();
  const nowMs = Date.now();

  const [row] = await getPrisma().$queryRaw<BootstrapRow[]>`
    WITH prev AS (
      SELECT
        "last_app_checkin_date",
        to_char("last_nook_visit_date", 'YYYY-MM-DD') AS "prev_nook_visit_date"
      FROM "companion_profiles"
      WHERE "owner_id" = ${ownerId}::uuid
    ), upserted AS (
      INSERT INTO "companion_profiles" (
        "owner_id",
        "stamps",
        "fish",
        "unopened_packs",
        "last_app_checkin_date",
        "last_nook_visit_date"
      )
      VALUES (
        ${ownerId}::uuid,
        1,
        10,
        1,
        ${today}::date,
        ${today}::date
      )
      ON CONFLICT ("owner_id") DO UPDATE
      SET
        "stamps" = "companion_profiles"."stamps" + CASE
          WHEN "companion_profiles"."last_app_checkin_date" IS DISTINCT FROM ${today}::date THEN 1
          ELSE 0
        END,
        "fish" = "companion_profiles"."fish" + CASE
          WHEN "companion_profiles"."last_app_checkin_date" IS DISTINCT FROM ${today}::date THEN 10
          ELSE 0
        END,
        "last_app_checkin_date" = ${today}::date,
        "last_nook_visit_date" = ${today}::date,
        "updated_at" = CASE
          WHEN "companion_profiles"."last_app_checkin_date" IS DISTINCT FROM ${today}::date
            OR "companion_profiles"."last_nook_visit_date" IS DISTINCT FROM ${today}::date
          THEN CURRENT_TIMESTAMP
          ELSE "companion_profiles"."updated_at"
        END
      RETURNING
        "stamps",
        "fish",
        "unopened_packs",
        "active_theme_id",
        to_char("last_app_checkin_date", 'YYYY-MM-DD') AS "last_app_checkin_date",
        "roaming_cat_id"::text AS "roaming_cat_id",
        "study_cat_ids",
        "study_feed_state",
        "cafe_state",
        "letters",
        "inventory",
        "room_state"
    ), checkin_gate AS (
      SELECT ((SELECT "last_app_checkin_date" FROM prev) IS DISTINCT FROM ${today}::date) AS "just_checked_in"
    ), checkin_bond AS (
      UPDATE "companion_cats" c
      SET
        "affection" = c."affection" + ${DAILY_CHECKIN_STUDY_BOND},
        "updated_at" = CURRENT_TIMESTAMP
      FROM upserted u
      CROSS JOIN checkin_gate g
      WHERE g."just_checked_in"
        AND c."owner_id" = ${ownerId}::uuid
        AND (
          (
            jsonb_typeof(u."study_cat_ids") = 'array'
            AND jsonb_array_length(u."study_cat_ids") > 0
            AND c."id"::text IN (SELECT jsonb_array_elements_text(u."study_cat_ids"))
          )
          OR (
            (jsonb_typeof(u."study_cat_ids") IS DISTINCT FROM 'array' OR jsonb_array_length(u."study_cat_ids") = 0)
            AND u."roaming_cat_id" IS NOT NULL
            AND c."id"::text = u."roaming_cat_id"
          )
        )
      RETURNING c."id"
    ), owned_cats AS (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'id', c."id"::text,
            'templateCode', c."template_code",
            'name', c."name",
            'artStyle', c."art_style",
            'rarity', c."rarity",
            'craft', c."craft",
            'hasWaxSeal', c."has_wax_seal",
            'natureLabel', c."nature_label",
            'favoriteFood', c."favorite_food",
            'solarTerm', c."solar_term",
            'copies', c."copies",
            'affection', c."affection" + CASE
              WHEN EXISTS (SELECT 1 FROM checkin_bond cb WHERE cb."id" = c."id") THEN ${DAILY_CHECKIN_STUDY_BOND}
              ELSE 0
            END,
            'createdAt', to_char(c."created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          )
          ORDER BY c."created_at" ASC
        ),
        '[]'::jsonb
      ) AS "cats"
      FROM "companion_cats" c
      WHERE c."owner_id" = ${ownerId}::uuid
    )
    SELECT
      u."stamps",
      u."fish",
      u."unopened_packs",
      u."active_theme_id",
      u."last_app_checkin_date",
      (SELECT "prev_nook_visit_date" FROM prev) AS "prev_nook_visit_date",
      (SELECT "just_checked_in" FROM checkin_gate) AS "newly_checked_in",
      u."roaming_cat_id",
      u."study_cat_ids",
      u."study_feed_state",
      u."cafe_state",
      u."letters",
      (SELECT "cats" FROM owned_cats) AS "cats",
      u."inventory",
      u."room_state"
    FROM upserted u
  `;

  if (!row) {
    const inventory = normalizeInventory(null);
    return {
      stamps: 1,
      fish: 10,
      unopenedPacks: 1,
      activeThemeId: "cozy_study_journal",
      lastAppCheckinDate: today,
      newlyCheckedIn: true,
      today,
      serverNowMs: nowMs,
      roamingCatId: null,
      studyCatIds: [],
      studyFeedState: normalizeStudyFeedState(null, today),
      cafeState: normalizeCafeState(null, [], today, nowMs),
      letters: [],
      cats: [],
      inventory,
      roomState: normalizeRoomState(null, inventory),
    };
  }

  const inventory = normalizeInventory(row.inventory);
  const cats = normalizeOwnedCats(row.cats);
  const cafeState = normalizeCafeState(row.cafe_state, cats, today, nowMs);
  const cafeCatIdSet = new Set(cafeState.barSlots.filter((id): id is string => Boolean(id)));
  const studyCatIds = normalizeStudyCatIds(row.study_cat_ids, row.roaming_cat_id, cats, cafeCatIdSet);
  const roamingCatId = studyCatIds[0] ?? null;
  const studyFeedState = normalizeStudyFeedState(row.study_feed_state, today);

  let letters = normalizeCompanionLetters(row.letters);
  const autoNewLetters: CompanionLetter[] = [];

  if (cats.length > 0) {
    const leadCat =
      cats.find((c) => c.id === studyCatIds[0]) ??
      cats.find((c) => c.id === row.roaming_cat_id) ??
      cats[0];

    const hasWelcome = letters.some((l) => l.kind === "welcome");
    if (!hasWelcome) {
      autoNewLetters.push(buildWelcomeLetter(leadCat, today));
    }

    const daysAway = calendarDaysBetween(row.prev_nook_visit_date, today);
    if (daysAway >= 3 && !letters.some((l) => l.id === `reunion_${today}`)) {
      autoNewLetters.push(buildReunionLetter(leadCat, today, daysAway));
    }
  }

  if (autoNewLetters.length > 0) {
    letters = [...autoNewLetters, ...letters].slice(0, MAX_COMPANION_LETTERS);
    await getPrisma().$executeRaw`
      UPDATE "companion_profiles"
      SET
        "letters" = ${JSON.stringify(letters)}::jsonb,
        "last_reunion_date" = CASE
          WHEN ${autoNewLetters.some((l) => l.kind === "reunion")}::boolean THEN ${today}::date
          ELSE "last_reunion_date"
        END,
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "owner_id" = ${ownerId}::uuid
    `;
  }

  return {
    stamps: Number(row.stamps),
    fish: Number(row.fish),
    unopenedPacks: Number(row.unopened_packs),
    activeThemeId: row.active_theme_id,
    lastAppCheckinDate: row.last_app_checkin_date,
    newlyCheckedIn: Boolean(row.newly_checked_in),
    today,
    serverNowMs: nowMs,
    roamingCatId,
    studyCatIds,
    studyFeedState,
    cafeState,
    letters,
    cats,
    inventory,
    roomState: normalizeRoomState(row.room_state, inventory),
  };
}
