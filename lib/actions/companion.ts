"use server";

import { randomInt, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import { getCurrentSessionUser, requireUser } from "@/lib/auth";
import { LETTER_TEMPLATES_COPY } from "@/lib/copy/hachimi";
import { todayInDiaryZone } from "@/lib/entries";
import {
  ALL_CAFE_RECIPES,
  CAFE_DAILY_ORDER_LIMIT,
  CAFE_EQUIP_META,
  CAFE_REGULARS,
  CAT_PROMOTION_TIERS,
  type CafeEquipId,
  type CafeState,
  type CompanionLetter,
  DAILY_CHECKIN_STUDY_BOND,
  DUPLICATE_CAT_FISH_BONUS,
  FLOORINGS,
  type FlooringId,
  MAX_COMPANION_LETTERS,
  MAX_STUDY_CATS,
  NookCatalog,
  type NookInventory,
  type NookItemKind,
  type NookRoomState,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
  STUDY_DAILY_FEED_LIMIT,
  STUDY_FEED_BASE_BOND,
  STUDY_FEED_BOWL_BONUS,
  STUDY_FEED_COOLDOWN_MS,
  STUDY_FEED_FISH_COST,
  type StudyFeedState,
  WALLPAPERS,
  type WallpaperId,
  normalizeCafeState,
  normalizeCompanionLetters,
  normalizeInventory,
  normalizeOwnedCat,
  normalizeOwnedCats,
  normalizeStudyCatIds,
  normalizeStudyFeedState,
  rollCatCardTemplate,
  sanitizeCatNickname,
  validateRoomStateStructure,
} from "@/lib/nook-catalog";
import { getPrisma } from "@/lib/prisma";
import { currentSolarTerm } from "@/lib/solar-terms";

const REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DailyCheckinResult =
  | { ok: false }
  | { ok: true; justClaimed: boolean; today: string };

export type ConvertStampResult =
  | { ok: true; stamps: number; fish: number; unopenedPacks: number }
  | { ok: false; message: string };

/**
 * Non-blocking daily check-in called in browser idle time so opening or saving
 * diary pages never waits on companion supply settlement.
 * Also applies `+8` affection to stationed Study cats once per Shanghai calendar day.
 */
export async function claimDailySupplyAction(): Promise<DailyCheckinResult> {
  const user = await getCurrentSessionUser();
  if (!user) {
    return { ok: false };
  }

  const today = todayInDiaryZone();
  const [row] = await getPrisma().$queryRaw<{ just_claimed: boolean }[]>`
    WITH upserted AS (
      INSERT INTO "companion_profiles" (
        "owner_id",
        "stamps",
        "fish",
        "unopened_packs",
        "last_app_checkin_date"
      )
      VALUES (
        ${user.id}::uuid,
        1,
        10,
        1,
        ${today}::date
      )
      ON CONFLICT ("owner_id") DO UPDATE
      SET
        "stamps" = "companion_profiles"."stamps" + 1,
        "fish" = "companion_profiles"."fish" + 10,
        "last_app_checkin_date" = ${today}::date,
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "companion_profiles"."last_app_checkin_date" IS DISTINCT FROM ${today}::date
      RETURNING "owner_id", "study_cat_ids", "roaming_cat_id"
    ), checkin_bond AS (
      UPDATE "companion_cats" c
      SET
        "affection" = c."affection" + ${DAILY_CHECKIN_STUDY_BOND},
        "updated_at" = CURRENT_TIMESTAMP
      FROM upserted u
      WHERE c."owner_id" = ${user.id}::uuid
        AND (
          (
            jsonb_typeof(u."study_cat_ids") = 'array'
            AND jsonb_array_length(u."study_cat_ids") > 0
            AND c."id"::text IN (SELECT jsonb_array_elements_text(u."study_cat_ids"))
          )
          OR (
            (jsonb_typeof(u."study_cat_ids") IS DISTINCT FROM 'array' OR jsonb_array_length(u."study_cat_ids") = 0)
            AND u."roaming_cat_id" IS NOT NULL
            AND c."id" = u."roaming_cat_id"
          )
        )
    )
    SELECT EXISTS(SELECT 1 FROM upserted) AS "just_claimed"
  `;

  const justClaimed = Boolean(row?.just_claimed);
  if (justClaimed) {
    revalidatePath("/hachimi");
  }

  return { ok: true, justClaimed, today };
}

type ConvertRow = {
  payload: {
    stamps?: number;
    fish?: number;
    unopenedPacks?: number;
  } | null;
};

/**
 * Idempotently converts 1 Cat Stamp into 10 Dried Fish in a single atomic
 * PostgreSQL CTE using `(owner_id, request_id)` as the retry key.
 */
export async function convertStampToFishAction(requestId: string): Promise<ConvertStampResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  const [row] = await getPrisma().$queryRaw<ConvertRow[]>`
    WITH cleanup AS (
      DELETE FROM "companion_op_keys"
      WHERE ("owner_id", "request_id") IN (
        SELECT "owner_id", "request_id"
        FROM "companion_op_keys"
        WHERE "owner_id" = ${user.id}::uuid
          AND "created_at" < CURRENT_TIMESTAMP - interval '7 days'
        ORDER BY "created_at" ASC
        LIMIT 30
      )
    ), existing_op AS (
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
    ), updated_profile AS (
      UPDATE "companion_profiles"
      SET
        "stamps" = "stamps" - 1,
        "fish" = "fish" + 10,
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "owner_id" = ${user.id}::uuid
        AND "stamps" >= 1
        AND NOT EXISTS (SELECT 1 FROM existing_op)
      RETURNING "stamps", "fish", "unopened_packs"
    ), saved_op AS (
      INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
      SELECT
        ${user.id}::uuid,
        ${requestId},
        'CONVERT_STAMP',
        jsonb_build_object('stamps', "stamps", 'fish', "fish", 'unopenedPacks', "unopened_packs")
      FROM updated_profile
      ON CONFLICT ("owner_id", "request_id") DO NOTHING
      RETURNING "result_payload"
    )
    SELECT COALESCE(
      (SELECT "result_payload" FROM existing_op),
      (SELECT "result_payload" FROM saved_op)
    ) AS "payload"
  `;

  const payload = row?.payload;
  if (!payload || typeof payload.stamps !== "number" || typeof payload.fish !== "number") {
    return { ok: false, message: "猫猫印章不足 1 枚。" };
  }

  revalidatePath("/hachimi");
  return {
    ok: true,
    stamps: payload.stamps,
    fish: payload.fish,
    unopenedPacks: typeof payload.unopenedPacks === "number" ? payload.unopenedPacks : 1,
  };
}

export type BuyNookEntryResult =
  | { ok: true; fish: number; inventory: NookInventory }
  | { ok: false; message: string };

type BuyNookRow = {
  payload: {
    fish?: number;
    inventory?: unknown;
  } | null;
  already_owned: boolean;
  current_fish: number;
};

/**
 * Idempotently unlocks a shop wallpaper, flooring tile, or furniture item using
 * dried fish in a single atomic PostgreSQL CTE keyed by `(owner_id, request_id)`.
 */
