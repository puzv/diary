import { randomInt, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { todayInDiaryZone } from "@/lib/entries";
import {
  ACTIVE_CAT_TEMPLATE_CODES,
  DUPLICATE_CAT_FISH_BONUS,
  MAX_STUDY_CATS,
  STAMP_PACK_COST,
  normalizeCafeState,
  normalizeOwnedCat,
  normalizeOwnedCats,
  normalizeStudyCatIds,
  rollCatCardTemplate,
} from "@/lib/nook-catalog";
import { getPrisma } from "@/lib/prisma";
import { currentSolarTerm } from "@/lib/solar-terms";

import {
  CAFE_ESP_BASE_RATE_C_SQL,
  CAFE_VINYL_CAP_H_C_SQL,
  type DispatchCatResult,
  type DispatchCatTarget,
  type PullCatPackResult,
  REQUEST_ID_RE,
  UUID_RE,
  barMultSumForCurSql,
  fetchExistingOpPayload,
  opKeyCleanupSql,
  ownedCatsJsonSelectSql,
  runWithIdempotentOpRecovery,
  totalTipJarFishExprSql,
} from "./shared";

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
  maybe_raced?: boolean;
};

/**
 * Atomically opens 1 foil booster pack (spending either 1 unopened pack or 7 cat stamps)
 * and upserts the drawn cat into `companion_cats` in a single idempotent PostgreSQL CTE.
 */
