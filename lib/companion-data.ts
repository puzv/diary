import { todayInDiaryZone } from "@/lib/entries";
import {
  type NookInventory,
  type NookRoomState,
  normalizeInventory,
  normalizeRoomState,
} from "@/lib/nook-catalog";
import { getPrisma } from "@/lib/prisma";

export type CompanionSummary = {
  stamps: number;
  fish: number;
  unopenedPacks: number;
  activeThemeId: string;
  lastAppCheckinDate: string | null;
  newlyCheckedIn: boolean;
  today: string;
  inventory: NookInventory;
  roomState: NookRoomState;
};

type BootstrapRow = {
  stamps: number;
  fish: number;
  unopened_packs: number;
  active_theme_id: string;
  last_app_checkin_date: string | null;
  newly_checked_in: boolean;
  inventory: unknown;
  room_state: unknown;
};

/**
 * Loads `/hachimi` currency state and atomically applies today's login supply
 * (`+1 stamp`, `+10 fish`) plus updates `last_nook_visit_date` in one CTE round-trip.
 */
export async function getHachimiBootstrap(ownerId: string): Promise<CompanionSummary> {
  const today = todayInDiaryZone();
  const [row] = await getPrisma().$queryRaw<BootstrapRow[]>`
    WITH prev AS (
      SELECT "last_app_checkin_date"
      FROM "companion_profiles"
      WHERE "owner_id" = ${ownerId}::uuid
    ), upserted AS (
      INSERT INTO "companion_profiles" (
        "owner_id",
        "stamps",
        "fish",
        "unopened_packs",
        "last_app_checkin_date",
        "last_nook_visit_date"
      )
      VALUES (
        ${ownerId}::uuid,
        1,
        10,
        1,
        ${today}::date,
        ${today}::date
      )
      ON CONFLICT ("owner_id") DO UPDATE
      SET
        "stamps" = "companion_profiles"."stamps" + CASE
          WHEN "companion_profiles"."last_app_checkin_date" IS DISTINCT FROM ${today}::date THEN 1
          ELSE 0
        END,
        "fish" = "companion_profiles"."fish" + CASE
          WHEN "companion_profiles"."last_app_checkin_date" IS DISTINCT FROM ${today}::date THEN 10
          ELSE 0
        END,
        "last_app_checkin_date" = ${today}::date,
        "last_nook_visit_date" = ${today}::date,
        "updated_at" = CASE
          WHEN "companion_profiles"."last_app_checkin_date" IS DISTINCT FROM ${today}::date
            OR "companion_profiles"."last_nook_visit_date" IS DISTINCT FROM ${today}::date
          THEN CURRENT_TIMESTAMP
          ELSE "companion_profiles"."updated_at"
        END
      RETURNING
        "stamps",
        "fish",
        "unopened_packs",
        "active_theme_id",
        to_char("last_app_checkin_date", 'YYYY-MM-DD') AS "last_app_checkin_date",
        "inventory",
        "room_state"
    )
    SELECT
      u."stamps",
      u."fish",
      u."unopened_packs",
      u."active_theme_id",
      u."last_app_checkin_date",
      ((SELECT "last_app_checkin_date" FROM prev) IS DISTINCT FROM ${today}::date) AS "newly_checked_in",
      u."inventory",
      u."room_state"
    FROM upserted u
  `;

  if (!row) {
    const inventory = normalizeInventory(null);
    return {
      stamps: 1,
      fish: 10,
      unopenedPacks: 1,
      activeThemeId: "cozy_study_journal",
      lastAppCheckinDate: today,
      newlyCheckedIn: true,
      today,
      inventory,
      roomState: normalizeRoomState(null, inventory),
    };
  }

  const inventory = normalizeInventory(row.inventory);
  return {
    stamps: Number(row.stamps),
    fish: Number(row.fish),
    unopenedPacks: Number(row.unopened_packs),
    activeThemeId: row.active_theme_id,
    lastAppCheckinDate: row.last_app_checkin_date,
    newlyCheckedIn: Boolean(row.newly_checked_in),
    today,
    inventory,
    roomState: normalizeRoomState(row.room_state, inventory),
  };
}
