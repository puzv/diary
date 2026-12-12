import { Prisma } from "@prisma/client";

import { getPrisma } from "@/lib/prisma";
import {
  CAFE_DOME_ORDER_MULTS,
  CAFE_ESPRESSO_BASE_RATES,
  CAFE_VINYL_CAP_HOURS,
  CAT_PROMOTION_TIERS,
  type CafeState,
  type CompanionLetter,
  type NookInventory,
  type NookRoomState,
  type OwnedCompanionCat,
  type StudyFeedState,
} from "@/lib/nook-catalog";

export const REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DailyCheckinResult =
  | { ok: false }
  | { ok: true; justClaimed: boolean; today: string };

export type ConvertStampResult =
  | { ok: true; stamps: number; fish: number; unopenedPacks: number }
  | { ok: false; message: string };

export type BuyNookEntryResult =
  | { ok: true; fish: number; inventory: NookInventory }
  | { ok: false; message: string };

export type SaveNookRoomResult =
  | { ok: true; state: NookRoomState }
  | { ok: false; message: string };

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

export type DispatchCatTarget = "study" | "cafe_0" | "cafe_1" | "cafe_auto" | "rest";

export type DispatchCatResult =
  | {
      ok: true;
      studyCatIds: string[];
      cafeState: CafeState;
      serverNowMs: number;
    }
  | { ok: false; message: string };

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

export type PromoteCatCardResult =
  | {
      ok: true;
      fish: number;
      cat: OwnedCompanionCat;
      letters: CompanionLetter[];
      nextLabel: string;
    }
  | { ok: false; message: string };

export type RenameCatResult =
  | { ok: true; catId: string; name: string }
  | { ok: false; message: string };

export type ClaimCafeJarResult =
  | {
      ok: true;
      fish: number;
      claimedFish: number;
      cafeState: CafeState;
      serverNowMs: number;
    }
  | { ok: false; message: string };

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

export type AdvanceRegularResult =
  | { ok: true; cafeState: CafeState; serverNowMs: number }
  | { ok: false; message: string };

export type UpgradeCafeEquipResult =
  | { ok: true; fish: number; cafeState: CafeState; newLevel: 1 | 2 | 3; serverNowMs: number }
  | { ok: false; message: string };

export type ClaimLetterGiftResult =
  | { ok: true; fish: number; giftFish: number; letters: CompanionLetter[] }
  | { ok: false; message: string };

const [TIER_N, TIER_R, TIER_SR, TIER_SSR, TIER_UR, TIER_WAX] = CAT_PROMOTION_TIERS;
const [ESP_LV1, ESP_LV2, ESP_LV3] = CAFE_ESPRESSO_BASE_RATES;
const [DOME_LV1, DOME_LV2, DOME_LV3] = CAFE_DOME_ORDER_MULTS;
const [VIN_LV1, VIN_LV2, VIN_LV3] = CAFE_VINYL_CAP_HOURS;

/**
 * Parameterized SQL expression computing a bar cat (`mc`) tip multiplier
 * directly from `CAT_PROMOTION_TIERS` (single source of truth).
 */
export const CAFE_CAT_TIP_MULT_MC_SQL: Prisma.Sql = Prisma.sql`
  CASE
    WHEN mc."has_wax_seal" THEN ${TIER_WAX.tipMult}::double precision
    WHEN mc."rarity" = 'UR' THEN ${TIER_UR.tipMult}::double precision
    WHEN mc."rarity" = 'SSR' THEN ${TIER_SSR.tipMult}::double precision
    WHEN mc."rarity" = 'SR' THEN ${TIER_SR.tipMult}::double precision
    WHEN mc."rarity" = 'R' THEN ${TIER_R.tipMult}::double precision
    ELSE ${TIER_N.tipMult}::double precision
  END
`;

/** Espresso base hourly rate (`c."esp_lv"`) derived from `CAFE_ESPRESSO_BASE_RATES`. */
export const CAFE_ESP_BASE_RATE_C_SQL: Prisma.Sql = Prisma.sql`
  CASE c."esp_lv"
    WHEN 3 THEN ${ESP_LV3}::int
    WHEN 2 THEN ${ESP_LV2}::int
    ELSE ${ESP_LV1}::int
  END
`;

/** Vinyl offline jar cap hours (`c."vin_lv"`) derived from `CAFE_VINYL_CAP_HOURS`. */
export const CAFE_VINYL_CAP_H_C_SQL: Prisma.Sql = Prisma.sql`
  CASE c."vin_lv"
    WHEN 3 THEN ${VIN_LV3}::int
    WHEN 2 THEN ${VIN_LV2}::int
    ELSE ${VIN_LV1}::int
  END
`;

