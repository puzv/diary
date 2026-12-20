import { revalidatePath } from "next/cache";

import { todayInDiaryZone } from "@/lib/entries";
import {
  type OwnedCompanionCat,
  STUDY_DAILY_FEED_LIMIT,
  STUDY_FEED_BASE_BOND,
  STUDY_FEED_BOWL_BONUS,
  STUDY_FEED_COOLDOWN_MS,
  STUDY_FEED_FISH_COST,
  type StudyFeedState,
  normalizeOwnedCats,
  normalizeStudyFeedState,
} from "@/lib/nook-catalog";
import type { CatRarity } from "@/lib/nook/catalog-data";
import {
  DEFAULT_MOBILE_SCENE_ID,
  type MobileAccessorySlot,
  type MobileCosmeticsState,
  canCatEquipMobileAccessory,
  getMobileAccessoryById,
  getMobileSceneById,
  hasRequiredCatForMobileCosmetic,
  normalizeMobileCosmetics,
} from "@/lib/nook/mobile-cosmetics";
import { getPrisma } from "@/lib/prisma";

import {
  ACTIVE_CAT_TEMPLATE_CODES_ARR,
  REQUEST_ID_RE,
  UUID_RE,
  fetchExistingOpPayload,
  opKeyCleanupSql,
  runWithIdempotentOpRecovery,
} from "./shared";

export type SetMobileFeaturedCatResult =
  | { ok: true; activeCatId: string }
  | { ok: false; message: string };

export type FeedMobileCatResult =
  | {
      ok: true;
      fedCatId: string;
      fish: number;
      bondGain: number;
      usedBowlBonus: boolean;
      studyFeedState: StudyFeedState;
      cats: OwnedCompanionCat[];
      serverNowMs: number;
    }
  | { ok: false; message: string };

type SetFeaturedRow = {
  cat_found: boolean;
  active_cat_id: string | null;
};

/**
 * Updates only `companion_profiles.mobile_featured_cat_id` for an owned active cat
 * without mutating Web study/cafe placement, room state, or inventory.
 */
export async function runSetMobileFeaturedCat(
  ownerId: string,
  catId: string,
): Promise<SetMobileFeaturedCatResult> {
  if (!UUID_RE.test(catId)) {
    return { ok: false, message: "未找到对应的小猫档案。" };
  }

  const [row] = await getPrisma().$queryRaw<SetFeaturedRow[]>`
    WITH valid_cat AS (
      SELECT c."id"
      FROM "companion_cats" c
      WHERE c."owner_id" = ${ownerId}::uuid
        AND c."id" = ${catId}::uuid
        AND c."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
      LIMIT 1
    ), updated AS (
      UPDATE "companion_profiles" p
      SET
        "mobile_featured_cat_id" = vc."id",
        "updated_at" = CURRENT_TIMESTAMP
      FROM valid_cat vc
      WHERE p."owner_id" = ${ownerId}::uuid
      RETURNING p."mobile_featured_cat_id"::text AS "active_cat_id"
    )
    SELECT
      EXISTS(SELECT 1 FROM valid_cat) AS "cat_found",
      (SELECT "active_cat_id" FROM updated) AS "active_cat_id"
  `;

  if (!row?.cat_found) {
    return { ok: false, message: "未找到对应的小猫档案。" };
  }
  if (!row.active_cat_id) {
    return { ok: false, message: "伴读档案尚未初始化，请先刷新页面。" };
  }

  return { ok: true, activeCatId: row.active_cat_id };
}

type FeedMobileRow = {
  payload: {
    fedCatId?: string;
    fish?: number;
    bondGain?: number;
    usedBowlBonus?: boolean;
    studyFeedState?: unknown;
    cats?: unknown;
  } | null;
  profile_exists: boolean;
  cat_found: boolean;
  cur_fish: number;
  used_today: number;
  cooldown_ms: number;
  maybe_raced?: boolean;
};

/**
 * Feeds one owned mobile companion cat (`-5 fish`, `+15` affection or `+18` with
 * floor `ceramic_bowl`) in a single idempotent PostgreSQL CTE sharing the daily
 * `study_feed_state` limit and cooldown. Never fails because Web cats are in Cat Cafe.
 */
