-- Additive foundation tables for 今日哈基米 companion space (Step 1).
CREATE TABLE "companion_profiles" (
    "owner_id" UUID NOT NULL,
    "schema_version" SMALLINT NOT NULL DEFAULT 1,
    "stamps" INTEGER NOT NULL DEFAULT 0,
    "fish" INTEGER NOT NULL DEFAULT 0,
    "unopened_packs" INTEGER NOT NULL DEFAULT 1,
    "active_theme_id" VARCHAR(48) NOT NULL DEFAULT 'cozy_study_journal',
    "last_app_checkin_date" DATE,
    "last_nook_visit_date" DATE,
    "last_reunion_date" DATE,
    "roaming_cat_id" UUID,
    "room_state" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "inventory" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "companion_profiles_pkey" PRIMARY KEY ("owner_id"),
    CONSTRAINT "companion_profiles_stamps_check" CHECK ("stamps" >= 0),
    CONSTRAINT "companion_profiles_fish_check" CHECK ("fish" >= 0),
    CONSTRAINT "companion_profiles_packs_check" CHECK ("unopened_packs" >= 0),
    CONSTRAINT "companion_profiles_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "companion_op_keys" (
    "owner_id" UUID NOT NULL,
    "request_id" VARCHAR(64) NOT NULL,
    "op_type" VARCHAR(32) NOT NULL,
    "result_payload" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "companion_op_keys_pkey" PRIMARY KEY ("owner_id", "request_id"),
    CONSTRAINT "companion_op_keys_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "companion_op_keys_created_at_idx" ON "companion_op_keys"("created_at");