export async function buyNookShopEntryAction(
  requestId: string,
  targetType: "wall" | "floor" | "item",
  targetId: string,
): Promise<BuyNookEntryResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  let invKey: "ownedWalls" | "ownedFloors" | "ownedItems";
  let price = 0;

  if (targetType === "wall" && targetId in WALLPAPERS) {
    invKey = "ownedWalls";
    price = WALLPAPERS[targetId as WallpaperId].price;
  } else if (targetType === "floor" && targetId in FLOORINGS) {
    invKey = "ownedFloors";
    price = FLOORINGS[targetId as FlooringId].price;
  } else if (targetType === "item" && targetId in NookCatalog) {
    invKey = "ownedItems";
    price = NookCatalog[targetId as NookItemKind].price;
  } else {
    return { ok: false, message: "未找到指定的商店物品。" };
  }

  if (price <= 0) {
    return { ok: false, message: "该物品已是默认拥有，无需购买。" };
  }

  const targetJson = JSON.stringify([targetId]);

  const [row] = await getPrisma().$queryRaw<BuyNookRow[]>`
    WITH existing_op AS (
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
    ), cur_profile AS (
      SELECT "fish", "inventory"
      FROM "companion_profiles"
      WHERE "owner_id" = ${user.id}::uuid
    ), updated_profile AS (
      UPDATE "companion_profiles"
      SET
        "fish" = "fish" - ${price},
        "inventory" = jsonb_set(
          CASE WHEN jsonb_typeof("inventory") = 'object' THEN "inventory" ELSE '{}'::jsonb END,
          ARRAY[${invKey}]::text[],
          COALESCE("inventory"->${invKey}, '[]'::jsonb) || ${targetJson}::jsonb,
          true
        ),
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "owner_id" = ${user.id}::uuid
        AND "fish" >= ${price}
        AND NOT (COALESCE("inventory"->${invKey}, '[]'::jsonb) @> ${targetJson}::jsonb)
        AND NOT EXISTS (SELECT 1 FROM existing_op)
      RETURNING "fish", "inventory"
    ), saved_op AS (
      INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
      SELECT
        ${user.id}::uuid,
        ${requestId},
        'BUY_NOOK_ITEM',
        jsonb_build_object('fish', "fish", 'inventory', "inventory")
      FROM updated_profile
      ON CONFLICT ("owner_id", "request_id") DO NOTHING
      RETURNING "result_payload"
    )
    SELECT
      COALESCE(
        (SELECT "result_payload" FROM existing_op),
        (SELECT "result_payload" FROM saved_op)
      ) AS "payload",
      COALESCE((SELECT (COALESCE("inventory"->${invKey}, '[]'::jsonb) @> ${targetJson}::jsonb) FROM cur_profile), false) AS "already_owned",
      COALESCE((SELECT "fish" FROM cur_profile), 0) AS "current_fish"
  `;

  if (row?.payload && typeof row.payload.fish === "number") {
    revalidatePath("/hachimi");
    return {
      ok: true,
      fish: row.payload.fish,
      inventory: normalizeInventory(row.payload.inventory),
    };
  }

  if (row?.already_owned) {
    return { ok: false, message: "你已经拥有这件物品啦。" };
  }

  const currentFish = row?.current_fish ?? 0;
  return {
    ok: false,
    message: `小鱼干不足，还差 ${Math.max(1, price - currentFish)} 🐟。`,
  };
}

export type SaveNookRoomResult =
  | { ok: true; state: NookRoomState }
  | { ok: false; message: string };

const FULL_CATALOG_INVENTORY: NookInventory = {
  ownedWalls: Object.keys(WALLPAPERS) as WallpaperId[],
  ownedFloors: Object.keys(FLOORINGS) as FlooringId[],
  ownedItems: Object.keys(NookCatalog) as NookItemKind[],
};

/**
 * Validates room layout geometry and enforces server-side ownership containment
 * in one PostgreSQL UPDATE before saving `room_state`.
 */
export async function saveNookRoomStateAction(rawState: unknown): Promise<SaveNookRoomResult> {
  const { user } = await requireUser();
  const validated = validateRoomStateStructure(rawState, FULL_CATALOG_INVENTORY);
  if (!validated.ok) {
    return { ok: false, message: validated.error };
  }

  const { state } = validated;
  const requiredWalls = WALLPAPERS[state.wallpaperId].price > 0 ? [state.wallpaperId] : [];
  const requiredFloors = FLOORINGS[state.flooringId].price > 0 ? [state.flooringId] : [];
  const requiredItems = state.placed
    .filter((item) => NookCatalog[item.kind].price > 0)
    .map((item) => item.kind);

  const [row] = await getPrisma().$queryRaw<{ saved: boolean }[]>`
    WITH updated AS (
      UPDATE "companion_profiles"
      SET
        "room_state" = ${JSON.stringify(state)}::jsonb,
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "owner_id" = ${user.id}::uuid
        AND COALESCE("inventory"->'ownedWalls', '[]'::jsonb) @> ${JSON.stringify(requiredWalls)}::jsonb
        AND COALESCE("inventory"->'ownedFloors', '[]'::jsonb) @> ${JSON.stringify(requiredFloors)}::jsonb
        AND COALESCE("inventory"->'ownedItems', '[]'::jsonb) @> ${JSON.stringify(requiredItems)}::jsonb
      RETURNING "owner_id"
    )
    SELECT EXISTS(SELECT 1 FROM updated) AS "saved"
  `;

  if (!row?.saved) {
    return { ok: false, message: "保存失败：房间中包含尚未解锁的家具或装修。" };
  }

  revalidatePath("/hachimi");
  return { ok: true, state };
}

export type PullCatPackResult =
  | {
      ok: true;
      stamps: number;
      fish: number;
      unopenedPacks: number;
      roamingCatId: string | null;
      studyCatIds: string[];
      isDuplicate: boolean;
      fishBonus: number;
      cat: OwnedCompanionCat;
    }
  | { ok: false; message: string };

type PullCatPackRow = {
  payload: {
    stamps?: number;
    fish?: number;
    unopenedPacks?: number;
    roamingCatId?: string | null;
    studyCatIds?: unknown;
    isDuplicate?: boolean;
    fishBonus?: number;
    cat?: unknown;
  } | null;
  current_stamps: number;
  current_packs: number;
};

/**
 * Atomically opens 1 foil booster pack (spending either 1 unopened pack or 7 cat stamps)
 * and upserts the drawn cat into `companion_cats` in a single idempotent PostgreSQL CTE.
 */
