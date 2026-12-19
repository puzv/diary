import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { todayInDiaryZone } from "@/lib/entries";
import {
  CAFE_EQUIP_META,
  type CafeEquipId,
  normalizeCafeState,
  normalizeOwnedCats,
} from "@/lib/nook-catalog";
import { getPrisma } from "@/lib/prisma";

import {
  CAFE_ESP_BASE_RATE_C_SQL,
  CAFE_VINYL_CAP_H_C_SQL,
  type ClaimCafeJarResult,
  REQUEST_ID_RE,
  type UpgradeCafeEquipResult,
  barMultSumForCurSql,
  fetchExistingOpPayloadWithCats,
  opKeyCleanupSql,
  ownedCatsJsonSelectSql,
  runWithIdempotentOpRecovery,
  totalTipJarFishExprSql,
} from "./shared";

type ClaimJarRow = {
  payload: {
    fish?: number;
    claimedFish?: number;
    cafeState?: unknown;
  } | null;
  cats: unknown;
  maybe_raced?: boolean;
};

/**
 * Claims accrued + banked dried fish from the Cat Cafe crystal tip jar in a single
 * idempotent PostgreSQL CTE. Strictly awards ONLY dried fish (zero affection).
 */
export async function runClaimCafeTipJar(requestId: string): Promise<ClaimCafeJarResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, message: "请求凭据格式无效，请重试。" };
  }

  const today = todayInDiaryZone();
  const nowMs = Date.now();

  const row = await runWithIdempotentOpRecovery<
    ClaimJarRow,
    NonNullable<ClaimJarRow["payload"]>
  >(
    async () => {
      const [res] = await getPrisma().$queryRaw<ClaimJarRow[]>`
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
            p."cafe_state",
            CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>0 ELSE NULL END AS "bar0",
            CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>1 ELSE NULL END AS "bar1",
            LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'espresso')::int, 1))) AS "esp_lv",
            LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'vinyl')::int, 1))) AS "vin_lv"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
          FOR UPDATE
        ), jar_calc AS (
          SELECT
            c."owner_id",
            c."cafe_state",
            ${CAFE_ESP_BASE_RATE_C_SQL} AS "base_rate",
            ${CAFE_VINYL_CAP_H_C_SQL} AS "cap_h",
            ${barMultSumForCurSql(user.id)} AS "mult_sum"
          FROM cur c
        ), total_calc AS (
          SELECT
            t."owner_id",
            t."cafe_state",
            ${totalTipJarFishExprSql(nowMs)} AS "claimable"
          FROM jar_calc t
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
          WHERE p."owner_id" = tc."owner_id"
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
          ((SELECT "snap_ctid" FROM snap_profile) IS DISTINCT FROM (SELECT "cur_ctid" FROM cur)) AS "maybe_raced"
      `;
      return res;
    },
    () => fetchExistingOpPayloadWithCats<NonNullable<ClaimJarRow["payload"]>>(user.id, requestId),
  );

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

type UpgradeEquipRow = {
  payload: {
    fish?: number;
    cafeState?: unknown;
    newLevel?: number;
  } | null;
  cats: unknown;
  cur_lv: number;
  cur_fish: number;
  maybe_raced?: boolean;
};

/**
 * Upgrades one of the 3 back-bar Cafe equipment pieces (`espresso | dome | vinyl`)
 * from Lv.1 -> Lv.2 (70 fish) or Lv.2 -> Lv.3 (150 fish), banking accrued tip jar fish
 * in a single idempotent PostgreSQL CTE.
 */
export async function runUpgradeCafeEquip(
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

  const row = await runWithIdempotentOpRecovery<
    UpgradeEquipRow,
    NonNullable<UpgradeEquipRow["payload"]>
  >(
    async () => {
      const [res] = await getPrisma().$queryRaw<UpgradeEquipRow[]>`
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
            p."cafe_state",
            CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>0 ELSE NULL END AS "bar0",
            CASE WHEN jsonb_typeof(p."cafe_state"->'barSlots') = 'array' THEN p."cafe_state"->'barSlots'->>1 ELSE NULL END AS "bar1",
            LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'espresso')::int, 1))) AS "esp_lv",
            LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'dome')::int, 1))) AS "dome_lv",
            LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>'vinyl')::int, 1))) AS "vin_lv",
            LEAST(3, GREATEST(1, COALESCE((p."cafe_state"->'equipLevels'->>${equipId})::int, 1))) AS "cur_lv"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
          FOR UPDATE
        ), tip_calc AS (
          SELECT
            c.*,
            CASE c."cur_lv" WHEN 1 THEN ${lv2Cost}::int WHEN 2 THEN ${lv3Cost}::int ELSE 0 END AS "cost",
            ${CAFE_ESP_BASE_RATE_C_SQL} AS "base_rate",
            ${CAFE_VINYL_CAP_H_C_SQL} AS "cap_h",
            ${barMultSumForCurSql(user.id)} AS "mult_sum"
          FROM cur c
        ), banked AS (
          SELECT
            t.*,
            ${totalTipJarFishExprSql(nowMs)} AS "new_banked_fish"
          FROM tip_calc t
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
          WHERE p."owner_id" = b."owner_id"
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
          COALESCE((SELECT "cur_lv" FROM cur), 1) AS "cur_lv",
          COALESCE((SELECT "fish" FROM cur), 0) AS "cur_fish",
          ((SELECT "snap_ctid" FROM snap_profile) IS DISTINCT FROM (SELECT "cur_ctid" FROM cur)) AS "maybe_raced"
      `;
      return res;
    },
    async () => {
      const replay = await fetchExistingOpPayloadWithCats<NonNullable<UpgradeEquipRow["payload"]>>(
        user.id,
        requestId,
      );
      return { ...replay, cur_lv: 1, cur_fish: 0 };
    },
  );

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