export async function runPullCatBoosterPack(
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
  const drawn = rollCatCardTemplate(payMode, randomInt(0, 10000), randomInt(0, 1_000_000));
  const activeTemplateCodes = [...ACTIVE_CAT_TEMPLATE_CODES];
  const solarTerm = currentSolarTerm(todayInDiaryZone())?.name ?? "冬至";
  const newCatId = randomUUID();

  const row = await runWithIdempotentOpRecovery<
    PullCatPackRow,
    NonNullable<PullCatPackRow["payload"]>
  >(
    async () => {
      const [res] = await getPrisma().$queryRaw<PullCatPackRow[]>`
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
          SELECT p.ctid AS "cur_ctid", p."owner_id", p."stamps", p."fish", p."unopened_packs", p."roaming_cat_id", p."study_cat_ids", p."cafe_state"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
          FOR UPDATE
        ), live_study AS (
          SELECT COALESCE(
            jsonb_agg(elem ORDER BY ord),
            '[]'::jsonb
          ) AS "arr"
          FROM cur_profile cp,
          LATERAL jsonb_array_elements_text(
            CASE WHEN jsonb_typeof(cp."study_cat_ids") = 'array' THEN cp."study_cat_ids" ELSE '[]'::jsonb END
          ) WITH ORDINALITY AS t(elem, ord)
          WHERE NOT (COALESCE(cp."cafe_state"->'barSlots', '[]'::jsonb) @> jsonb_build_array(elem))
            AND EXISTS (
              SELECT 1
              FROM "companion_cats" cc
              WHERE cc."owner_id" = ${user.id}::uuid
                AND cc."id"::text = elem
                AND cc."template_code" = ANY(${activeTemplateCodes}::text[])
            )
        ), live_roaming AS (
          SELECT
            CASE
              WHEN cp."roaming_cat_id" IS NOT NULL
                AND NOT (COALESCE(cp."cafe_state"->'barSlots', '[]'::jsonb) @> jsonb_build_array(cp."roaming_cat_id"::text))
                AND EXISTS (
                  SELECT 1
                  FROM "companion_cats" cc
                  WHERE cc."owner_id" = ${user.id}::uuid
                    AND cc."id" = cp."roaming_cat_id"
                    AND cc."template_code" = ANY(${activeTemplateCodes}::text[])
                )
              THEN cp."roaming_cat_id"
              ELSE NULL
            END AS "id"
          FROM cur_profile cp
        ), prev_cat AS (
          SELECT "id"
          FROM "companion_cats"
          WHERE "owner_id" = ${user.id}::uuid AND "template_code" = ${drawn.templateCode}
        ), dup_flag AS (
          SELECT
            EXISTS(SELECT 1 FROM prev_cat) AS "is_dup",
            (SELECT "id" FROM prev_cat LIMIT 1) AS "prev_id"
        ), next_study AS (
          SELECT
            CASE
              WHEN NOT (SELECT "is_dup" FROM dup_flag)
                AND jsonb_array_length(ls."arr") < ${MAX_STUDY_CATS}
              THEN (
                CASE
                  WHEN jsonb_array_length(ls."arr") > 0 THEN ls."arr"
                  WHEN lr."id" IS NOT NULL THEN jsonb_build_array(lr."id"::text)
                  ELSE '[]'::jsonb
                END
              ) || jsonb_build_array(${newCatId}::text)
              ELSE ls."arr"
            END AS "arr"
          FROM live_study ls
          CROSS JOIN live_roaming lr
        ), updated_profile AS (
          UPDATE "companion_profiles" p
          SET
            "unopened_packs" = p."unopened_packs" - ${packCost},
            "stamps" = p."stamps" - ${stampCost},
            "fish" = p."fish" + CASE WHEN (SELECT "is_dup" FROM dup_flag) THEN ${DUPLICATE_CAT_FISH_BONUS} ELSE 0 END,
            "roaming_cat_id" = CASE
              WHEN jsonb_array_length(ns."arr") > 0 THEN (ns."arr"->>0)::uuid
              ELSE NULL
            END,
            "study_cat_ids" = ns."arr",
            "updated_at" = CURRENT_TIMESTAMP
          FROM cur_profile cp
          CROSS JOIN next_study ns
          WHERE p."owner_id" = cp."owner_id"
            AND cp."unopened_packs" >= ${packCost}
            AND cp."stamps" >= ${stampCost}
            AND p."unopened_packs" >= ${packCost}
            AND p."stamps" >= ${stampCost}
            AND NOT EXISTS (SELECT 1 FROM existing_op)
          RETURNING p."stamps", p."fish", p."unopened_packs", p."roaming_cat_id"::text AS "roaming_cat_id", p."study_cat_ids"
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
          RETURNING "result_payload"
        )
        SELECT
          COALESCE(
            (SELECT "result_payload" FROM existing_op),
            (SELECT "result_payload" FROM saved_op)
          ) AS "payload",
          COALESCE((SELECT "stamps" FROM cur_profile), 0) AS "current_stamps",
          COALESCE((SELECT "unopened_packs" FROM cur_profile), 0) AS "current_packs",
          ((SELECT "snap_ctid" FROM snap_profile) IS DISTINCT FROM (SELECT "cur_ctid" FROM cur_profile)) AS "maybe_raced"
      `;
      return res;
    },
    async () => ({
      payload: await fetchExistingOpPayload<NonNullable<PullCatPackRow["payload"]>>(user.id, requestId),
      current_stamps: 0,
      current_packs: 0,
    }),
  );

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
      roamingCatId: typeof payload.roamingCatId === "string" ? payload.roamingCatId : null,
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
export async function runDispatchCompanionCat(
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
  const activeTemplateCodes = [...ACTIVE_CAT_TEMPLATE_CODES];

  const [row] = await getPrisma().$queryRaw<DispatchRow[]>`
    WITH valid_target AS (
      SELECT
        ${isClearingSlot}::boolean
        OR EXISTS (
          SELECT 1
          FROM "companion_cats"
          WHERE "owner_id" = ${user.id}::uuid
            AND "id" = NULLIF(${targetCatText}, '')::uuid
            AND "template_code" = ANY(${activeTemplateCodes}::text[])
        ) AS "ok"
    ), cur AS MATERIALIZED (
      SELECT
        p."study_cat_ids",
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
        c."bar0",
        c."bar1",
        c."study_cat_ids",
        c."cafe_state",
        ${CAFE_ESP_BASE_RATE_C_SQL} AS "base_rate",
        ${CAFE_VINYL_CAP_H_C_SQL} AS "cap_h",
        ${barMultSumForCurSql(user.id)} AS "mult_sum"
      FROM cur c
    ), banked AS (
      SELECT
        t.*,
        ${totalTipJarFishExprSql(nowMs)} AS "new_banked_fish"
      FROM tip_calc t
    ), cleaned_study AS (
      SELECT COALESCE(
        jsonb_agg(elem) FILTER (
          WHERE elem <> ${targetCatText}
            AND EXISTS (
              SELECT 1
              FROM "companion_cats" cc
              WHERE cc."owner_id" = ${user.id}::uuid
                AND cc."id"::text = elem
                AND cc."template_code" = ANY(${activeTemplateCodes}::text[])
            )
        ),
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
      ${ownedCatsJsonSelectSql(user.id)}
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
