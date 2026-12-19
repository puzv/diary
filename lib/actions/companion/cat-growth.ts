import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { LETTER_TEMPLATES_COPY } from "@/lib/copy/hachimi";
import { todayInDiaryZone } from "@/lib/entries";
import {
  CAT_PROMOTION_TIERS,
  MAX_COMPANION_LETTERS,
  STUDY_DAILY_FEED_LIMIT,
  STUDY_FEED_BASE_BOND,
  STUDY_FEED_BOWL_BONUS,
  STUDY_FEED_COOLDOWN_MS,
  STUDY_FEED_FISH_COST,
  normalizeCafeState,
  normalizeCompanionLetters,
  normalizeOwnedCat,
  normalizeOwnedCats,
  normalizeStudyFeedState,
  sanitizeCatNickname,
} from "@/lib/nook-catalog";
import { getPrisma } from "@/lib/prisma";

import {
  ACTIVE_CAT_TEMPLATE_CODES_ARR,
  CAFE_ESP_BASE_RATE_C_SQL,
  CAFE_VINYL_CAP_H_C_SQL,
  type FeedStudyCatsResult,
  type PromoteCatCardResult,
  REQUEST_ID_RE,
  type RenameCatResult,
  UUID_RE,
  barMultSumForCurSql,
  fetchExistingOpPayload,
  fetchExistingOpPayloadWithCats,
  opKeyCleanupSql,
  ownedCatsJsonSelectSql,
  runWithIdempotentOpRecovery,
  totalTipJarFishExprSql,
} from "./shared";

type FeedStudyRow = {
  payload: {
    fish?: number;
    bondGain?: number;
    usedBowlBonus?: boolean;
    fedCount?: number;
    studyFeedState?: unknown;
    cats?: unknown;
  } | null;
  cur_fish: number;
  study_count: number;
  used_today: number;
  cooldown_ms: number;
  maybe_raced?: boolean;
};

/**
 * Feeds all cats currently stationed in Study Nook (`-5 fish`, `+15` affection or `+18` with
 * `ceramic_bowl` on the floor). Strictly enforces `<= 3` feeds per Shanghai day and `>= 4h`
 * cooldown in a single idempotent PostgreSQL CTE.
 */