export async function runFeedMobileCat(
  ownerId: string,
  requestId: string,
  explicitCatId?: string,
): Promise<FeedMobileCatResult> {
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  const hasExplicitCat = explicitCatId !== undefined;
  if (hasExplicitCat && !UUID_RE.test(explicitCatId)) {
    return { ok: false, message: "未找到对应的小猫档案。" };
  }

  const today = todayInDiaryZone();
  const nowMs = Date.now();
  const explicitCatText = explicitCatId ?? "";

  const row = await runWithIdempotentOpRecovery<
    FeedMobileRow,
    NonNullable<FeedMobileRow["payload"]>
  >(
    async () => {
      const [res] = await getPrisma().$queryRaw<FeedMobileRow[]>`
        WITH cleanup AS (
          ${opKeyCleanupSql(ownerId)}
        ), existing_op AS (
          SELECT "result_payload"
          FROM "companion_op_keys"
          WHERE "owner_id" = ${ownerId}::uuid AND "request_id" = ${requestId}
        ), snap_profile AS MATERIALIZED (
          SELECT p.ctid AS "snap_ctid"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${ownerId}::uuid
        ), cur AS MATERIALIZED (
          SELECT
            p.ctid AS "cur_ctid",
            p."owner_id",
            p."fish",
            p."mobile_featured_cat_id",
            p."roaming_cat_id",
            p."study_feed_state",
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
          WHERE p."owner_id" = ${ownerId}::uuid
          FOR UPDATE
        ), target_cat AS (
          SELECT c."id" AS "cat_id"
          FROM cur p
          JOIN "companion_cats" c
            ON c."owner_id" = ${ownerId}::uuid
           AND c."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
           AND (
             NOT ${hasExplicitCat}::boolean
             OR c."id" = NULLIF(${explicitCatText}, '')::uuid
           )
          ORDER BY
            CASE
              WHEN ${hasExplicitCat}::boolean AND c."id" = NULLIF(${explicitCatText}, '')::uuid THEN -1
              WHEN p."mobile_featured_cat_id" IS NOT NULL AND c."id" = p."mobile_featured_cat_id" THEN 0
              WHEN p."roaming_cat_id" IS NOT NULL AND c."id" = p."roaming_cat_id" THEN 1
              ELSE 2
            END ASC,
            c."created_at" ASC
          LIMIT 1
        ), bond_calc AS (
          SELECT
            c.*,
            tc."cat_id" AS "target_cat_id",
            CASE WHEN c."has_bowl" THEN ${STUDY_FEED_BASE_BOND + STUDY_FEED_BOWL_BONUS}::int ELSE ${STUDY_FEED_BASE_BOND}::int END AS "bond_gain"
          FROM cur c
          LEFT JOIN target_cat tc ON true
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
            AND bc."target_cat_id" IS NOT NULL
            AND bc."fish" >= ${STUDY_FEED_FISH_COST}
            AND p."fish" >= ${STUDY_FEED_FISH_COST}
            AND bc."used_today" < ${STUDY_DAILY_FEED_LIMIT}
            AND bc."cooldown_ms" = 0
          RETURNING p."fish", p."study_feed_state", bc."target_cat_id", bc."bond_gain", bc."has_bowl"
        ), updated_cat AS (
          UPDATE "companion_cats" c
          SET
            "affection" = c."affection" + up."bond_gain",
            "updated_at" = CURRENT_TIMESTAMP
          FROM updated_profile up
          WHERE c."owner_id" = ${ownerId}::uuid
            AND c."id" = up."target_cat_id"
            AND c."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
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
                  WHEN EXISTS (SELECT 1 FROM updated_cat uc WHERE uc."id" = c."id") THEN (SELECT "bond_gain" FROM updated_profile LIMIT 1)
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
            AND c."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
        ), saved_op AS (
          INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
          SELECT
            ${ownerId}::uuid,
            ${requestId},
            'FEED_MOBILE_CAT',
            jsonb_build_object(
              'fedCatId', up."target_cat_id"::text,
              'fish', up."fish",
              'bondGain', up."bond_gain",
              'usedBowlBonus', up."has_bowl",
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
          EXISTS(SELECT 1 FROM cur) AS "profile_exists",
          EXISTS(SELECT 1 FROM target_cat) AS "cat_found",
          COALESCE((SELECT "fish" FROM cur), 0) AS "cur_fish",
          COALESCE((SELECT "used_today" FROM cur), 0) AS "used_today",
          COALESCE((SELECT "cooldown_ms" FROM cur), 0)::double precision AS "cooldown_ms",
          ((SELECT "snap_ctid" FROM snap_profile) IS DISTINCT FROM (SELECT "cur_ctid" FROM cur)) AS "maybe_raced"
      `;
      return res;
    },
    async () => ({
      payload: await fetchExistingOpPayload<NonNullable<FeedMobileRow["payload"]>>(
        ownerId,
        requestId,
      ),
      profile_exists: true,
      cat_found: true,
      cur_fish: 0,
      used_today: 0,
      cooldown_ms: 0,
    }),
  );

  if (row?.payload && typeof row.payload.fish === "number" && typeof row.payload.fedCatId === "string") {
    revalidatePath("/hachimi");
    return {
      ok: true,
      fedCatId: row.payload.fedCatId,
      fish: row.payload.fish,
      bondGain: typeof row.payload.bondGain === "number" ? row.payload.bondGain : STUDY_FEED_BASE_BOND,
      usedBowlBonus: Boolean(row.payload.usedBowlBonus),
      studyFeedState: normalizeStudyFeedState(row.payload.studyFeedState, today),
      cats: normalizeOwnedCats(row.payload.cats),
      serverNowMs: nowMs,
    };
  }

  if (!row?.profile_exists) {
    return { ok: false, message: "伴读档案尚未初始化，请先刷新页面。" };
  }
  if (!row.cat_found) {
    return {
      ok: false,
      message: hasExplicitCat
        ? "未找到对应的小猫档案。"
        : "还没结缘小猫呢，先拆开一包伴读猫包吧。",
    };
  }
  if (row.used_today >= STUDY_DAILY_FEED_LIMIT) {
    return { ok: false, message: `今天已经喂饱 ${STUDY_DAILY_FEED_LIMIT} 次啦，明天再来投喂小鱼饼吧。` };
  }
  if (row.cooldown_ms > 0) {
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

export type BuyMobileCosmeticKind = "accessory" | "scene";

export type BuyMobileCosmeticResult =
  | {
      ok: true;
      fish: number;
      mobileCosmetics: MobileCosmeticsState;
      kind: BuyMobileCosmeticKind;
      itemId: string;
    }
  | { ok: false; message: string };

export type UpdateMobileCosmeticsAction =
  | {
      action: "equip_accessory";
      catId: string;
      slot: MobileAccessorySlot;
      accessoryId: string;
    }
  | {
      action: "reset_cat_loadout";
      catId: string;
    }
  | {
      action: "select_scene";
      sceneId: string;
    }
  | {
      action: "set_auto_match_ur";
      autoMatchUr: boolean;
    };

export type UpdateMobileCosmeticsResult =
  | { ok: true; mobileCosmetics: MobileCosmeticsState }
  | { ok: false; message: string };

type BuyCosmeticPayload = {
  fish?: number;
  mobileCosmetics?: unknown;
  kind?: BuyMobileCosmeticKind;
  itemId?: string;
};

type LockedCosmeticProfileRow = {
  fish: number;
  mobile_cosmetics: unknown;
};

type OwnedCatSummaryRow = {
  id: string;
  template_code: string;
  rarity: string;
};

/**
 * Purchases one mobile accessory or stage scene with real DB `fish` and persists
 * ownership inside `companion_profiles.mobile_cosmetics` with idempotency via
 * `companion_op_keys`. Never mutates Web-only columns.
 */
export async function runBuyMobileCosmetic(
  ownerId: string,
  requestId: string,
  kind: BuyMobileCosmeticKind,
  itemId: string,
): Promise<BuyMobileCosmeticResult> {
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  const accessoryItem = kind === "accessory" ? getMobileAccessoryById(itemId) : null;
  const sceneItem = kind === "scene" ? getMobileSceneById(itemId) : null;

  if (!accessoryItem && !sceneItem) {
    return { ok: false, message: "未找到对应的装扮商品。" };
  }
  if (sceneItem && sceneItem.id === DEFAULT_MOBILE_SCENE_ID) {
    return { ok: false, message: "默认场景已拥有，无需购买。" };
  }

  const priceFish = accessoryItem ? accessoryItem.priceFish : sceneItem!.priceFish;
  const requiredCatCodes = accessoryItem
    ? accessoryItem.requiredCatCodes
    : sceneItem!.requiredCatCodes;

  const outcome = await getPrisma().$transaction(async (tx) => {
    const [profile] = await tx.$queryRaw<LockedCosmeticProfileRow[]>`
      SELECT "fish", "mobile_cosmetics"
      FROM "companion_profiles"
      WHERE "owner_id" = ${ownerId}::uuid
      FOR UPDATE
    `;
    if (!profile) {
      return { ok: false as const, message: "伴读档案尚未初始化，请先刷新页面。" };
    }

    const [existingOp] = await tx.$queryRaw<{ result_payload: BuyCosmeticPayload }[]>`
      SELECT "result_payload"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${ownerId}::uuid AND "request_id" = ${requestId}
      LIMIT 1
    `;
    if (
      existingOp?.result_payload &&
      typeof existingOp.result_payload.fish === "number" &&
      existingOp.result_payload.mobileCosmetics
    ) {
      return {
        ok: true as const,
        fish: existingOp.result_payload.fish,
        mobileCosmetics: normalizeMobileCosmetics(existingOp.result_payload.mobileCosmetics),
        kind: existingOp.result_payload.kind === "scene" ? ("scene" as const) : ("accessory" as const),
        itemId:
          typeof existingOp.result_payload.itemId === "string"
            ? existingOp.result_payload.itemId
            : itemId,
      };
    }

    const cats = await tx.$queryRaw<OwnedCatSummaryRow[]>`
      SELECT "id"::text AS "id", "template_code", "rarity"
      FROM "companion_cats"
      WHERE "owner_id" = ${ownerId}::uuid
        AND "template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
    `;
    const validCatIds = new Set(cats.map((c) => c.id));
    const ownedCodes = new Set(cats.map((c) => c.template_code));
    const cosmetics = normalizeMobileCosmetics(profile.mobile_cosmetics, validCatIds);

    if (kind === "accessory" && cosmetics.ownedAccessoryIds.includes(itemId)) {
      return { ok: false as const, message: "已经拥有这件饰品啦。" };
    }
    if (kind === "scene" && cosmetics.ownedSceneIds.includes(itemId)) {
      return { ok: false as const, message: "已经拥有这个舞台场景啦。" };
    }

    if (!hasRequiredCatForMobileCosmetic(requiredCatCodes, ownedCodes)) {
      return {
        ok: false as const,
        message:
          kind === "scene"
            ? "需要先抽到对应 UR 小猫才能解锁购买该专属场景。"
            : "需要先抽到对应小猫才能在市场解锁该专属饰品。",
      };
    }

    const currentFish = Number(profile.fish);
    if (currentFish < priceFish) {
      return { ok: false as const, message: `小鱼干不足 ${priceFish} 🐟，先去攒一点再买吧。` };
    }

    const nextFish = currentFish - priceFish;
    const nextCosmetics: MobileCosmeticsState = {
      ...cosmetics,
      ownedAccessoryIds:
        kind === "accessory"
          ? [...cosmetics.ownedAccessoryIds, itemId]
          : cosmetics.ownedAccessoryIds,
      ownedSceneIds:
        kind === "scene"
          ? [...cosmetics.ownedSceneIds, itemId]
          : cosmetics.ownedSceneIds,
    };

    const nextCosmeticsJson = JSON.stringify(nextCosmetics);
    await tx.$executeRaw`
      UPDATE "companion_profiles"
      SET
        "fish" = ${nextFish},
        "mobile_cosmetics" = ${nextCosmeticsJson}::jsonb,
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "owner_id" = ${ownerId}::uuid
    `;

    const payloadJson = JSON.stringify({
      fish: nextFish,
      mobileCosmetics: nextCosmetics,
      kind,
      itemId,
    });
    await tx.$executeRaw`${opKeyCleanupSql(ownerId)}`;
    await tx.$executeRaw`
      INSERT INTO "companion_op_keys" ("owner_id", "request_id", "op_type", "result_payload")
      VALUES (${ownerId}::uuid, ${requestId}, 'MOBILE_BUY_COSMETIC', ${payloadJson}::jsonb)
    `;

    return {
      ok: true as const,
      fish: nextFish,
      mobileCosmetics: nextCosmetics,
      kind,
      itemId,
    };
  });

  if (outcome.ok) {
    revalidatePath("/hachimi");
  }
  return outcome;
}

/**
 * Updates mobile-only equipped accessories, selected stage scene, or `autoMatchUr`
 * inside `companion_profiles.mobile_cosmetics` without mutating Web-only columns.
 */
export async function runUpdateMobileCosmetics(
  ownerId: string,
  input: UpdateMobileCosmeticsAction,
): Promise<UpdateMobileCosmeticsResult> {
  return getPrisma().$transaction(async (tx) => {
    const [profile] = await tx.$queryRaw<LockedCosmeticProfileRow[]>`
      SELECT "fish", "mobile_cosmetics"
      FROM "companion_profiles"
      WHERE "owner_id" = ${ownerId}::uuid
      FOR UPDATE
    `;
    if (!profile) {
      return { ok: false as const, message: "伴读档案尚未初始化，请先刷新页面。" };
    }

    const cats = await tx.$queryRaw<OwnedCatSummaryRow[]>`
      SELECT "id"::text AS "id", "template_code", "rarity"
      FROM "companion_cats"
      WHERE "owner_id" = ${ownerId}::uuid
        AND "template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
    `;
    const catById = new Map(cats.map((c) => [c.id, c]));
    const ownedCodes = new Set(cats.map((c) => c.template_code));
    const current = normalizeMobileCosmetics(profile.mobile_cosmetics, new Set(catById.keys()));

    let next: MobileCosmeticsState = current;

    if (input.action === "set_auto_match_ur") {
      next = { ...current, autoMatchUr: input.autoMatchUr };
    } else if (input.action === "select_scene") {
      const scene = getMobileSceneById(input.sceneId);
      if (!scene) {
        return { ok: false as const, message: "未找到对应的舞台场景。" };
      }
      if (!current.ownedSceneIds.includes(scene.id)) {
        return { ok: false as const, message: "请先在场景市场购买该舞台。" };
      }
      if (!hasRequiredCatForMobileCosmetic(scene.requiredCatCodes, ownedCodes)) {
        return { ok: false as const, message: "需要先抽到对应 UR 小猫才能启用该专属场景。" };
      }
      next = { ...current, selectedSceneId: scene.id, autoMatchUr: false };
    } else if (input.action === "reset_cat_loadout") {
      if (!UUID_RE.test(input.catId) || !catById.has(input.catId)) {
        return { ok: false as const, message: "未找到对应的小猫档案。" };
      }
      const nextLoadouts = { ...current.loadoutsByCatId };
      delete nextLoadouts[input.catId];
      next = { ...current, loadoutsByCatId: nextLoadouts };
    } else if (input.action === "equip_accessory") {
      if (!UUID_RE.test(input.catId)) {
        return { ok: false as const, message: "未找到对应的小猫档案。" };
      }
      const targetCat = catById.get(input.catId);
      if (!targetCat) {
        return { ok: false as const, message: "未找到对应的小猫档案。" };
      }
      if (
        input.accessoryId === "none" &&
        ((input.slot === "head" && (targetCat.rarity === "N" || targetCat.rarity === "R")) ||
          (input.slot === "aura" &&
            (targetCat.rarity === "N" || targetCat.rarity === "R" || targetCat.rarity === "SR")))
      ) {
        return {
          ok: false as const,
          message:
            input.slot === "head" ? "升至 SR 阶解锁头饰栏" : "升至 SSR 阶解锁星眸光韵栏",
        };
      }
      if (input.accessoryId !== "default" && input.accessoryId !== "none") {
        const item = getMobileAccessoryById(input.accessoryId);
        if (!item || item.slot !== input.slot) {
          return { ok: false as const, message: "饰品与部位不匹配。" };
        }
        if (!current.ownedAccessoryIds.includes(item.id)) {
          return { ok: false as const, message: "请先在饰品市场购买这件饰品。" };
        }
        const canEquip = canCatEquipMobileAccessory(targetCat.rarity as CatRarity, item);
        if (!canEquip.ok) {
          return { ok: false as const, message: canEquip.reason ?? "当前小猫暂不可佩戴该饰品。" };
        }
      }
      const nextLoadouts = { ...current.loadoutsByCatId };
      const existing = { ...(nextLoadouts[input.catId] ?? {}) };
      if (input.accessoryId === "default") {
        delete existing[input.slot];
      } else {
        existing[input.slot] = input.accessoryId;
      }
      if (Object.keys(existing).length === 0) {
        delete nextLoadouts[input.catId];
      } else {
        nextLoadouts[input.catId] = existing;
      }
      next = { ...current, loadoutsByCatId: nextLoadouts };
    } else {
      return { ok: false as const, message: "不支持的装扮操作。" };
    }

    const nextJson = JSON.stringify(next);
    await tx.$executeRaw`
      UPDATE "companion_profiles"
      SET
        "mobile_cosmetics" = ${nextJson}::jsonb,
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "owner_id" = ${ownerId}::uuid
    `;

    return { ok: true as const, mobileCosmetics: next };
  });
}
