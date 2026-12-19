import { revalidatePath } from "next/cache";

import { getCurrentSessionUser, requireUser } from "@/lib/auth";
import { todayInDiaryZone } from "@/lib/entries";
import {
  DAILY_CHECKIN_STUDY_BOND,
  FLOORINGS,
  type FlooringId,
  NookCatalog,
  type NookInventory,
  type NookItemKind,
  WALLPAPERS,
  type WallpaperId,
  normalizeInventory,
  validateRoomStateStructure,
} from "@/lib/nook-catalog";
import { getPrisma } from "@/lib/prisma";

import {
  ACTIVE_CAT_TEMPLATE_CODES_ARR,
  type BuyNookEntryResult,
  type ConvertStampResult,
  type DailyCheckinResult,
  REQUEST_ID_RE,
  type SaveNookRoomResult,
  fetchExistingOpPayload,
  opKeyCleanupSql,
  runWithIdempotentOpRecovery,
} from "./shared";

/**
 * Non-blocking daily check-in called in browser idle time so opening or saving
 * diary pages never waits on companion supply settlement.
 * Also applies `+8` affection to stationed Study cats once per Shanghai calendar day.
 */
export async function runClaimDailySupply(): Promise<DailyCheckinResult> {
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
      RETURNING "owner_id", "study_cat_ids", "roaming_cat_id", "mobile_featured_cat_id", "cafe_state"
    ), checkin_bond AS (
      UPDATE "companion_cats" c
      SET
        "affection" = c."affection" + ${DAILY_CHECKIN_STUDY_BOND},
        "updated_at" = CURRENT_TIMESTAMP
      FROM upserted u
      WHERE c."owner_id" = ${user.id}::uuid
        AND c."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
        AND NOT (COALESCE(u."cafe_state"->'barSlots', '[]'::jsonb) @> jsonb_build_array(c."id"::text))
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
          OR (
            u."mobile_featured_cat_id" IS NOT NULL
            AND c."id" = u."mobile_featured_cat_id"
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
  maybe_raced?: boolean;
};

/**
 * Idempotently converts 1 Cat Stamp into 10 Dried Fish in a single atomic
 * PostgreSQL CTE using `(owner_id, request_id)` as the retry key.
 */
export async function runConvertStampToFish(requestId: string): Promise<ConvertStampResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  const row = await runWithIdempotentOpRecovery<ConvertRow, NonNullable<ConvertRow["payload"]>>(
    async () => {
      const [res] = await getPrisma().$queryRaw<ConvertRow[]>`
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
          SELECT p.ctid AS "cur_ctid", p."owner_id", p."stamps"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
          FOR UPDATE
        ), updated_profile AS (
          UPDATE "companion_profiles" p
          SET
            "stamps" = p."stamps" - 1,
            "fish" = p."fish" + 10,
            "updated_at" = CURRENT_TIMESTAMP
          FROM locked_profile lp
          WHERE p."owner_id" = lp."owner_id"
            AND lp."stamps" >= 1
            AND p."stamps" >= 1
            AND NOT EXISTS (SELECT 1 FROM existing_op)
          RETURNING p."stamps", p."fish", p."unopened_packs"
        ), saved_op AS (
          INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
          SELECT
            ${user.id}::uuid,
            ${requestId},
            'CONVERT_STAMP',
            jsonb_build_object('stamps', "stamps", 'fish', "fish", 'unopenedPacks', "unopened_packs")
          FROM updated_profile
          RETURNING "result_payload"
        )
        SELECT
          COALESCE(
            (SELECT "result_payload" FROM existing_op),
            (SELECT "result_payload" FROM saved_op)
          ) AS "payload",
          ((SELECT "snap_ctid" FROM snap_profile) IS DISTINCT FROM (SELECT "cur_ctid" FROM locked_profile)) AS "maybe_raced"
      `;
      return res;
    },
    async () => ({
      payload: await fetchExistingOpPayload<NonNullable<ConvertRow["payload"]>>(user.id, requestId),
    }),
  );
  const payload = row?.payload ?? null;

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

type BuyNookRow = {
  payload: {
    fish?: number;
    inventory?: unknown;
  } | null;
  already_owned: boolean;
  current_fish: number;
  maybe_raced?: boolean;
};

/**
 * Idempotently unlocks a shop wallpaper, flooring tile, or furniture item using
 * dried fish in a single atomic PostgreSQL CTE keyed by `(owner_id, request_id)`.
 */
export async function runBuyNookShopEntry(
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

  const row = await runWithIdempotentOpRecovery<BuyNookRow, NonNullable<BuyNookRow["payload"]>>(
    async () => {
      const [res] = await getPrisma().$queryRaw<BuyNookRow[]>`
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
        ), cur_profile AS MATERIALIZED (
          SELECT p.ctid AS "cur_ctid", p."owner_id", p."fish", p."inventory"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
          FOR UPDATE
        ), updated_profile AS (
          UPDATE "companion_profiles" p
          SET
            "fish" = p."fish" - ${price},
            "inventory" = jsonb_set(
              CASE WHEN jsonb_typeof(p."inventory") = 'object' THEN p."inventory" ELSE '{}'::jsonb END,
              ARRAY[${invKey}]::text[],
              COALESCE(p."inventory"->${invKey}, '[]'::jsonb) || ${targetJson}::jsonb,
              true
            ),
            "updated_at" = CURRENT_TIMESTAMP
          FROM cur_profile cp
          WHERE p."owner_id" = cp."owner_id"
            AND cp."fish" >= ${price}
            AND p."fish" >= ${price}
            AND NOT (COALESCE(cp."inventory"->${invKey}, '[]'::jsonb) @> ${targetJson}::jsonb)
            AND NOT EXISTS (SELECT 1 FROM existing_op)
          RETURNING p."fish", p."inventory"
        ), saved_op AS (
          INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
          SELECT
            ${user.id}::uuid,
            ${requestId},
            'BUY_NOOK_ITEM',
            jsonb_build_object('fish', "fish", 'inventory', "inventory")
          FROM updated_profile
          RETURNING "result_payload"
        )
        SELECT
          COALESCE(
            (SELECT "result_payload" FROM existing_op),
            (SELECT "result_payload" FROM saved_op)
          ) AS "payload",
          COALESCE((SELECT (COALESCE("inventory"->${invKey}, '[]'::jsonb) @> ${targetJson}::jsonb) FROM cur_profile), false) AS "already_owned",
          COALESCE((SELECT "fish" FROM cur_profile), 0) AS "current_fish",
          ((SELECT "snap_ctid" FROM snap_profile) IS DISTINCT FROM (SELECT "cur_ctid" FROM cur_profile)) AS "maybe_raced"
      `;
      return res;
    },
    async () => ({
      payload: await fetchExistingOpPayload<NonNullable<BuyNookRow["payload"]>>(user.id, requestId),
      already_owned: false,
      current_fish: 0,
    }),
  );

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

const FULL_CATALOG_INVENTORY: NookInventory = {
  ownedWalls: Object.keys(WALLPAPERS) as WallpaperId[],
  ownedFloors: Object.keys(FLOORINGS) as FlooringId[],
  ownedItems: Object.keys(NookCatalog) as NookItemKind[],
};

/**
 * Validates room layout geometry and enforces server-side ownership containment
 * in one PostgreSQL UPDATE before saving `room_state`.
 */
export async function runSaveNookRoomState(rawState: unknown): Promise<SaveNookRoomResult> {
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
