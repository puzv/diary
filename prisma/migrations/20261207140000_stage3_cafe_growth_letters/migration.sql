-- Additive Stage 3 columns for 今日哈基米:
-- Multi-cat study co-living (0-3), study feeding cooldown ledger, isolated Cat Cafe state,
-- paw-print typo letters inbox, daily diary affection gate, and UR wax seal flag.

ALTER TABLE "companion_profiles"
  ADD COLUMN IF NOT EXISTS "last_diary_bond_date" DATE,
  ADD COLUMN IF NOT EXISTS "study_cat_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "study_feed_state" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "cafe_state" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "letters" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "companion_cats"
  ADD COLUMN IF NOT EXISTS "has_wax_seal" BOOLEAN NOT NULL DEFAULT false;

-- Safe idempotent backfill: populate study_cat_ids from existing roaming_cat_id for existing profiles.
UPDATE "companion_profiles"
SET "study_cat_ids" = jsonb_build_array("roaming_cat_id"::text)
WHERE "roaming_cat_id" IS NOT NULL
  AND (
    jsonb_typeof("study_cat_ids") IS DISTINCT FROM 'array'
    OR jsonb_array_length("study_cat_ids") = 0
  );
