ALTER TABLE "entries" ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT '{}'::TEXT[] CHECK (cardinality("tags") <= 8);
ALTER TABLE "entry_drafts" ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT '{}'::TEXT[] CHECK (cardinality("tags") <= 8);

CREATE TABLE "entry_photos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "item_id" UUID NOT NULL,
    "mime_type" VARCHAR(64) NOT NULL,
    "data" BYTEA NOT NULL CHECK (octet_length("data") <= 655360),
    "width" INTEGER NOT NULL CHECK ("width" > 0 AND "width" <= 8192),
    "height" INTEGER NOT NULL CHECK ("height" > 0 AND "height" <= 8192),
    "caption" VARCHAR(200) NOT NULL DEFAULT '' CHECK (char_length("caption") <= 200),
    "sort_order" SMALLINT NOT NULL DEFAULT 0 CHECK ("sort_order" BETWEEN 0 AND 5),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "entry_photos_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "entry_photos_owner_item_idx" ON "entry_photos" ("owner_id", "item_id", "sort_order");
CREATE INDEX "entries_tags_gin_idx" ON "entries" USING GIN ("tags");
