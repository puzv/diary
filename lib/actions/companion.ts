"use server";

import { randomInt, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import { getCurrentSessionUser, requireUser } from "@/lib/auth";
import { todayInDiaryZone } from "@/lib/entries";
import {
  DUPLICATE_CAT_FISH_BONUS,
  FLOORINGS,
  type FlooringId,
  NookCatalog,
  type NookInventory,
  type NookItemKind,
  type NookRoomState,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
  WALLPAPERS,
  type WallpaperId,
  normalizeInventory,
  normalizeOwnedCat,
  rollCatCardTemplate,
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
      RETURNING "owner_id"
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
        WHERE "created_at" < CURRENT_TIMESTAMP - interval '7 days'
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
        WHERE "created_at" < CURRENT_TIMESTAMP - interval '7 days'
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
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "owner_id" = ${user.id}::uuid
        AND "unopened_packs" >= ${packCost}
        AND "stamps" >= ${stampCost}
        AND NOT EXISTS (SELECT 1 FROM existing_op)
      RETURNING "stamps", "fish", "unopened_packs", "roaming_cat_id"::text AS "roaming_cat_id"
    ), upserted_cat AS (
      INSERT INTO "companion_cats" (
        "id",
        "owner_id",
        "template_code",
        "name",
        "art_style",
        "rarity",
        "craft",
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
          'isDuplicate', d."is_dup",
          'fishBonus', CASE WHEN d."is_dup" THEN ${DUPLICATE_CAT_FISH_BONUS} ELSE 0 END,
          'cat', jsonb_build_object(
            'id', c."id",
            'templateCode', c."template_code",
            'name', c."name",
            'artStyle', c."art_style",
            'rarity', c."rarity",
            'craft', c."craft",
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
    revalidatePath("/hachimi");
    return {
      ok: true,
      stamps: payload.stamps,
      fish: payload.fish,
      unopenedPacks: payload.unopenedPacks,
      roamingCatId: typeof payload.roamingCatId === "string" ? payload.roamingCatId : normalizedCat.id,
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

export type EquipRoamingCatResult =
  | { ok: true; roamingCatId: string }
  | { ok: false; message: string };

/**
 * Sets one of the current user's owned cats as the active roaming cat in `/hachimi`.
 */
export async function equipRoamingCatAction(catId: string): Promise<EquipRoamingCatResult> {
  const { user } = await requireUser();
  if (!UUID_RE.test(catId)) {
    return { ok: false, message: "未找到对应的小猫档案。" };
  }

  const [row] = await getPrisma().$queryRaw<{ roaming_cat_id: string }[]>`
    WITH updated AS (
      UPDATE "companion_profiles" p
      SET
        "roaming_cat_id" = c."id",
        "updated_at" = CURRENT_TIMESTAMP
      FROM "companion_cats" c
      WHERE p."owner_id" = ${user.id}::uuid
        AND c."owner_id" = ${user.id}::uuid
        AND c."id" = ${catId}::uuid
      RETURNING p."roaming_cat_id"::text AS "roaming_cat_id"
    )
    SELECT "roaming_cat_id" FROM updated
  `;

  if (!row?.roaming_cat_id) {
    return { ok: false, message: "请先拆包结缘这只小猫，再请它进书房漫游。" };
  }

  revalidatePath("/hachimi");
  return { ok: true, roamingCatId: row.roaming_cat_id };
}