export async function pullCatBoosterPackAction(
  requestId: string,
  payMode: "pack" | "stamps",
): Promise<PullCatPackResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }
  if (payMode !== "pack" && payMode !== "stamps") {
    return { ok: false, message: "无效的拆包方式。" };
  }

  const packCost = payMode === "pack" ? 1 : 0;
  const stampCost = payMode === "stamps" ? STAMP_PACK_COST : 0;
  const drawn = rollCatCardTemplate(payMode, randomInt(0, 100));
  const solarTerm = currentSolarTerm(todayInDiaryZone())?.name ?? "冬至";
  const newCatId = randomUUID();

  const [row] = await getPrisma().$queryRaw<PullCatPackRow[]>`
    WITH cleanup AS (
      DELETE FROM "companion_op_keys"
      WHERE ("owner_id", "request_id") IN (
        SELECT "owner_id", "request_id"
        FROM "companion_op_keys"
        WHERE "owner_id" = ${user.id}::uuid
          AND "created_at" < CURRENT_TIMESTAMP - interval '7 days'
        ORDER BY "created_at" ASC
        LIMIT 30
      )
    ), existing_op AS (
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
    ), cur_profile AS (
      SELECT "stamps", "fish", "unopened_packs"
      FROM "companion_profiles"
      WHERE "owner_id" = ${user.id}::uuid
    ), prev_cat AS (
      SELECT "id"
      FROM "companion_cats"
      WHERE "owner_id" = ${user.id}::uuid AND "template_code" = ${drawn.templateCode}
    ), dup_flag AS (
      SELECT
        EXISTS(SELECT 1 FROM prev_cat) AS "is_dup",
        (SELECT "id" FROM prev_cat LIMIT 1) AS "prev_id"
    ), updated_profile AS (
      UPDATE "companion_profiles"
      SET
        "unopened_packs" = "unopened_packs" - ${packCost},
        "stamps" = "stamps" - ${stampCost},
        "fish" = "fish" + CASE WHEN (SELECT "is_dup" FROM dup_flag) THEN ${DUPLICATE_CAT_FISH_BONUS} ELSE 0 END,
        "roaming_cat_id" = COALESCE("roaming_cat_id", (SELECT "prev_id" FROM dup_flag), ${newCatId}::uuid),
        "study_cat_ids" = CASE
          WHEN NOT (SELECT "is_dup" FROM dup_flag)
            AND (
              jsonb_typeof("study_cat_ids") IS DISTINCT FROM 'array'
              OR jsonb_array_length("study_cat_ids") < ${MAX_STUDY_CATS}
            )
            AND NOT (
              COALESCE("cafe_state"->'barSlots', '[]'::jsonb) @> jsonb_build_array(${newCatId}::text)
            )
          THEN (
            CASE WHEN jsonb_typeof("study_cat_ids") = 'array' THEN "study_cat_ids" ELSE '[]'::jsonb END
          ) || jsonb_build_array(${newCatId}::text)
          ELSE "study_cat_ids"
        END,
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "owner_id" = ${user.id}::uuid
        AND "unopened_packs" >= ${packCost}
        AND "stamps" >= ${stampCost}
        AND NOT EXISTS (SELECT 1 FROM existing_op)
      RETURNING "stamps", "fish", "unopened_packs", "roaming_cat_id"::text AS "roaming_cat_id", "study_cat_ids"
    ), upserted_cat AS (
      INSERT INTO "companion_cats" (
        "id",
        "owner_id",
        "template_code",
        "name",
        "art_style",
        "rarity",
        "craft",
        "has_wax_seal",
        "nature_label",
        "favorite_food",
        "solar_term",
        "copies",
        "affection"
      )
      SELECT
        ${newCatId}::uuid,
        ${user.id}::uuid,
        ${drawn.templateCode},
        ${drawn.defaultName},
        ${drawn.artStyle},
        ${drawn.rarity},
        ${drawn.craft},
        false,
        ${drawn.natureLabel},
        ${drawn.favoriteFood},
        ${solarTerm},
        1,
        0
      FROM updated_profile
      ON CONFLICT ("owner_id", "template_code") DO UPDATE
      SET
        "copies" = "companion_cats"."copies" + 1,
        "affection" = "companion_cats"."affection" + 15,
        "updated_at" = CURRENT_TIMESTAMP
      RETURNING
        "id"::text AS "id",
        "template_code",
        "name",
        "art_style",
        "rarity",
        "craft",
        "has_wax_seal",
        "nature_label",
        "favorite_food",
        "solar_term",
        "copies",
        "affection",
        to_char("created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at"
    ), saved_op AS (
      INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
      SELECT
        ${user.id}::uuid,
        ${requestId},
        'PULL_CAT_PACK',
        jsonb_build_object(
          'stamps', p."stamps",
          'fish', p."fish",
          'unopenedPacks', p."unopened_packs",
          'roamingCatId', p."roaming_cat_id",
          'studyCatIds', p."study_cat_ids",
          'isDuplicate', d."is_dup",
          'fishBonus', CASE WHEN d."is_dup" THEN ${DUPLICATE_CAT_FISH_BONUS} ELSE 0 END,
          'cat', jsonb_build_object(
            'id', c."id",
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
            'affection', c."affection",
            'createdAt', c."created_at"
          )
        )
      FROM updated_profile p
      CROSS JOIN upserted_cat c
      CROSS JOIN dup_flag d
      ON CONFLICT ("owner_id", "request_id") DO NOTHING
      RETURNING "result_payload"
    )
    SELECT
      COALESCE(
        (SELECT "result_payload" FROM existing_op),
        (SELECT "result_payload" FROM saved_op)
      ) AS "payload",
      COALESCE((SELECT "stamps" FROM cur_profile), 0) AS "current_stamps",
      COALESCE((SELECT "unopened_packs" FROM cur_profile), 0) AS "current_packs"
  `;

  const payload = row?.payload;
  const normalizedCat = payload ? normalizeOwnedCat(payload.cat) : null;
  if (
    payload &&
    normalizedCat &&
    typeof payload.stamps === "number" &&
    typeof payload.fish === "number" &&
    typeof payload.unopenedPacks === "number"
  ) {
    const rawStudyIds = Array.isArray(payload.studyCatIds)
      ? payload.studyCatIds.filter((v): v is string => typeof v === "string")
      : [];
    revalidatePath("/hachimi");
    return {
      ok: true,
      stamps: payload.stamps,
      fish: payload.fish,
      unopenedPacks: payload.unopenedPacks,
      roamingCatId: typeof payload.roamingCatId === "string" ? payload.roamingCatId : normalizedCat.id,
      studyCatIds: rawStudyIds,
      isDuplicate: Boolean(payload.isDuplicate),
      fishBonus: typeof payload.fishBonus === "number" ? payload.fishBonus : 0,
      cat: normalizedCat,
    };
  }

  if (payMode === "pack") {
    return { ok: false, message: "暂无待拆的免费猫包，攒满 7 枚 🐾 印章即可再抽一包。" };
  }

  const currentStamps = row?.current_stamps ?? 0;
  return {
    ok: false,
    message: `猫猫印章不足 ${STAMP_PACK_COST} 枚，还差 ${Math.max(1, STAMP_PACK_COST - currentStamps)} 🐾。`,
  };
}

/* ============================================================================
   STAGE 3 SERVER ACTIONS (ALL SINGLE-CTE / SINGLE-STATEMENT, OWNER-SCOPED)
   ============================================================================ */

export type DispatchCatTarget = "study" | "cafe_0" | "cafe_1" | "cafe_auto" | "rest";

export type DispatchCatResult =
  | {
      ok: true;
      studyCatIds: string[];
      cafeState: CafeState;
      serverNowMs: number;
    }
  | { ok: false; message: string };

type DispatchRow = {
  saved: boolean;
  study_full: boolean;
  study_cat_ids: unknown;
  cafe_state: unknown;
  cats: unknown;
};

/**
 * Atomically dispatches an owned cat between Study Nook (0-3), Cat Cafe Bar (slot 0/1),
 * or Rest in a single PostgreSQL CTE, enforcing strict spatial exclusivity and banking
 * any accrued offline tip jar fish before changing bar staffing.
 */