export async function runFeedStudyCats(requestId: string): Promise<FeedStudyCatsResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  const today = todayInDiaryZone();
  const nowMs = Date.now();

  const row = await runWithIdempotentOpRecovery<
    FeedStudyRow,
    NonNullable<FeedStudyRow["payload"]>
  >(
    async () => {
      const [res] = await getPrisma().$queryRaw<FeedStudyRow[]>`
        WITH cleanup AS (
          ${opKeyCleanupSql(user.id)}
        ), existing_op AS (
          SELECT "result_payload"
          FROM "companion_op_keys"
          WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
        ), snap_profile AS MATERIALIZED (
          SELECT p.ctid AS "snap_ctid"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
        ), cur AS MATERIALIZED (
          SELECT
            p.ctid AS "cur_ctid",
            p."owner_id",
            p."fish",
            p."study_cat_ids",
            p."roaming_cat_id",
            p."cafe_state",
            p."study_feed_state",
            CASE
              WHEN jsonb_typeof(p."study_cat_ids") = 'array' AND jsonb_array_length(p."study_cat_ids") > 0
              THEN (
                SELECT COUNT(*)::int
                FROM jsonb_array_elements_text(p."study_cat_ids") AS sid
                WHERE NOT (COALESCE(p."cafe_state"->'barSlots', '[]'::jsonb) @> jsonb_build_array(sid))
                  AND EXISTS (
                    SELECT 1
                    FROM "companion_cats" cc
                    WHERE cc."owner_id" = ${user.id}::uuid
                      AND cc."id"::text = sid
                      AND cc."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
                  )
              )
              WHEN p."roaming_cat_id" IS NOT NULL
                AND NOT (COALESCE(p."cafe_state"->'barSlots', '[]'::jsonb) @> jsonb_build_array(p."roaming_cat_id"::text))
                AND EXISTS (
                  SELECT 1
                  FROM "companion_cats" cc
                  WHERE cc."owner_id" = ${user.id}::uuid
                    AND cc."id" = p."roaming_cat_id"
                    AND cc."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
                )
              THEN 1
              ELSE 0
            END AS "study_count",
            CASE
              WHEN p."study_feed_state"->>'date' = ${today}
              THEN GREATEST(0, COALESCE((p."study_feed_state"->>'count')::int, 0))
              ELSE 0
            END AS "used_today",
            GREATEST(
              0::bigint,
              ${STUDY_FEED_COOLDOWN_MS}::bigint - (
                ${nowMs}::bigint - COALESCE((p."study_feed_state"->>'lastFedAtMs')::bigint, 0)
              )
            ) AS "cooldown_ms",
            (
              COALESCE(p."room_state"->'placed', '[]'::jsonb) @> '[{"kind":"ceramic_bowl","layer":"floor"}]'::jsonb
            ) AS "has_bowl"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
          FOR UPDATE
        ), bond_calc AS (
          SELECT
            c.*,
            CASE WHEN c."has_bowl" THEN ${STUDY_FEED_BASE_BOND + STUDY_FEED_BOWL_BONUS}::int ELSE ${STUDY_FEED_BASE_BOND}::int END AS "bond_gain"
          FROM cur c
        ), updated_profile AS (
          UPDATE "companion_profiles" p
          SET
            "fish" = p."fish" - ${STUDY_FEED_FISH_COST},
            "study_feed_state" = jsonb_build_object(
              'date', ${today},
              'count', bc."used_today" + 1,
              'lastFedAtMs', ${nowMs}::bigint
            ),
            "updated_at" = CURRENT_TIMESTAMP
          FROM bond_calc bc
          WHERE p."owner_id" = bc."owner_id"
            AND NOT EXISTS (SELECT 1 FROM existing_op)
            AND bc."study_count" > 0
            AND bc."fish" >= ${STUDY_FEED_FISH_COST}
            AND p."fish" >= ${STUDY_FEED_FISH_COST}
            AND bc."used_today" < ${STUDY_DAILY_FEED_LIMIT}
            AND bc."cooldown_ms" = 0
          RETURNING p."fish", p."study_feed_state", p."study_cat_ids", p."roaming_cat_id", p."cafe_state", bc."bond_gain", bc."has_bowl"
        ), updated_cats AS (
          UPDATE "companion_cats" c
          SET
            "affection" = c."affection" + up."bond_gain",
            "updated_at" = CURRENT_TIMESTAMP
          FROM updated_profile up
          WHERE c."owner_id" = ${user.id}::uuid
            AND c."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
            AND NOT (COALESCE(up."cafe_state"->'barSlots', '[]'::jsonb) @> jsonb_build_array(c."id"::text))
            AND (
              (
                jsonb_typeof(up."study_cat_ids") = 'array'
                AND jsonb_array_length(up."study_cat_ids") > 0
                AND c."id"::text IN (SELECT jsonb_array_elements_text(up."study_cat_ids"))
              )
              OR (
                (jsonb_typeof(up."study_cat_ids") IS DISTINCT FROM 'array' OR jsonb_array_length(up."study_cat_ids") = 0)
                AND up."roaming_cat_id" IS NOT NULL
                AND c."id" = up."roaming_cat_id"
              )
            )
          RETURNING c."id"
        ), cats_snapshot AS (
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
                  WHEN EXISTS (SELECT 1 FROM updated_cats uc WHERE uc."id" = c."id") THEN (SELECT "bond_gain" FROM updated_profile LIMIT 1)
                  ELSE 0
                END,
                'createdAt', to_char(c."created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
              )
              ORDER BY c."created_at" ASC
            ),
            '[]'::jsonb
          ) AS "cats"
          FROM "companion_cats" c
          WHERE c."owner_id" = ${user.id}::uuid
            AND c."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
        ), saved_op AS (
          INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
          SELECT
            ${user.id}::uuid,
            ${requestId},
            'FEED_STUDY_CATS',
            jsonb_build_object(
              'fish', up."fish",
              'bondGain', up."bond_gain",
              'usedBowlBonus', up."has_bowl",
              'fedCount', (SELECT COUNT(*)::int FROM updated_cats),
              'studyFeedState', up."study_feed_state",
              'cats', (SELECT "cats" FROM cats_snapshot)
            )
          FROM updated_profile up
          RETURNING "result_payload"
        )
        SELECT
          COALESCE(
            (SELECT "result_payload" FROM existing_op),
            (SELECT "result_payload" FROM saved_op)
          ) AS "payload",
          COALESCE((SELECT "fish" FROM cur), 0) AS "cur_fish",
          COALESCE((SELECT "study_count" FROM cur), 0) AS "study_count",
          COALESCE((SELECT "used_today" FROM cur), 0) AS "used_today",
          COALESCE((SELECT "cooldown_ms" FROM cur), 0)::double precision AS "cooldown_ms",
          ((SELECT "snap_ctid" FROM snap_profile) IS DISTINCT FROM (SELECT "cur_ctid" FROM cur)) AS "maybe_raced"
      `;
      return res;
    },
    async () => ({
      payload: await fetchExistingOpPayload<NonNullable<FeedStudyRow["payload"]>>(user.id, requestId),
      cur_fish: 0,
      study_count: 0,
      used_today: 0,
      cooldown_ms: 0,
    }),
  );

  if (row?.payload && typeof row.payload.fish === "number") {
    revalidatePath("/hachimi");
    return {
      ok: true,
      fish: row.payload.fish,
      bondGain: typeof row.payload.bondGain === "number" ? row.payload.bondGain : STUDY_FEED_BASE_BOND,
      usedBowlBonus: Boolean(row.payload.usedBowlBonus),
      fedCount: typeof row.payload.fedCount === "number" ? row.payload.fedCount : 1,
      studyFeedState: normalizeStudyFeedState(row.payload.studyFeedState, today),
      cats: normalizeOwnedCats(row.payload.cats),
      serverNowMs: nowMs,
    };
  }

  if ((row?.study_count ?? 0) === 0) {
    return { ok: false, message: "书房里现在没有小猫，先请一只小猫回书房伴读再喂鱼饼吧。" };
  }
  if ((row?.used_today ?? 0) >= STUDY_DAILY_FEED_LIMIT) {
    return { ok: false, message: `今天已经喂饱 ${STUDY_DAILY_FEED_LIMIT} 次啦，明天再来投喂小鱼饼吧。` };
  }
  const cooldownMs = row?.cooldown_ms ?? 0;
  if (cooldownMs > 0) {
    const mins = Math.ceil(cooldownMs / 60_000);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return {
      ok: false,
      message: `小猫刚吃过鱼饼还在消化呢，约 ${h > 0 ? `${h} 小时 ${m} 分钟` : `${m} 分钟`}后再喂吧。`,
    };
  }
  return {
    ok: false,
    message: `小鱼干不足 ${STUDY_FEED_FISH_COST} 🐟，可以去街角猫咖收小费罐或招待熟客赚鱼干。`,
  };
}

