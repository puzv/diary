import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { normalizeCompanionLetters } from "@/lib/nook-catalog";
import { getPrisma } from "@/lib/prisma";

import {
  type ClaimLetterGiftResult,
  REQUEST_ID_RE,
  fetchExistingOpPayload,
  opKeyCleanupSql,
  runWithIdempotentOpRecovery,
} from "./shared";

/**
 * Marks a paw-print letter as read in a single SQL statement.
 */
export async function runOpenCompanionLetter(letterId: string): Promise<{ ok: boolean }> {
  const { user } = await requireUser();
  if (!letterId || letterId.length > 80) return { ok: false };

  const updatedRows = await getPrisma().$executeRaw`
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
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
        ) AS elem
        WHERE elem->>'id' = ${letterId}
          AND COALESCE((elem->>'unread')::boolean, false)
      )
  `;

  if (updatedRows > 0) {
    revalidatePath("/hachimi");
  }
  return { ok: true };
}

type ClaimLetterRow = {
  payload: {
    fish?: number;
    giftFish?: number;
    letters?: unknown;
  } | null;
  maybe_raced?: boolean;
};

/**
 * Idempotently claims the dried-fish gift attached to a paw-print letter in one CTE.
 */
export async function runClaimCompanionLetterGift(
  requestId: string,
  letterId: string,
): Promise<ClaimLetterGiftResult> {
  const { user } = await requireUser();
  if (!REQUEST_ID_RE.test(requestId) || !letterId || letterId.length > 80) {
    return { ok: false, message: "请求参数无效，请重试。" };
  }

  const row = await runWithIdempotentOpRecovery<
    ClaimLetterRow,
    NonNullable<ClaimLetterRow["payload"]>
  >(
    async () => {
      const [res] = await getPrisma().$queryRaw<ClaimLetterRow[]>`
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
          SELECT p.ctid AS "cur_ctid", p."owner_id", p."letters"
          FROM "companion_profiles" p
          WHERE p."owner_id" = ${user.id}::uuid
          FOR UPDATE
        ), target_gift AS (
          SELECT
            p."owner_id",
            GREATEST(0, LEAST(100, COALESCE((elem->>'giftFish')::int, 0))) AS "gift_fish"
          FROM locked_profile p,
          LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(p."letters") = 'array' THEN p."letters" ELSE '[]'::jsonb END
          ) AS elem
          WHERE elem->>'id' = ${letterId}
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
          WHERE p."owner_id" = tg."owner_id"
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
      payload: await fetchExistingOpPayload<NonNullable<ClaimLetterRow["payload"]>>(
        user.id,
        requestId,
      ),
    }),
  );
  const payload = row?.payload ?? null;

  if (payload && typeof payload.fish === "number") {
    revalidatePath("/hachimi");
    return {
      ok: true,
      fish: payload.fish,
      giftFish: typeof payload.giftFish === "number" ? payload.giftFish : 0,
      letters: normalizeCompanionLetters(payload.letters),
    };
  }

  return { ok: false, message: "这封明信片的随信小鱼干已经领过啦。" };
}
