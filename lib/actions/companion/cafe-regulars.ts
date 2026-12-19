import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { LETTER_TEMPLATES_COPY } from "@/lib/copy/hachimi";
import { todayInDiaryZone } from "@/lib/entries";
import {
  ALL_CAFE_RECIPES,
  CAFE_DAILY_ORDER_LIMIT,
  CAFE_REGULARS,
  MAX_COMPANION_LETTERS,
  normalizeCafeState,
  normalizeCompanionLetters,
  normalizeOwnedCats,
} from "@/lib/nook-catalog";
import { getPrisma } from "@/lib/prisma";

import {
  ACTIVE_CAT_TEMPLATE_CODES_ARR,
  type AdvanceRegularResult,
  CAFE_CAT_TIP_MULT_MC_SQL,
  CAFE_DOME_MULT_BS_SQL,
  REQUEST_ID_RE,
  type ServeCafeRegularResult,
  fetchExistingOpPayloadWithCats,
  opKeyCleanupSql,
  ownedCatsJsonSelectSql,
  runWithIdempotentOpRecovery,
} from "./shared";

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
  maybe_raced?: boolean;
};

/**
 * Serves one of the unlocked Barista drinks to the currently seated street-corner regular.
 * Enforces `<= 3` served regulars per Shanghai day, awards ONLY dried fish (zero affection!),
 * and sends a milestone letter upon serving 3 total regulars — all in one idempotent CTE.
 */
export async function runServeCafeRegular(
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

  const row = await runWithIdempotentOpRecovery<
    ServeRegularRow,
    NonNullable<ServeRegularRow["payload"]>
  >(
    async () => {
      const [res] = await getPrisma().$queryRaw<ServeRegularRow[]>`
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
          FOR UPDATE
        ), bar_stats AS (
          SELECT
            c."owner_id",
            c."cafe_state",
            c."letters",
            c."bar0",
            c."bar1",
            c."dome_lv",
            c."cust_idx",
            c."orders_today",
            c."already_served",
            c."total_served",
            COUNT(mc."id")::int AS "bar_count",
            COALESCE(AVG(${CAFE_CAT_TIP_MULT_MC_SQL}), 1.0) AS "avg_mult",
            COALESCE(MIN(mc."name"), '吧台小猫') AS "lead_name",
            COALESCE(jsonb_agg(mc."template_code") FILTER (WHERE mc."template_code" IS NOT NULL), '[]'::jsonb) AS "bar_templates"
          FROM cur c
          LEFT JOIN "companion_cats" mc
            ON mc."owner_id" = ${user.id}::uuid
            AND mc."template_code" = ANY(${ACTIVE_CAT_TEMPLATE_CODES_ARR}::text[])
            AND (mc."id"::text = c."bar0" OR mc."id"::text = c."bar1")
          GROUP BY
            c."owner_id", c."cafe_state", c."letters", c."bar0", c."bar1", c."dome_lv",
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
            ${CAFE_DOME_MULT_BS_SQL} AS "dome_mult"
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
          WHERE p."owner_id" = rc."owner_id"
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
          COALESCE((SELECT "orders_today" FROM calc), 0) AS "orders_today",
          COALESCE((SELECT "already_served" FROM calc), false) AS "already_served",
          COALESCE((SELECT "recipe_unlocked" FROM calc), false) AS "recipe_unlocked",
          ((SELECT "snap_ctid" FROM snap_profile) IS DISTINCT FROM (SELECT "cur_ctid" FROM cur)) AS "maybe_raced"
      `;
      return res;
    },
    async () => {
      const replay = await fetchExistingOpPayloadWithCats<NonNullable<ServeRegularRow["payload"]>>(
        user.id,
        requestId,
      );
      return { ...replay, orders_today: 0, already_served: false, recipe_unlocked: true };
    },
  );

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

/**
 * Rings the cafe counter bell to welcome the next street-corner regular (up to 3 orders/day).
 */
export async function runAdvanceCafeRegular(): Promise<AdvanceRegularResult> {
  const { user } = await requireUser();
  const today = todayInDiaryZone();
  const nowMs = Date.now();

  const [row] = await getPrisma().$queryRaw<
    { cafe_state: unknown; cats: unknown; orders_today: number }[]
  >`
    WITH cur AS MATERIALIZED (
      SELECT
        p."owner_id",
        p."cafe_state",
        CASE
          WHEN p."cafe_state"->>'orderDate' = ${today}
          THEN GREATEST(0, COALESCE((p."cafe_state"->>'orderCount')::int, 0))
          ELSE 0
        END AS "orders_today",
        COALESCE((p."cafe_state"->>'customerIdx')::int, 0) AS "cust_idx"
      FROM "companion_profiles" p
      WHERE p."owner_id" = ${user.id}::uuid
      FOR UPDATE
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
      WHERE p."owner_id" = c."owner_id"
        AND c."orders_today" < ${CAFE_DAILY_ORDER_LIMIT}
      RETURNING p."cafe_state"
    ), owned_cats AS (
      ${ownedCatsJsonSelectSql(user.id)}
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