type PromoteCatRow = {
  payload: {
    fish?: number;
    cat?: unknown;
    letters?: unknown;
    nextLabel?: string;
    cafeState?: unknown;
  } | null;
  cats: unknown;
  cat_found: boolean;
  already_maxed: boolean;
  need_bond: number;
  need_fish: number;
  cur_bond: number;
  cur_fish: number;
  maybe_raced?: boolean;
};

/**
 * Promotes an owned cat card one real tier upward (`N -> R -> SR -> SSR -> UR -> UR Wax Seal`)
 * by spending required affection + dried fish, banking any accrued Cafe tip jar fish first if the
 * cat is currently on bar duty, and delivering a keepsake paw-print letter in one CTE.
 */
export async function runPromoteCatCard(
  requestId: string,
  catId: string,
): Promise<PromoteCatCardResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }
  if (!UUID_RE.test(catId)) {
    return { ok: false, message: "未找到对应的小猫档案。" };
  }

  const today = todayInDiaryZone();
  const nowMs = Date.now();
  const [tierN, tierR, tierSR, tierSSR, tierUR, tierWax] = CAT_PROMOTION_TIERS;
  const promoTitleTemplate = LETTER_TEMPLATES_COPY.promotion.formatTitle("__TIER_LABEL__");
  const waxDateLabel = `${today} · ${LETTER_TEMPLATES_COPY.waxSeal.locationSuffix}`;
  const promoDateLabel = `${today} · ${LETTER_TEMPLATES_COPY.promotion.locationSuffix}`;

  const row = await runWithIdempotentOpRecovery<
    PromoteCatRow,
    NonNullable<PromoteCatRow["payload"]>
  >(
    async () => {
      const [res] = await getPrisma().$queryRaw<PromoteCatRow[]>`
        WITH cleanup AS (
          ${opKeyCleanupSql(user.id)}
        ), existing_op AS (
          SELECT "result_payload"
          FROM "companion_op_keys"
          WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
        ), snap_profile AS MATERIALIZED (
          SELECT p.ctid AS "snap_ctid"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
        ), locked_profile AS MATERIALIZED (
          SELECT
            p.ctid AS "cur_ctid",
            p."owner_id",
            p."fish",
            p."letters",
            p."cafe_state",
            CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>0 ELSE NULL END AS "bar0",
            CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>1 ELSE NULL END AS "bar1",
            LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'espresso')::int, 1))) AS "esp_lv",
            LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'vinyl')::int, 1))) AS "vin_lv"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
          FOR UPDATE
        ), tip_calc AS (
          SELECT
            c."owner_id",
            c."cafe_state",
            c."bar0",
            c."bar1",
            ${CAFE_ESP_BASE_RATE_C_SQL} AS "base_rate",
            ${CAFE_VINYL_CAP_H_C_SQL} AS "cap_h",
            ${barMultSumForCurSql(user.id)} AS "mult_sum"
          FROM locked_profile c
        ), banked AS (
          SELECT
            t."owner_id",
            t."cafe_state",
            t."bar0",
            t."bar1",
            ${totalTipJarFishExprSql(nowMs)} AS "new_banked_fish"
          FROM tip_calc t
        ), locked_cat AS MATERIALIZED (
          SELECT
            c."id",
            c."owner_id",
            c."name",
            c."rarity",
            c."craft",
            c."has_wax_seal",
            c."affection"
          FROM "companion_cats" c
          JOIN locked_profile lp ON lp."owner_id" = c."owner_id"
          WHERE c."owner_id" = ${user.id}::uuid
            AND c."id" = ${catId}::uuid
            AND c."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
          FOR UPDATE OF c
        ), target AS (
          SELECT
            c."id",
            c."name",
            c."rarity",
            c."craft",
            c."has_wax_seal",
            c."affection",
            p."fish",
            p."letters",
            CASE
              WHEN c."rarity" = 'N' THEN ${tierN.nextBond}::int
              WHEN c."rarity" = 'R' THEN ${tierR.nextBond}::int
              WHEN c."rarity" = 'SR' THEN ${tierSR.nextBond}::int
              WHEN c."rarity" = 'SSR' THEN ${tierSSR.nextBond}::int
              WHEN c."rarity" = 'UR' AND NOT c."has_wax_seal" THEN ${tierUR.nextBond}::int
              ELSE 0
            END AS "req_bond",
            CASE
              WHEN c."rarity" = 'N' THEN ${tierN.nextFish}::int
              WHEN c."rarity" = 'R' THEN ${tierR.nextFish}::int
              WHEN c."rarity" = 'SR' THEN ${tierSR.nextFish}::int
              WHEN c."rarity" = 'SSR' THEN ${tierSSR.nextFish}::int
              WHEN c."rarity" = 'UR' AND NOT c."has_wax_seal" THEN ${tierUR.nextFish}::int
              ELSE 0
            END AS "req_fish",
            CASE
              WHEN c."rarity" = 'N' THEN 'R'
              WHEN c."rarity" = 'R' THEN 'SR'
              WHEN c."rarity" = 'SR' THEN 'SSR'
              WHEN c."rarity" = 'SSR' THEN 'UR'
              ELSE 'UR'
            END AS "next_rarity",
            CASE
              WHEN c."rarity" = 'N' THEN 'paper'
              WHEN c."rarity" = 'R' THEN 'silver'
              WHEN c."rarity" = 'SR' THEN 'holo'
              WHEN c."rarity" = 'SSR' THEN 'gold'
              ELSE 'gold'
            END AS "next_craft",
            (c."rarity" = 'UR' AND NOT c."has_wax_seal") AS "next_wax_seal",
            CASE
              WHEN c."rarity" = 'N' THEN ${tierR.label}
              WHEN c."rarity" = 'R' THEN ${tierSR.label}
              WHEN c."rarity" = 'SR' THEN ${tierSSR.label}
              WHEN c."rarity" = 'SSR' THEN ${tierUR.label}
              ELSE ${tierWax.label}
            END AS "next_label"
          FROM locked_cat c
          JOIN locked_profile p ON p."owner_id" = c."owner_id"
        ), new_letter_cte AS (
          SELECT
            t."id",
            CASE
              WHEN t."next_wax_seal" THEN 'wax_seal_' || t."id"::text
              ELSE 'promo_' || t."id"::text || '_' || regexp_replace(t."next_label", '\s+', '', 'g')
            END AS "lid",
            CASE
              WHEN t."next_wax_seal" THEN jsonb_build_object(
                'id', 'wax_seal_' || t."id"::text,
                'kind', 'wax_seal',
                'tag', ${LETTER_TEMPLATES_COPY.waxSeal.tag},
                'title', ${LETTER_TEMPLATES_COPY.waxSeal.title},
                'body', ${LETTER_TEMPLATES_COPY.waxSeal.body},
                'fromCatId', t."id"::text,
                'fromCatName', t."name",
                'date', ${waxDateLabel},
                'unread', true,
                'giftFish', 25,
                'giftClaimed', false
              )
              ELSE jsonb_build_object(
                'id', 'promo_' || t."id"::text || '_' || regexp_replace(t."next_label", '\s+', '', 'g'),
                'kind', 'promotion',
                'tag', ${LETTER_TEMPLATES_COPY.promotion.tag},
                'title', replace(${promoTitleTemplate}, '__TIER_LABEL__', t."next_label"),
                'body', ${LETTER_TEMPLATES_COPY.promotion.body},
                'fromCatId', t."id"::text,
                'fromCatName', t."name",
                'date', ${promoDateLabel},
                'unread', true,
                'giftFish', 10,
                'giftClaimed', false
              )
            END AS "letter_obj"
          FROM target t
        ), updated_cat AS (
          UPDATE "companion_cats" c
          SET
            "rarity" = t."next_rarity",
            "craft" = t."next_craft",
            "has_wax_seal" = CASE WHEN t."next_wax_seal" THEN true ELSE c."has_wax_seal" END,
            "affection" = c."affection" - t."req_bond",
            "updated_at" = CURRENT_TIMESTAMP
          FROM target t
          WHERE c."owner_id" = ${user.id}::uuid
            AND c."id" = t."id"
            AND NOT EXISTS (SELECT 1 FROM existing_op)
            AND NOT (t."rarity" = 'UR' AND t."has_wax_seal")
            AND t."affection" >= t."req_bond"
            AND c."affection" >= t."req_bond"
            AND t."fish" >= t."req_fish"
          RETURNING
            c."id"::text AS "id",
            c."template_code",
            c."name",
            c."art_style",
            c."rarity",
            c."craft",
            c."has_wax_seal",
            c."nature_label",
            c."favorite_food",
            c."solar_term",
            c."copies",
            c."affection",
            to_char(c."created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at"
        ), updated_profile AS (
          UPDATE "companion_profiles" p
          SET
            "fish" = p."fish" - t."req_fish",
            "cafe_state" = CASE
              WHEN t."id"::text = b."bar0" OR t."id"::text = b."bar1"
              THEN (
                CASE WHEN jsonb_typeof(b."cafe_state") = 'object' THEN b."cafe_state" ELSE '{}'::jsonb END
              ) || jsonb_build_object(
                'bankedFish', b."new_banked_fish",
                'jarUpdatedAtMs', ${nowMs}::bigint
              )
              ELSE p."cafe_state"
            END,
            "letters" = CASE
              WHEN EXISTS (
                SELECT 1
                FROM jsonb_array_elements(
                  CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
                ) AS elem
                WHERE elem->>'id' = nl."lid"
              ) THEN CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
              ELSE (
                SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
                FROM (
                  SELECT item
                  FROM jsonb_array_elements(
                    jsonb_build_array(nl."letter_obj") ||
                    CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
                  ) WITH ORDINALITY AS arr(item, ord)
                  ORDER BY ord ASC
                  LIMIT ${MAX_COMPANION_LETTERS}
                ) sub
              )
            END,
            "updated_at" = CURRENT_TIMESTAMP
          FROM target t
          JOIN new_letter_cte nl ON nl."id" = t."id"
          JOIN updated_cat uc ON uc."id" = t."id"::text
          JOIN banked b ON b."owner_id" = p."owner_id"
          WHERE p."owner_id" = ${user.id}::uuid
            AND p."fish" >= t."req_fish"
          RETURNING p."fish", p."letters", p."cafe_state", t."next_label"
        ), saved_op AS (
          INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
          SELECT
            ${user.id}::uuid,
            ${requestId},
            'PROMOTE_CAT',
            jsonb_build_object(
              'fish', up."fish",
              'letters', up."letters",
              'cafeState', up."cafe_state",
              'nextLabel', up."next_label",
              'cat', jsonb_build_object(
                'id', uc."id",
                'templateCode', uc."template_code",
                'name', uc."name",
                'artStyle', uc."art_style",
                'rarity', uc."rarity",
                'craft', uc."craft",
                'hasWaxSeal', uc."has_wax_seal",
                'natureLabel', uc."nature_label",
                'favoriteFood', uc."favorite_food",
                'solarTerm', uc."solar_term",
                'copies', uc."copies",
                'affection', uc."affection",
                'createdAt', uc."created_at"
              )
            )
          FROM updated_profile up
          CROSS JOIN updated_cat uc
          RETURNING "result_payload"
        ), owned_cats AS (
          ${ownedCatsJsonSelectSql(user.id)}
        )
        SELECT
          COALESCE(
            (SELECT "result_payload" FROM existing_op),
            (SELECT "result_payload" FROM saved_op)
          ) AS "payload",
          (SELECT "cats" FROM owned_cats) AS "cats",
          EXISTS(SELECT 1 FROM target) AS "cat_found",
          COALESCE((SELECT ("rarity" = 'UR' AND "has_wax_seal") FROM target), false) AS "already_maxed",
          COALESCE((SELECT "req_bond" FROM target), 0) AS "need_bond",
          COALESCE((SELECT "req_fish" FROM target), 0) AS "need_fish",
          COALESCE((SELECT "affection" FROM target), 0) AS "cur_bond",
          COALESCE((SELECT "fish" FROM target), 0) AS "cur_fish",
          ((SELECT "snap_ctid" FROM snap_profile) IS DISTINCT FROM (SELECT "cur_ctid" FROM locked_profile)) AS "maybe_raced"
      `;
      return res;
    },
    async () => {
      const replay = await fetchExistingOpPayloadWithCats<NonNullable<PromoteCatRow["payload"]>>(
        user.id,
        requestId,
      );
      return {
        ...replay,
        cat_found: true,
        already_maxed: false,
        need_bond: 0,
        need_fish: 0,
        cur_bond: 0,
        cur_fish: 0,
      };
    },
  );

  const payload = row?.payload;
  const cat = payload ? normalizeOwnedCat(payload.cat) : null;
  if (payload && cat && typeof payload.fish === "number") {
    const ownedCats = normalizeOwnedCats(row.cats).map((c) => (c.id === cat.id ? cat : c));
    revalidatePath("/hachimi");
    return {
      ok: true,
      fish: payload.fish,
      cat,
      letters: normalizeCompanionLetters(payload.letters),
      nextLabel: typeof payload.nextLabel === "string" ? payload.nextLabel : "新卡阶",
      cafeState: payload.cafeState
        ? normalizeCafeState(payload.cafeState, ownedCats, today, nowMs)
        : undefined,
      serverNowMs: nowMs,
    };
  }

  if (!row?.cat_found) return { ok: false, message: "未找到对应的小猫档案。" };
  if (row.already_maxed) return { ok: false, message: "这只小猫已臻 UR 传世火漆满阶啦。" };
  if (row.cur_bond < row.need_bond) {
    return { ok: false, message: `还差 ${row.need_bond - row.cur_bond} 💛 好感度才能装裱晋升。` };
  }
  return { ok: false, message: `小鱼干不足，装裱晋升需要 ${row.need_fish} 🐟。` };
}

/**
 * Renames an owned cat once it has reached `R` rarity or above (single SQL UPDATE).
 */
export async function runRenameCompanionCat(
  catId: string,
  rawName: string,
): Promise<RenameCatResult> {
  const { user } = await requireUser();
  if (!UUID_RE.test(catId)) {
    return { ok: false, message: "未找到对应的小猫档案。" };
  }
  const cleanName = sanitizeCatNickname(rawName);
  if (!cleanName) {
    return { ok: false, message: "请输入 1–10 个字的小猫昵称。" };
  }

  const [row] = await getPrisma().$queryRaw<{ id: string; name: string }[]>`
    UPDATE "companion_cats"
    SET
      "name" = ${cleanName},
      "updated_at" = CURRENT_TIMESTAMP
    WHERE "owner_id" = ${user.id}::uuid
      AND "id" = ${catId}::uuid
      AND "template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
      AND "rarity" <> 'N'
    RETURNING "id"::text AS "id", "name"
  `;

  if (!row?.id) {
    return { ok: false, message: "专属改名需小猫达到 R 阶及以上才能解锁。" };
  }

  revalidatePath("/hachimi");
  return { ok: true, catId: row.id, name: row.name };
}