export async function dispatchCompanionCatAction(
  catId: string | null,
  target: DispatchCatTarget,
): Promise<DispatchCatResult> {
  const { user } = await requireUser();
  const isClearingSlot = catId === null && (target === "cafe_0" || target === "cafe_1");
  if (!isClearingSlot && (!catId || !UUID_RE.test(catId))) {
    return { ok: false, message: "未找到对应的小猫档案。" };
  }
  if (!["study", "cafe_0", "cafe_1", "cafe_auto", "rest"].includes(target)) {
    return { ok: false, message: "无效的派遣目的地。" };
  }

  const today = todayInDiaryZone();
  const nowMs = Date.now();
  const targetCatText = catId ?? "";

  const [row] = await getPrisma().$queryRaw<DispatchRow[]>`
    WITH valid_target AS (
      SELECT
        ${isClearingSlot}::boolean
        OR EXISTS (
          SELECT 1
          FROM "companion_cats"
          WHERE "owner_id" = ${user.id}::uuid AND "id" = NULLIF(${targetCatText}, '')::uuid
        ) AS "ok"
    ), cur AS (
      SELECT
        p."study_cat_ids",
        p."cafe_state",
        CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>0 ELSE NULL END AS "bar0",
        CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>1 ELSE NULL END AS "bar1",
        LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'espresso')::int, 1))) AS "esp_lv",
        LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'vinyl')::int, 1))) AS "vin_lv"
      FROM "companion_profiles" p
      WHERE p."owner_id" = ${user.id}::uuid
    ), tip_calc AS (
      SELECT
        c."bar0",
        c."bar1",
        c."study_cat_ids",
        c."cafe_state",
        CASE c."esp_lv" WHEN 3 THEN 13 WHEN 2 THEN 9 ELSE 6 END AS "base_rate",
        CASE c."vin_lv" WHEN 3 THEN 48 WHEN 2 THEN 36 ELSE 24 END AS "cap_h",
        COALESCE((
          SELECT SUM(
            CASE
              WHEN mc."has_wax_seal" THEN 2.2
              WHEN mc."rarity" = 'UR' THEN 1.9
              WHEN mc."rarity" = 'SSR' THEN 1.6
              WHEN mc."rarity" = 'SR' THEN 1.35
              WHEN mc."rarity" = 'R' THEN 1.15
              ELSE 1.0
            END
          )
          FROM "companion_cats" mc
          WHERE mc."owner_id" = ${user.id}::uuid
            AND (mc."id"::text = c."bar0" OR mc."id"::text = c."bar1")
        ), 0.0) AS "mult_sum"
      FROM cur c
    ), banked AS (
      SELECT
        t.*,
        ROUND(t."base_rate" * t."mult_sum")::int AS "hourly_rate",
        LEAST(
          GREATEST(24, t."cap_h" * GREATEST(6, ROUND(t."base_rate" * t."mult_sum")::int)),
          GREATEST(0, COALESCE((t."cafe_state"->>'bankedFish')::int, 0)) +
          CASE
            WHEN ROUND(t."base_rate" * t."mult_sum")::int > 0
            THEN FLOOR(
              LEAST(
                t."cap_h"::double precision,
                GREATEST(
                  0.0,
                  (${nowMs}::double precision - COALESCE((t."cafe_state"->>'jarUpdatedAtMs')::double precision, ${nowMs}::double precision)) / 3600000.0
                )
              ) * ROUND(t."base_rate" * t."mult_sum")::int
            )::int
            ELSE 0
          END
        ) AS "new_banked_fish"
      FROM tip_calc t
    ), cleaned_study AS (
      SELECT COALESCE(
        jsonb_agg(elem) FILTER (WHERE elem <> ${targetCatText}),
        '[]'::jsonb
      ) AS "arr"
      FROM banked b,
      LATERAL jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(b."study_cat_ids") = 'array' THEN b."study_cat_ids" ELSE '[]'::jsonb END
      ) AS elem
    ), next_state AS (
      SELECT
        b."cafe_state",
        b."new_banked_fish",
        (${target} = 'study'
          AND NOT (
            CASE WHEN jsonb_typeof(b."study_cat_ids") = 'array' THEN b."study_cat_ids" ELSE '[]'::jsonb END
            @> jsonb_build_array(${targetCatText})
          )
          AND jsonb_array_length(cs."arr") >= ${MAX_STUDY_CATS}
        ) AS "study_full",
        CASE
          WHEN ${target} = 'study' THEN cs."arr" || jsonb_build_array(${targetCatText})
          ELSE cs."arr"
        END AS "next_study_ids",
        CASE
          WHEN ${target} = 'cafe_0' THEN
            jsonb_build_array(
              NULLIF(${targetCatText}, ''),
              CASE WHEN b."bar1" = ${targetCatText} THEN NULL ELSE b."bar1" END
            )
          WHEN ${target} = 'cafe_1' THEN
            jsonb_build_array(
              CASE WHEN b."bar0" = ${targetCatText} THEN NULL ELSE b."bar0" END,
              NULLIF(${targetCatText}, '')
            )
          WHEN ${target} = 'cafe_auto' THEN
            CASE
              WHEN b."bar0" = ${targetCatText} OR b."bar1" = ${targetCatText}
                THEN jsonb_build_array(b."bar0", b."bar1")
              WHEN b."bar0" IS NULL
                THEN jsonb_build_array(${targetCatText}, b."bar1")
              ELSE jsonb_build_array(b."bar0", ${targetCatText})
            END
          ELSE
            jsonb_build_array(
              CASE WHEN b."bar0" = ${targetCatText} THEN NULL ELSE b."bar0" END,
              CASE WHEN b."bar1" = ${targetCatText} THEN NULL ELSE b."bar1" END
            )
        END AS "next_bar_slots"
      FROM banked b
      CROSS JOIN cleaned_study cs
    ), updated AS (
      UPDATE "companion_profiles" p
      SET
        "study_cat_ids" = ns."next_study_ids",
        "roaming_cat_id" = CASE
          WHEN jsonb_array_length(ns."next_study_ids") > 0 THEN (ns."next_study_ids"->>0)::uuid
          ELSE NULL
        END,
        "cafe_state" = (
          CASE WHEN jsonb_typeof(ns."cafe_state") = 'object' THEN ns."cafe_state" ELSE '{}'::jsonb END
        ) || jsonb_build_object(
          'barSlots', ns."next_bar_slots",
          'bankedFish', ns."new_banked_fish",
          'jarUpdatedAtMs', ${nowMs}::bigint
        ),
        "updated_at" = CURRENT_TIMESTAMP
      FROM next_state ns
      CROSS JOIN valid_target vt
      WHERE p."owner_id" = ${user.id}::uuid
        AND vt."ok"
        AND NOT ns."study_full"
      RETURNING p."study_cat_ids", p."cafe_state"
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
            'affection', c."affection",
            'createdAt', to_char(c."created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          )
          ORDER BY c."created_at" ASC
        ),
        '[]'::jsonb
      ) AS "cats"
      FROM "companion_cats" c
      WHERE c."owner_id" = ${user.id}::uuid
    )
    SELECT
      EXISTS(SELECT 1 FROM updated) AS "saved",
      COALESCE((SELECT "study_full" FROM next_state), false) AS "study_full",
      (SELECT "study_cat_ids" FROM updated) AS "study_cat_ids",
      (SELECT "cafe_state" FROM updated) AS "cafe_state",
      (SELECT "cats" FROM owned_cats) AS "cats"
  `;

  if (row?.study_full) {
    return {
      ok: false,
      message: `书房最多同住 ${MAX_STUDY_CATS} 只伴读小猫，请先让一只去休息或上吧台。`,
    };
  }
  if (!row?.saved) {
    return { ok: false, message: "调度失败，请确认已结缘这只小猫。" };
  }

  const ownedCats = normalizeOwnedCats(row.cats);
  const cafeState = normalizeCafeState(row.cafe_state, ownedCats, today, nowMs);
  const cafeIds = new Set(cafeState.barSlots.filter((id): id is string => Boolean(id)));
  const studyCatIds = normalizeStudyCatIds(row.study_cat_ids, null, ownedCats, cafeIds);

  revalidatePath("/hachimi");
  return { ok: true, studyCatIds, cafeState, serverNowMs: nowMs };
}

export type FeedStudyCatsResult =
  | {
      ok: true;
      fish: number;
      bondGain: number;
      usedBowlBonus: boolean;
      fedCount: number;
      studyFeedState: StudyFeedState;
      cats: OwnedCompanionCat[];
      serverNowMs: number;
    }
  | { ok: false; message: string };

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
};

/**
 * Feeds all cats currently stationed in Study Nook (`-5 fish`, `+15` affection or `+18` with
 * `ceramic_bowl` on the floor). Strictly enforces `<= 3` feeds per Shanghai day and `>= 4h`
 * cooldown in a single idempotent PostgreSQL CTE.
 */
