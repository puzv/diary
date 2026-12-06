-- Additive cat collection table for 今日哈基米 Stage 2 booster pack gacha.
CREATE TABLE "companion_cats" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL,
    "template_code" VARCHAR(48) NOT NULL,
    "name" VARCHAR(32) NOT NULL,
    "art_style" VARCHAR(24) NOT NULL,
    "rarity" VARCHAR(12) NOT NULL,
    "craft" VARCHAR(24) NOT NULL,
    "nature_label" VARCHAR(48) NOT NULL,
    "favorite_food" VARCHAR(48) NOT NULL,
    "solar_term" VARCHAR(16) NOT NULL,
    "copies" INTEGER NOT NULL DEFAULT 1,
    "affection" INTEGER NOT NULL DEFAULT 0,
    "custom_payload" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "companion_cats_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "companion_cats_owner_template_key" UNIQUE ("owner_id", "template_code"),
    CONSTRAINT "companion_cats_copies_check" CHECK ("copies" >= 1),
    CONSTRAINT "companion_cats_affection_check" CHECK ("affection" >= 0),
    CONSTRAINT "companion_cats_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "companion_cats_owner_created_idx" ON "companion_cats"("owner_id", "created_at");