/** Pastry dome regular-order multiplier (`bs."dome_lv"`) derived from `CAFE_DOME_ORDER_MULTS`. */
export const CAFE_DOME_MULT_BS_SQL: Prisma.Sql = Prisma.sql`
  CASE bs."dome_lv"
    WHEN 3 THEN ${DOME_LV3}::double precision
    WHEN 2 THEN ${DOME_LV2}::double precision
    ELSE ${DOME_LV1}::double precision
  END
`;

/**
 * Owner-scoped 7-day idempotency key cleanup CTE body (`companion_op_keys`).
 */
export function opKeyCleanupSql(ownerId: string): Prisma.Sql {
  return Prisma.sql`
    DELETE FROM "companion_op_keys"
    WHERE ("owner_id", "request_id") IN (
      SELECT "owner_id", "request_id"
      FROM "companion_op_keys"
      WHERE "owner_id" = ${ownerId}::uuid
        AND "created_at" < CURRENT_TIMESTAMP - interval '7 days'
      ORDER BY "created_at" ASC
      LIMIT 30
    )
  `;
}

/**
 * Owner-scoped JSONB snapshot query for all owned `companion_cats`.
 */
export function ownedCatsJsonSelectSql(ownerId: string): Prisma.Sql {
  return Prisma.sql`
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
    WHERE c."owner_id" = ${ownerId}::uuid
  `;
}

/**
 * Sum of tip multipliers for cats currently stationed at `c."bar0"` / `c."bar1"`.
 */
export function barMultSumForCurSql(ownerId: string): Prisma.Sql {
  return Prisma.sql`
    COALESCE((
      SELECT SUM(${CAFE_CAT_TIP_MULT_MC_SQL})
      FROM "companion_cats" mc
      WHERE mc."owner_id" = ${ownerId}::uuid
        AND (mc."id"::text = c."bar0" OR mc."id"::text = c."bar1")
    ), 0.0)
  `;
}

/**
 * Computes accrued + banked crystal tip jar fish given `base_rate`, `cap_h`, `mult_sum`, and `cafe_state` columns on `t`.
 */
export function totalTipJarFishExprSql(nowMs: number): Prisma.Sql {
  return Prisma.sql`
    LEAST(
      GREATEST(24, t."cap_h" * GREATEST(${ESP_LV1}::int, ROUND(t."base_rate" * t."mult_sum")::int)),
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
    )
  `;
}

/**
 * Detects PostgreSQL `23505` unique violation (e.g., two concurrent requests with
 * the exact same `(owner_id, request_id)` colliding on `companion_op_keys_pkey`).
 * Dropping `ON CONFLICT DO NOTHING` on `saved_op` ensures PostgreSQL rolls back
 * the duplicate mutation atomically before we read the winner's committed payload.
 */
export function isPgUniqueViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return true;
    if (error.code === "P2010") {
      const meta = error.meta as { code?: unknown } | undefined;
      return meta?.code === "23505";
    }
  }
  if (error && typeof error === "object" && "code" in error) {
    return (error as { code?: unknown }).code === "23505";
  }
  return false;
}

/**
 * Rare-path fallback: loads the committed idempotent payload after a concurrent
 * duplicate `requestId` hit `23505` and rolled back its redundant write.
 */
export async function fetchExistingOpPayload<T>(
  ownerId: string,
  requestId: string,
): Promise<T | null> {
  const [row] = await getPrisma().$queryRaw<{ payload: T | null }[]>`
    SELECT "result_payload" AS "payload"
    FROM "companion_op_keys"
    WHERE "owner_id" = ${ownerId}::uuid AND "request_id" = ${requestId}
    LIMIT 1
  `;
  return row?.payload ?? null;
}

export async function fetchExistingOpPayloadWithCats<T>(
  ownerId: string,
  requestId: string,
): Promise<{ payload: T | null; cats: unknown }> {
  const [row] = await getPrisma().$queryRaw<{ payload: T | null; cats: unknown }[]>`
    WITH owned_cats AS (
      ${ownedCatsJsonSelectSql(ownerId)}
    )
    SELECT
      (
        SELECT "result_payload"
        FROM "companion_op_keys"
        WHERE "owner_id" = ${ownerId}::uuid AND "request_id" = ${requestId}
        LIMIT 1
      ) AS "payload",
      (SELECT "cats" FROM owned_cats) AS "cats"
  `;
  return { payload: row?.payload ?? null, cats: row?.cats ?? [] };
}