export async function feedStudyCatsAction(requestId: string): Promise<FeedStudyCatsResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  const today = todayInDiaryZone();
  const nowMs = Date.now();

  const [row] = await getPrisma().$queryRaw<FeedStudyRow[]>`
    WITH existing_op AS (
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
    ), cur AS (
      SELECT
        p."fish",
        p."study_cat_ids",
        p."study_feed_state",
        CASE
          WHEN jsonb_typeof(p."study_cat_ids") = 'array' THEN jsonb_array_length(p."study_cat_ids")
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
    ), bond_calc AS (
      SELECT
        c.*,
        CASE WHEN c."has_bowl" THEN ${STUDY_FEED_BASE_BOND + STUDY_FEED_BOWL_BONUS} ELSE ${STUDY_FEED_BASE_BOND} END AS "bond_gain"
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
      WHERE p."owner_id" = ${user.id}::uuid
        AND NOT EXISTS (SELECT 1 FROM existing_op)
        AND bc."study_count" > 0
        AND bc."fish" >= ${STUDY_FEED_FISH_COST}
        AND bc."used_today" < ${STUDY_DAILY_FEED_LIMIT}
        AND bc."cooldown_ms" = 0
      RETURNING p."fish", p."study_feed_state", p."study_cat_ids", bc."bond_gain", bc."has_bowl"
    ), updated_cats AS (
      UPDATE "companion_cats" c
      SET
        "affection" = c."affection" + up."bond_gain",
        "updated_at" = CURRENT_TIMESTAMP
      FROM updated_profile up
      WHERE c."owner_id" = ${user.id}::uuid
        AND c."id"::text IN (SELECT jsonb_array_elements_text(up."study_cat_ids"))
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
      ON CONFLICT ("owner_id", "request_id") DO NOTHING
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
      COALESCE((SELECT "cooldown_ms" FROM cur), 0)::double precision AS "cooldown_ms"
  `;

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
  if ((row?.cooldown_ms ?? 0) > 0) {
    const mins = Math.ceil(row.cooldown_ms / 60_000);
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

export type PromoteCatCardResult =
  | {
      ok: true;
      fish: number;
      cat: OwnedCompanionCat;
      letters: CompanionLetter[];
      nextLabel: string;
    }
  | { ok: false; message: string };

type PromoteCatRow = {
  payload: {
    fish?: number;
    cat?: unknown;
    letters?: unknown;
    nextLabel?: string;
  } | null;
  cat_found: boolean;
  already_maxed: boolean;
  need_bond: number;
  need_fish: number;
  cur_bond: number;
  cur_fish: number;
};

/**
 * Promotes an owned cat card one real tier upward (`N -> R -> SR -> SSR -> UR -> UR Wax Seal`)
 * by spending required affection + dried fish, and delivers a keepsake paw-print letter in one CTE.
 */
export async function promoteCatCardAction(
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
  const [tierN, tierR, tierSR, tierSSR, tierUR, tierWax] = CAT_PROMOTION_TIERS;
  const promoTitleTemplate = LETTER_TEMPLATES_COPY.promotion.formatTitle("__TIER_LABEL__");
  const waxDateLabel = `${today} · ${LETTER_TEMPLATES_COPY.waxSeal.locationSuffix}`;
  const promoDateLabel = `${today} · ${LETTER_TEMPLATES_COPY.promotion.locationSuffix}`;

  const [row] = await getPrisma().$queryRaw<PromoteCatRow[]>`
    WITH existing_op AS (
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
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
          WHEN c."rarity" = 'N' THEN ${tierN.nextBond}
          WHEN c."rarity" = 'R' THEN ${tierR.nextBond}
          WHEN c."rarity" = 'SR' THEN ${tierSR.nextBond}
          WHEN c."rarity" = 'SSR' THEN ${tierSSR.nextBond}
          WHEN c."rarity" = 'UR' AND NOT c."has_wax_seal" THEN ${tierUR.nextBond}
          ELSE 0
        END AS "req_bond",
        CASE
          WHEN c."rarity" = 'N' THEN ${tierN.nextFish}
          WHEN c."rarity" = 'R' THEN ${tierR.nextFish}
          WHEN c."rarity" = 'SR' THEN ${tierSR.nextFish}
          WHEN c."rarity" = 'SSR' THEN ${tierSSR.nextFish}
          WHEN c."rarity" = 'UR' AND NOT c."has_wax_seal" THEN ${tierUR.nextFish}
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
      FROM "companion_cats" c
      JOIN "companion_profiles" p ON p."owner_id" = c."owner_id"
      WHERE c."owner_id" = ${user.id}::uuid AND c."id" = ${catId}::uuid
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
      WHERE p."owner_id" = ${user.id}::uuid
      RETURNING p."fish", p."letters", t."next_label"
    ), saved_op AS (
      INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
      SELECT
        ${user.id}::uuid,
        ${requestId},
        'PROMOTE_CAT',
        jsonb_build_object(
          'fish', up."fish",
          'letters', up."letters",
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
      ON CONFLICT ("owner_id", "request_id") DO NOTHING
      RETURNING "result_payload"
    )
    SELECT
      COALESCE(
        (SELECT "result_payload" FROM existing_op),
        (SELECT "result_payload" FROM saved_op)
      ) AS "payload",
      EXISTS(SELECT 1 FROM target) AS "cat_found",
      COALESCE((SELECT ("rarity" = 'UR' AND "has_wax_seal") FROM target), false) AS "already_maxed",
      COALESCE((SELECT "req_bond" FROM target), 0) AS "need_bond",
      COALESCE((SELECT "req_fish" FROM target), 0) AS "need_fish",
      COALESCE((SELECT "affection" FROM target), 0) AS "cur_bond",
      COALESCE((SELECT "fish" FROM target), 0) AS "cur_fish"
  `;

  const payload = row?.payload;
  const cat = payload ? normalizeOwnedCat(payload.cat) : null;
  if (payload && cat && typeof payload.fish === "number") {
    revalidatePath("/hachimi");
    return {
      ok: true,
      fish: payload.fish,
      cat,
      letters: normalizeCompanionLetters(payload.letters),
      nextLabel: typeof payload.nextLabel === "string" ? payload.nextLabel : "新卡阶",
    };
  }

  if (!row?.cat_found) return { ok: false, message: "未找到对应的小猫档案。" };
  if (row.already_maxed) return { ok: false, message: "这只小猫已臻 UR 传世火漆满阶啦。" };
  if (row.cur_bond < row.need_bond) {
    return { ok: false, message: `还差 ${row.need_bond - row.cur_bond} 💛 好感度才能装裱晋升。` };
  }
  return { ok: false, message: `小鱼干不足，装裱晋升需要 ${row.need_fish} 🐟。` };
}

export type RenameCatResult =
  | { ok: true; catId: string; name: string }
  | { ok: false; message: string };

/**
 * Renames an owned cat once it has reached `R` rarity or above (single SQL UPDATE).
 */
export async function renameCompanionCatAction(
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
      AND "rarity" <> 'N'
    RETURNING "id"::text AS "id", "name"
  `;

  if (!row?.id) {
    return { ok: false, message: "专属改名需小猫达到 R 阶及以上才能解锁。" };
  }

  revalidatePath("/hachimi");
  return { ok: true, catId: row.id, name: row.name };
}

export type ClaimCafeJarResult =
  | {
      ok: true;
      fish: number;
      claimedFish: number;
      cafeState: CafeState;
      serverNowMs: number;
    }
  | { ok: false; message: string };

type ClaimJarRow = {
  payload: {
    fish?: number;
    claimedFish?: number;
    cafeState?: unknown;
  } | null;
  cats: unknown;
};

/**
 * Claims accrued + banked dried fish from the Cat Cafe crystal tip jar in a single
 * idempotent PostgreSQL CTE. Strictly awards ONLY dried fish (zero affection).
 */
export async function claimCafeTipJarAction(requestId: string): Promise<ClaimCafeJarResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  const today = todayInDiaryZone();
  const nowMs = Date.now();

  const [row] = await getPrisma().$queryRaw<ClaimJarRow[]>`
    WITH existing_op AS (
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
    ), cur AS (
      SELECT
        p."cafe_state",
        CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>0 ELSE NULL END AS "bar0",
        CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>1 ELSE NULL END AS "bar1",
        LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'espresso')::int, 1))) AS "esp_lv",
        LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'vinyl')::int, 1))) AS "vin_lv"
      FROM "companion_profiles" p
      WHERE p."owner_id" = ${user.id}::uuid
    ), jar_calc AS (
      SELECT
        c."cafe_state",
        CASE c."esp_lv" WHEN 3 THEN 13 WHEN 2 THEN 9 ELSE 6 END AS "base_rate",
        CASE c."vin_lv" WHEN 3 THEN 48 WHEN 2 THEN 36 ELSE 24 END AS "cap_h",
        COALESCE((
          SELECT SUM(
            CASE
              WHEN mc."has_wax_seal" THEN 2.2
              WHEN mc."rarity" = 'UR' THEN 1.9
              WHEN mc."rarity" = 'SSR' THEN 1.6
              WHEN mc."rarity" = 'SR' THEN 1.35
              WHEN mc."rarity" = 'R' THEN 1.15
              ELSE 1.0
            END
          )
          FROM "companion_cats" mc
          WHERE mc."owner_id" = ${user.id}::uuid
            AND (mc."id"::text = c."bar0" OR mc."id"::text = c."bar1")
        ), 0.0) AS "mult_sum"
      FROM cur c
    ), total_calc AS (
      SELECT
        j."cafe_state",
        LEAST(
          GREATEST(24, j."cap_h" * GREATEST(6, ROUND(j."base_rate" * j."mult_sum")::int)),
          GREATEST(0, COALESCE((j."cafe_state"->>'bankedFish')::int, 0)) +
          CASE
            WHEN ROUND(j."base_rate" * j."mult_sum")::int > 0
            THEN FLOOR(
              LEAST(
                j."cap_h"::double precision,
                GREATEST(
                  0.0,
                  (${nowMs}::double precision - COALESCE((j."cafe_state"->>'jarUpdatedAtMs')::double precision, ${nowMs}::double precision)) / 3600000.0
                )
              ) * ROUND(j."base_rate" * j."mult_sum")::int
            )::int
            ELSE 0
          END
        ) AS "claimable"
      FROM jar_calc j
    ), updated AS (
      UPDATE "companion_profiles" p
      SET
        "fish" = p."fish" + tc."claimable",
        "cafe_state" = (
          CASE WHEN jsonb_typeof(tc."cafe_state") = 'object' THEN tc."cafe_state" ELSE '{}'::jsonb END
        ) || jsonb_build_object(
          'bankedFish', 0,
          'jarUpdatedAtMs', ${nowMs}::bigint
        ),
        "updated_at" = CURRENT_TIMESTAMP
      FROM total_calc tc
      WHERE p."owner_id" = ${user.id}::uuid
        AND NOT EXISTS (SELECT 1 FROM existing_op)
        AND tc."claimable" > 0
      RETURNING p."fish", tc."claimable", p."cafe_state"
    ), saved_op AS (
      INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
      SELECT
        ${user.id}::uuid,
        ${requestId},
        'CLAIM_CAFE_JAR',
        jsonb_build_object(
          'fish', u."fish",
          'claimedFish', u."claimable",
          'cafeState', u."cafe_state"
        )
      FROM updated u
      ON CONFLICT ("owner_id", "request_id") DO NOTHING
      RETURNING "result_payload"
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
            'affection', c."affection",
            'createdAt', to_char(c."created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          )
        ),
        '[]'::jsonb
      ) AS "cats"
      FROM "companion_cats" c
      WHERE c."owner_id" = ${user.id}::uuid
    )
    SELECT
      COALESCE(
        (SELECT "result_payload" FROM existing_op),
        (SELECT "result_payload" FROM saved_op)
      ) AS "payload",
      (SELECT "cats" FROM owned_cats) AS "cats"
  `;

  if (row?.payload && typeof row.payload.fish === "number") {
    const ownedCats = normalizeOwnedCats(row.cats);
    revalidatePath("/hachimi");
    return {
      ok: true,
      fish: row.payload.fish,
      claimedFish: typeof row.payload.claimedFish === "number" ? row.payload.claimedFish : 0,
      cafeState: normalizeCafeState(row.payload.cafeState, ownedCats, today, nowMs),
      serverNowMs: nowMs,
    };
  }

  return { ok: false, message: "玻璃小费罐还在慢慢积攒中，稍后再来收吧。" };
}

export type ServeCafeRegularResult =
  | {
      ok: true;
      fish: number;
      fishEarned: number;
      isPerfect: boolean;
      cafeState: CafeState;
      letters: CompanionLetter[];
      serverNowMs: number;
    }
  | { ok: false; message: string };

type ServeRegularRow = {
  payload: {
    fish?: number;
    fishEarned?: number;
    isPerfect?: boolean;
    cafeState?: unknown;
    letters?: unknown;
  } | null;
  cats: unknown;
  orders_today: number;
  already_served: boolean;
  recipe_unlocked: boolean;
};

/**
 * Serves one of the unlocked Barista drinks to the currently seated street-corner regular.
 * Enforces `<= 3` served regulars per Shanghai day, awards ONLY dried fish (zero affection!),
 * and sends a milestone letter upon serving 3 total regulars — all in one idempotent CTE.
 */
export async function serveCafeRegularAction(
  requestId: string,
  recipeId: string,
): Promise<ServeCafeRegularResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  const recipe = ALL_CAFE_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) {
    return { ok: false, message: "未找到对应的吧台特调。" };
  }

  const today = todayInDiaryZone();
  const nowMs = Date.now();
  const matchesPerRegular = CAFE_REGULARS.map((reg) => recipe.tags.includes(reg.wantTag));
  const repliesPerRegular = CAFE_REGULARS.map((reg) => reg.happyReply);
  const fallbackReply = `“谢谢小猫！虽然和本来想的有点不一样，但这杯${recipe.name}也很暖心~”`;
  const reqTemplatesJson = JSON.stringify(recipe.reqTemplates);
  const isUniversalDual = Boolean(recipe.universalDual);
  const cafeMilestoneBodyTemplate = LETTER_TEMPLATES_COPY.cafeMilestone.formatBody("__CAT_NAME__");
  const cafeMilestoneDateLabel = `${today} · ${LETTER_TEMPLATES_COPY.cafeMilestone.locationSuffix}`;

  const [row] = await getPrisma().$queryRaw<ServeRegularRow[]>`
    WITH existing_op AS (
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
    ), cur AS (
      SELECT
        p."cafe_state",
        p."letters",
        CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>0 ELSE NULL END AS "bar0",
        CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>1 ELSE NULL END AS "bar1",
        LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'dome')::int, 1))) AS "dome_lv",
        COALESCE((p."cafe_state"->>'customerIdx')::int, 0) % 4 AS "cust_idx",
        CASE
          WHEN p."cafe_state"->>'orderDate' = ${today}
          THEN GREATEST(0, COALESCE((p."cafe_state"->>'orderCount')::int, 0))
          ELSE 0
        END AS "orders_today",
        CASE
          WHEN p."cafe_state"->>'orderDate' = ${today}
          THEN COALESCE((p."cafe_state"->>'customerServed')::boolean, false)
          ELSE false
        END AS "already_served",
        GREATEST(0, COALESCE((p."cafe_state"->>'totalOrdersServed')::int, 0)) AS "total_served"
      FROM "companion_profiles" p
      WHERE p."owner_id" = ${user.id}::uuid
    ), bar_stats AS (
      SELECT
        c.*,
        COUNT(mc."id")::int AS "bar_count",
        COALESCE(AVG(
          CASE
            WHEN mc."has_wax_seal" THEN 2.2
            WHEN mc."rarity" = 'UR' THEN 1.9
            WHEN mc."rarity" = 'SSR' THEN 1.6
            WHEN mc."rarity" = 'SR' THEN 1.35
            WHEN mc."rarity" = 'R' THEN 1.15
            ELSE 1.0
          END
        ), 1.0) AS "avg_mult",
        COALESCE(MIN(mc."name"), '吧台小猫') AS "lead_name",
        COALESCE(jsonb_agg(mc."template_code") FILTER (WHERE mc."template_code" IS NOT NULL), '[]'::jsonb) AS "bar_templates"
      FROM cur c
      LEFT JOIN "companion_cats" mc
        ON mc."owner_id" = ${user.id}::uuid
        AND (mc."id"::text = c."bar0" OR mc."id"::text = c."bar1")
      GROUP BY
        c."cafe_state", c."letters", c."bar0", c."bar1", c."dome_lv",
        c."cust_idx", c."orders_today", c."already_served", c."total_served"
    ), calc AS (
      SELECT
        bs.*,
        CASE
          WHEN ${isUniversalDual}::boolean THEN bs."bar_count" >= 2
          ELSE bs."bar_templates" @> ${reqTemplatesJson}::jsonb
        END AS "recipe_unlocked",
        CASE bs."cust_idx"
          WHEN 0 THEN ${matchesPerRegular[0]}::boolean
          WHEN 1 THEN ${matchesPerRegular[1]}::boolean
          WHEN 2 THEN ${matchesPerRegular[2]}::boolean
          ELSE ${matchesPerRegular[3]}::boolean
        END AS "is_perfect",
        CASE bs."cust_idx"
          WHEN 0 THEN ${repliesPerRegular[0]}
          WHEN 1 THEN ${repliesPerRegular[1]}
          WHEN 2 THEN ${repliesPerRegular[2]}
          ELSE ${repliesPerRegular[3]}
        END AS "happy_reply",
        CASE bs."dome_lv" WHEN 3 THEN 1.5 WHEN 2 THEN 1.25 ELSE 1.0 END AS "dome_mult"
      FROM bar_stats bs
    ), reward_calc AS (
      SELECT
        ca.*,
        GREATEST(
          1,
          ROUND(
            ${recipe.baseTip}::double precision
            * ca."avg_mult"
            * ca."dome_mult"
            * (CASE WHEN ca."is_perfect" THEN 2.0 ELSE 1.0 END)
          )::int
        ) AS "fish_earned",
        CASE WHEN ca."is_perfect" THEN ca."happy_reply" ELSE ${fallbackReply} END AS "reply_text",
        (ca."total_served" + 1) AS "next_total_served"
      FROM calc ca
    ), milestone_letter AS (
      SELECT
        jsonb_build_object(
          'id', 'cafe_guest_milestone_3',
          'kind', 'cafe_guest',
          'tag', ${LETTER_TEMPLATES_COPY.cafeMilestone.tag},
          'title', ${LETTER_TEMPLATES_COPY.cafeMilestone.title},
          'body', replace(${cafeMilestoneBodyTemplate}, '__CAT_NAME__', rc."lead_name"),
          'fromCatId', '',
          'fromCatName', rc."lead_name",
          'date', ${cafeMilestoneDateLabel},
          'unread', true,
          'giftFish', 12,
          'giftClaimed', false
        ) AS "letter_obj"
      FROM reward_calc rc
    ), updated AS (
      UPDATE "companion_profiles" p
      SET
        "fish" = p."fish" + rc."fish_earned",
        "cafe_state" = (
          CASE WHEN jsonb_typeof(rc."cafe_state") = 'object' THEN rc."cafe_state" ELSE '{}'::jsonb END
        ) || jsonb_build_object(
          'customerIdx', rc."cust_idx",
          'customerServed', true,
          'customerReply', rc."reply_text",
          'orderDate', ${today},
          'orderCount', rc."orders_today" + 1,
          'totalOrdersServed', rc."next_total_served"
        ),
        "letters" = CASE
          WHEN rc."next_total_served" >= 3
            AND NOT EXISTS (
              SELECT 1
              FROM jsonb_array_elements(
                CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
              ) AS elem
              WHERE elem->>'id' = 'cafe_guest_milestone_3'
            )
          THEN (
            SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
            FROM (
              SELECT item
              FROM jsonb_array_elements(
                jsonb_build_array((SELECT "letter_obj" FROM milestone_letter LIMIT 1)) ||
                CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
              ) WITH ORDINALITY AS arr(item, ord)
              ORDER BY ord ASC
              LIMIT ${MAX_COMPANION_LETTERS}
            ) sub
          )
          ELSE p."letters"
        END,
        "updated_at" = CURRENT_TIMESTAMP
      FROM reward_calc rc
      WHERE p."owner_id" = ${user.id}::uuid
        AND NOT EXISTS (SELECT 1 FROM existing_op)
        AND rc."recipe_unlocked"
        AND NOT rc."already_served"
        AND rc."orders_today" < ${CAFE_DAILY_ORDER_LIMIT}
      RETURNING p."fish", rc."fish_earned", rc."is_perfect", p."cafe_state", p."letters"
    ), saved_op AS (
      INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
      SELECT
        ${user.id}::uuid,
        ${requestId},
        'SERVE_CAFE_REGULAR',
        jsonb_build_object(
          'fish', u."fish",
          'fishEarned', u."fish_earned",
          'isPerfect', u."is_perfect",
          'cafeState', u."cafe_state",
          'letters', u."letters"
        )
      FROM updated u
      ON CONFLICT ("owner_id", "request_id") DO NOTHING
      RETURNING "result_payload"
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
            'affection', c."affection",
            'createdAt', to_char(c."created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          )
        ),
        '[]'::jsonb
      ) AS "cats"
      FROM "companion_cats" c
      WHERE c."owner_id" = ${user.id}::uuid
    )
    SELECT
      COALESCE(
        (SELECT "result_payload" FROM existing_op),
        (SELECT "result_payload" FROM saved_op)
      ) AS "payload",
      (SELECT "cats" FROM owned_cats) AS "cats",
      COALESCE((SELECT "orders_today" FROM calc), 0) AS "orders_today",
      COALESCE((SELECT "already_served" FROM calc), false) AS "already_served",
      COALESCE((SELECT "recipe_unlocked" FROM calc), false) AS "recipe_unlocked"
  `;

  if (row?.payload && typeof row.payload.fish === "number") {
    const ownedCats = normalizeOwnedCats(row.cats);
    revalidatePath("/hachimi");
    return {
      ok: true,
      fish: row.payload.fish,
      fishEarned: typeof row.payload.fishEarned === "number" ? row.payload.fishEarned : 0,
      isPerfect: Boolean(row.payload.isPerfect),
      cafeState: normalizeCafeState(row.payload.cafeState, ownedCats, today, nowMs),
      letters: normalizeCompanionLetters(row.payload.letters),
      serverNowMs: nowMs,
    };
  }

  if (!row?.recipe_unlocked) {
    return { ok: false, message: "先请对应小猫站上吧台，才能端出这份特调哦。" };
  }
  if ((row?.orders_today ?? 0) >= CAFE_DAILY_ORDER_LIMIT) {
    return { ok: false, message: `今日 ${CAFE_DAILY_ORDER_LIMIT} 位熟客已招待完啦，明天再迎新客吧。` };
  }
  if (row?.already_served) {
    return { ok: false, message: "这位熟客已经心满意足啦，点右上角摇铃迎下一位吧。" };
  }
  return { ok: false, message: "递出特调失败，请稍后重试。" };
}

export type AdvanceRegularResult =
  | { ok: true; cafeState: CafeState; serverNowMs: number }
  | { ok: false; message: string };

/**
 * Rings the cafe counter bell to welcome the next street-corner regular (up to 3 orders/day).
 */
export async function advanceCafeRegularAction(): Promise<AdvanceRegularResult> {
  const { user } = await requireUser();
  const today = todayInDiaryZone();
  const nowMs = Date.now();

  const [row] = await getPrisma().$queryRaw<
    { cafe_state: unknown; cats: unknown; orders_today: number }[]
  >`
    WITH cur AS (
      SELECT
        p."cafe_state",
        CASE
          WHEN p."cafe_state"->>'orderDate' = ${today}
          THEN GREATEST(0, COALESCE((p."cafe_state"->>'orderCount')::int, 0))
          ELSE 0
        END AS "orders_today",
        COALESCE((p."cafe_state"->>'customerIdx')::int, 0) AS "cust_idx"
      FROM "companion_profiles" p
      WHERE p."owner_id" = ${user.id}::uuid
    ), updated AS (
      UPDATE "companion_profiles" p
      SET
        "cafe_state" = (
          CASE WHEN jsonb_typeof(c."cafe_state") = 'object' THEN c."cafe_state" ELSE '{}'::jsonb END
        ) || jsonb_build_object(
          'customerIdx', (c."cust_idx" + 1) % 4,
          'customerServed', false,
          'customerReply', '',
          'orderDate', ${today},
          'orderCount', c."orders_today"
        ),
        "updated_at" = CURRENT_TIMESTAMP
      FROM cur c
      WHERE p."owner_id" = ${user.id}::uuid
        AND c."orders_today" < ${CAFE_DAILY_ORDER_LIMIT}
      RETURNING p."cafe_state"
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
            'affection', c."affection",
            'createdAt', to_char(c."created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          )
        ),
        '[]'::jsonb
      ) AS "cats"
      FROM "companion_cats" c
      WHERE c."owner_id" = ${user.id}::uuid
    )
    SELECT
      (SELECT "cafe_state" FROM updated) AS "cafe_state",
      (SELECT "cats" FROM owned_cats) AS "cats",
      COALESCE((SELECT "orders_today" FROM cur), 0) AS "orders_today"
  `;

  if (!row?.cafe_state) {
    return {
      ok: false,
      message: `今日 ${CAFE_DAILY_ORDER_LIMIT} 位熟客已全部招待完毕，明天再摇铃迎客吧。`,
    };
  }

  const ownedCats = normalizeOwnedCats(row.cats);
  revalidatePath("/hachimi");
  return {
    ok: true,
    cafeState: normalizeCafeState(row.cafe_state, ownedCats, today, nowMs),
    serverNowMs: nowMs,
  };
}

export type UpgradeCafeEquipResult =
  | { ok: true; fish: number; cafeState: CafeState; newLevel: 1 | 2 | 3; serverNowMs: number }
  | { ok: false; message: string };

type UpgradeEquipRow = {
  payload: {
    fish?: number;
    cafeState?: unknown;
    newLevel?: number;
  } | null;
  cats: unknown;
  cur_lv: number;
  cur_fish: number;
};

/**
 * Upgrades one of the 3 back-bar Cafe equipment pieces (`espresso | dome | vinyl`)
 * from Lv.1 -> Lv.2 (70 fish) or Lv.2 -> Lv.3 (150 fish), banking accrued tip jar fish
 * in a single idempotent PostgreSQL CTE.
 */
export async function upgradeCafeEquipAction(
  requestId: string,
  equipId: CafeEquipId,
): Promise<UpgradeCafeEquipResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }
  const meta = CAFE_EQUIP_META.find((m) => m.id === equipId);
  if (!meta) {
    return { ok: false, message: "未找到指定的吧台器物。" };
  }

  const today = todayInDiaryZone();
  const nowMs = Date.now();
  const lv2Cost = meta.costs[1];
  const lv3Cost = meta.costs[2];

  const [row] = await getPrisma().$queryRaw<UpgradeEquipRow[]>`
    WITH existing_op AS (
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
    ), cur AS (
      SELECT
        p."fish",
        p."cafe_state",
        CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>0 ELSE NULL END AS "bar0",
        CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>1 ELSE NULL END AS "bar1",
        LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'espresso')::int, 1))) AS "esp_lv",
        LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'dome')::int, 1))) AS "dome_lv",
        LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'vinyl')::int, 1))) AS "vin_lv",
        LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>${equipId})::int, 1))) AS "cur_lv"
      FROM "companion_profiles" p
      WHERE p."owner_id" = ${user.id}::uuid
    ), banked AS (
      SELECT
        c.*,
        CASE c."cur_lv" WHEN 1 THEN ${lv2Cost} WHEN 2 THEN ${lv3Cost} ELSE 0 END AS "cost",
        LEAST(
          GREATEST(
            24,
            (CASE c."vin_lv" WHEN 3 THEN 48 WHEN 2 THEN 36 ELSE 24 END) *
            GREATEST(
              6,
              ROUND(
                (CASE c."esp_lv" WHEN 3 THEN 13 WHEN 2 THEN 9 ELSE 6 END) *
                COALESCE((
                  SELECT SUM(
                    CASE
                      WHEN mc."has_wax_seal" THEN 2.2
                      WHEN mc."rarity" = 'UR' THEN 1.9
                      WHEN mc."rarity" = 'SSR' THEN 1.6
                      WHEN mc."rarity" = 'SR' THEN 1.35
                      WHEN mc."rarity" = 'R' THEN 1.15
                      ELSE 1.0
                    END
                  )
                  FROM "companion_cats" mc
                  WHERE mc."owner_id" = ${user.id}::uuid
                    AND (mc."id"::text = c."bar0" OR mc."id"::text = c."bar1")
                ), 0.0)
              )::int
            )
          ),
          GREATEST(0, COALESCE((c."cafe_state"->>'bankedFish')::int, 0)) +
          FLOOR(
            LEAST(
              (CASE c."vin_lv" WHEN 3 THEN 48 WHEN 2 THEN 36 ELSE 24 END)::double precision,
              GREATEST(
                0.0,
                (${nowMs}::double precision - COALESCE((c."cafe_state"->>'jarUpdatedAtMs')::double precision, ${nowMs}::double precision)) / 3600000.0
              )
            ) * ROUND(
              (CASE c."esp_lv" WHEN 3 THEN 13 WHEN 2 THEN 9 ELSE 6 END) *
              COALESCE((
                SELECT SUM(
                  CASE
                    WHEN mc."has_wax_seal" THEN 2.2
                    WHEN mc."rarity" = 'UR' THEN 1.9
                    WHEN mc."rarity" = 'SSR' THEN 1.6
                    WHEN mc."rarity" = 'SR' THEN 1.35
                    WHEN mc."rarity" = 'R' THEN 1.15
                    ELSE 1.0
                  END
                )
                FROM "companion_cats" mc
                WHERE mc."owner_id" = ${user.id}::uuid
                  AND (mc."id"::text = c."bar0" OR mc."id"::text = c."bar1")
              ), 0.0)
            )::int
          )::int
        ) AS "new_banked_fish"
      FROM cur c
    ), updated AS (
      UPDATE "companion_profiles" p
      SET
        "fish" = p."fish" - b."cost",
        "cafe_state" = (
          CASE WHEN jsonb_typeof(b."cafe_state") = 'object' THEN b."cafe_state" ELSE '{}'::jsonb END
        ) || jsonb_build_object(
          'bankedFish', b."new_banked_fish",
          'jarUpdatedAtMs', ${nowMs}::bigint,
          'equipLevels', jsonb_build_object(
            'espresso', CASE WHEN ${equipId} = 'espresso' THEN b."esp_lv" + 1 ELSE b."esp_lv" END,
            'dome', CASE WHEN ${equipId} = 'dome' THEN b."dome_lv" + 1 ELSE b."dome_lv" END,
            'vinyl', CASE WHEN ${equipId} = 'vinyl' THEN b."vin_lv" + 1 ELSE b."vin_lv" END
          )
        ),
        "updated_at" = CURRENT_TIMESTAMP
      FROM banked b
      WHERE p."owner_id" = ${user.id}::uuid
        AND NOT EXISTS (SELECT 1 FROM existing_op)
        AND b."cur_lv" < 3
        AND p."fish" >= b."cost"
      RETURNING p."fish", p."cafe_state", (b."cur_lv" + 1) AS "new_lv"
    ), saved_op AS (
      INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
      SELECT
        ${user.id}::uuid,
        ${requestId},
        'UPGRADE_CAFE_EQUIP',
        jsonb_build_object(
          'fish', u."fish",
          'cafeState', u."cafe_state",
          'newLevel', u."new_lv"
        )
      FROM updated u
      ON CONFLICT ("owner_id", "request_id") DO NOTHING
      RETURNING "result_payload"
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
            'affection', c."affection",
            'createdAt', to_char(c."created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          )
        ),
        '[]'::jsonb
      ) AS "cats"
      FROM "companion_cats" c
      WHERE c."owner_id" = ${user.id}::uuid
    )
    SELECT
      COALESCE(
        (SELECT "result_payload" FROM existing_op),
        (SELECT "result_payload" FROM saved_op)
      ) AS "payload",
      (SELECT "cats" FROM owned_cats) AS "cats",
      COALESCE((SELECT "cur_lv" FROM cur), 1) AS "cur_lv",
      COALESCE((SELECT "fish" FROM cur), 0) AS "cur_fish"
  `;

  if (row?.payload && typeof row.payload.fish === "number") {
    const ownedCats = normalizeOwnedCats(row.cats);
    const nl = row.payload.newLevel === 3 ? 3 : row.payload.newLevel === 2 ? 2 : 1;
    revalidatePath("/hachimi");
    return {
      ok: true,
      fish: row.payload.fish,
      cafeState: normalizeCafeState(row.payload.cafeState, ownedCats, today, nowMs),
      newLevel: nl,
      serverNowMs: nowMs,
    };
  }

  if ((row?.cur_lv ?? 1) >= 3) {
    return { ok: false, message: "这件吧台器物已经升至满级啦。" };
  }
  const needCost = (row?.cur_lv ?? 1) === 1 ? lv2Cost : lv3Cost;
  return { ok: false, message: `小鱼干不足，升级需要 ${needCost} 🐟。` };
}

/**
 * Marks a paw-print letter as read in a single SQL statement.
 */
export async function openCompanionLetterAction(letterId: string): Promise<{ ok: boolean }> {
  const { user } = await requireUser();
  if (!letterId || letterId.length > 80) return { ok: false };

  await getPrisma().$executeRaw`
    UPDATE "companion_profiles" p
    SET
      "letters" = COALESCE((
        SELECT jsonb_agg(
          CASE
            WHEN elem->>'id' = ${letterId}
            THEN elem || jsonb_build_object('unread', false)
            ELSE elem
          END
          ORDER BY ord ASC
        )
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
        ) WITH ORDINALITY AS arr(elem, ord)
      ), '[]'::jsonb),
      "updated_at" = CURRENT_TIMESTAMP
    WHERE p."owner_id" = ${user.id}::uuid
  `;

  revalidatePath("/hachimi");
  return { ok: true };
}

export type ClaimLetterGiftResult =
  | { ok: true; fish: number; giftFish: number; letters: CompanionLetter[] }
  | { ok: false; message: string };

type ClaimLetterRow = {
  payload: {
    fish?: number;
    giftFish?: number;
    letters?: unknown;
  } | null;
};

/**
 * Idempotently claims the dried-fish gift attached to a paw-print letter in one CTE.
 */
export async function claimCompanionLetterGiftAction(
  requestId: string,
  letterId: string,
): Promise<ClaimLetterGiftResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId) || !letterId || letterId.length > 80) {
    return { ok: false, message: "请求参数无效，请重试。" };
  }

  const [row] = await getPrisma().$queryRaw<ClaimLetterRow[]>`
    WITH existing_op AS (
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${user.id}::uuid AND "request_id" = ${requestId}
    ), target_gift AS (
      SELECT
        GREATEST(0, LEAST(100, COALESCE((elem->>'giftFish')::int, 0))) AS "gift_fish"
      FROM "companion_profiles" p,
      LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
      ) AS elem
      WHERE p."owner_id" = ${user.id}::uuid
        AND elem->>'id' = ${letterId}
        AND NOT COALESCE((elem->>'giftClaimed')::boolean, false)
        AND GREATEST(0, COALESCE((elem->>'giftFish')::int, 0)) > 0
      LIMIT 1
    ), updated AS (
      UPDATE "companion_profiles" p
      SET
        "fish" = p."fish" + tg."gift_fish",
        "letters" = COALESCE((
          SELECT jsonb_agg(
            CASE
              WHEN elem->>'id' = ${letterId}
              THEN elem || jsonb_build_object('unread', false, 'giftClaimed', true)
              ELSE elem
            END
            ORDER BY ord ASC
          )
          FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
          ) WITH ORDINALITY AS arr(elem, ord)
        ), '[]'::jsonb),
        "updated_at" = CURRENT_TIMESTAMP
      FROM target_gift tg
      WHERE p."owner_id" = ${user.id}::uuid
        AND NOT EXISTS (SELECT 1 FROM existing_op)
      RETURNING p."fish", tg."gift_fish", p."letters"
    ), saved_op AS (
      INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
      SELECT
        ${user.id}::uuid,
        ${requestId},
        'CLAIM_LETTER_GIFT',
        jsonb_build_object(
          'fish', u."fish",
          'giftFish', u."gift_fish",
          'letters', u."letters"
        )
      FROM updated u
      ON CONFLICT ("owner_id", "request_id") DO NOTHING
      RETURNING "result_payload"
    )
    SELECT COALESCE(
      (SELECT "result_payload" FROM existing_op),
      (SELECT "result_payload" FROM saved_op)
    ) AS "payload"
  `;

  if (row?.payload && typeof row.payload.fish === "number") {
    revalidatePath("/hachimi");
    return {
      ok: true,
      fish: row.payload.fish,
      giftFish: typeof row.payload.giftFish === "number" ? row.payload.giftFish : 0,
      letters: normalizeCompanionLetters(row.payload.letters),
    };
  }

  return { ok: false, message: "这封明信片的随信小鱼干已经领过啦。" };
}
