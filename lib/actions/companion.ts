"use server";

import { revalidatePath } from "next/cache";

import { getCurrentSessionUser, requireUser } from "@/lib/auth";
import { todayInDiaryZone } from "@/lib/entries";
import { getPrisma } from "@/lib/prisma";

const REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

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
