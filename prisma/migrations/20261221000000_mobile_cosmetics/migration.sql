ALTER TABLE "companion_profiles"
  ADD COLUMN IF NOT EXISTS "mobile_cosmetics" JSONB NOT NULL DEFAULT '{}'::jsonb;
