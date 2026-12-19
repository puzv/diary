import { todayInDiaryZone } from "@/lib/entries";
import type { EntryPublishInput } from "@/lib/mobile-entry-validation";
import { ACTIVE_CAT_TEMPLATE_CODES, DAILY_DIARY_STUDY_BOND } from "@/lib/nook-catalog";
import { isNotebookId } from "@/lib/notebook-data";
import { getPrisma } from "@/lib/prisma";

export const STALE_ENTRY_MESSAGE = "日记或草稿已在其他页面更改。请保留当前文字，再重新打开。";

function toDatabaseDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

type PublishCteRow = {
  saved: boolean;
  diaryBondAwarded: boolean;
  draftConflict: boolean;
};

export type PublishEntryOptions = {
  editing: boolean;
  id: string;
  draftId: string;
  draftRevision: number;
  version: number;
  discardDraft?: boolean;
};

export type PublishEntryResult =
  | { ok: true; id: string; diaryBondAwarded: boolean }
  | { ok: false; status: "stale" | "draft_conflict" | "error"; message: string };

export async function publishEntryForUser(
  userId: string,
  parsedInput: EntryPublishInput,
  options: PublishEntryOptions,
): Promise<PublishEntryResult> {
  const { editing, id, draftId, draftRevision, version, discardDraft = false } = options;

  if (
    !isNotebookId(id) ||
    (draftId && draftId !== id) ||
    !Number.isSafeInteger(draftRevision) ||
    draftRevision < 0 ||
    (editing && (!Number.isSafeInteger(version) || version < 1))
  ) {
    return { ok: false, status: "stale", message: STALE_ENTRY_MESSAGE };
  }

  const entryDate = toDatabaseDate(parsedInput.date);
  const safeVersion = editing ? version : 0;
  const hasParsedPhotos = parsedInput.photos !== null;
  const photosPayload = parsedInput.photos !== null
    ? JSON.stringify(parsedInput.photos.map((photo, index) => ({
        id: photo.id,
        caption: photo.caption,
        sortOrder: index,
      })))
    : null;
  const hasRequestedPhotos = Boolean(parsedInput.photos && parsedInput.photos.length > 0);
  const diaryBondToday = todayInDiaryZone();
  const activeTemplateCodes = [...ACTIVE_CAT_TEMPLATE_CODES];
  const lockKey = `${userId}:${id.toLowerCase()}`;

  try {
    const [row] = await getPrisma().$queryRaw<PublishCteRow[]>`
      WITH locked AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0)) AS _lock
      ),
      existing_draft AS MATERIALIZED (
        SELECT d.owner_id, d.revision, d.entry_id, d.deleted_at, d.base_version
        FROM entry_drafts d, locked
        WHERE d.id = ${id}::uuid
        LIMIT 1
      ),
      existing_entry AS MATERIALIZED (
        SELECT
          e.owner_id,
          e.deleted_at,
          e.version,
          to_char(e.entry_date, 'YYYY-MM-DD') AS entry_date_str,
          e.title,
          e.body,
          e.mood,
          COALESCE(e.tags, '{}'::text[]) AS tags
        FROM entries e, locked
        WHERE e.id = ${id}::uuid
        LIMIT 1
      ),
      guard AS MATERIALIZED (
        SELECT
          EXISTS (SELECT 1 FROM existing_draft) AS draft_exists,
          EXISTS (SELECT 1 FROM existing_entry) AS entry_exists,
          (
            NOT EXISTS (SELECT 1 FROM existing_draft)
            OR (
              ${discardDraft}::boolean
              AND ${editing}::boolean
              AND EXISTS (
                SELECT 1 FROM existing_draft d
                WHERE d.owner_id = ${userId}::uuid
                  AND d.entry_id = ${id}::uuid
              )
            )
            OR EXISTS (
              SELECT 1 FROM existing_draft d
              WHERE d.owner_id = ${userId}::uuid
                AND d.deleted_at IS NULL
                AND d.revision = ${draftRevision}::int
                AND (
                  (${editing}::boolean AND d.entry_id = ${id}::uuid AND d.base_version = ${safeVersion}::int)
                  OR (NOT ${editing}::boolean AND d.entry_id IS NULL)
                )
            )
          ) AS draft_ok,
          (
            NOT ${editing}::boolean
            AND NOT EXISTS (SELECT 1 FROM existing_draft)
            AND EXISTS (
              SELECT 1 FROM existing_entry e
              WHERE e.owner_id = ${userId}::uuid
                AND e.deleted_at IS NULL
                AND e.version = 1
                AND e.entry_date_str = ${parsedInput.date}
                AND e.title IS NOT DISTINCT FROM ${parsedInput.title}
                AND e.body = ${parsedInput.body}
                AND e.mood IS NOT DISTINCT FROM ${parsedInput.mood}::smallint
                AND e.tags = ${parsedInput.tags}::text[]
            )
          ) AS is_idempotent_retry,
          (
            ${hasParsedPhotos}::boolean
            AND (
              ${hasRequestedPhotos}::boolean
              OR EXISTS (
                SELECT 1 FROM entry_photos p
                WHERE p.owner_id = ${userId}::uuid AND p.item_id = ${id}::uuid
              )
            )
          ) AS should_sync_photos
        FROM locked
      ),
      updated_entry AS (
        UPDATE entries e
        SET
          entry_date = ${entryDate}::date,
          title = ${parsedInput.title},
          body = ${parsedInput.body},
          mood = ${parsedInput.mood}::smallint,
          tags = ${parsedInput.tags}::text[],
          version = e.version + 1,
          updated_at = GREATEST(e.updated_at, clock_timestamp())
        FROM guard g
        WHERE ${editing}::boolean
          AND g.draft_ok
          AND (g.draft_exists OR ${draftRevision}::int = 0)
          AND e.id = ${id}::uuid
          AND e.owner_id = ${userId}::uuid
          AND e.deleted_at IS NULL
          AND e.version = ${safeVersion}::int
        RETURNING e.id
      ),
      inserted_entry AS (
        INSERT INTO entries (
          id, owner_id, entry_date, title, body, mood, tags, version, created_at, updated_at, favorite
        )
        SELECT
          ${id}::uuid,
          ${userId}::uuid,
          ${entryDate}::date,
          ${parsedInput.title},
          ${parsedInput.body},
          ${parsedInput.mood}::smallint,
          ${parsedInput.tags}::text[],
          1,
          clock_timestamp(),
          clock_timestamp(),
          false
        FROM guard g
        WHERE NOT ${editing}::boolean
          AND NOT g.entry_exists
          AND g.draft_ok
          AND (g.draft_exists OR ${draftRevision}::int = 0)
        RETURNING id
      ),
      did_mutate AS (
        SELECT
          (EXISTS (SELECT 1 FROM updated_entry) OR EXISTS (SELECT 1 FROM inserted_entry)) AS mutated,
          EXISTS (SELECT 1 FROM inserted_entry) AS created
      ),
      kept AS (
        SELECT
          (elem->>'id')::uuid AS id,
          (elem->>'caption')::varchar(200) AS caption,
          (elem->>'sortOrder')::smallint AS sort_order
        FROM jsonb_array_elements(COALESCE(${photosPayload}::jsonb, '[]'::jsonb)) AS elem
      ),
      pruned_photos AS (
        DELETE FROM entry_photos p
        USING guard g, did_mutate dm
        WHERE dm.mutated
          AND g.should_sync_photos
          AND p.owner_id = ${userId}::uuid
          AND p.item_id = ${id}::uuid
          AND NOT EXISTS (SELECT 1 FROM kept k WHERE k.id = p.id)
      ),
      updated_photos AS (
        UPDATE entry_photos p
        SET caption = k.caption, sort_order = k.sort_order
        FROM kept k, guard g, did_mutate dm
        WHERE dm.mutated
          AND g.should_sync_photos
          AND p.id = k.id
          AND p.owner_id = ${userId}::uuid
          AND p.item_id = ${id}::uuid
      ),
      diary_bond_gate AS (
        UPDATE companion_profiles
        SET
          last_diary_bond_date = ${diaryBondToday}::date,
          updated_at = CURRENT_TIMESTAMP
        FROM did_mutate dm
        WHERE dm.created
          AND owner_id = ${userId}::uuid
          AND last_diary_bond_date IS DISTINCT FROM ${diaryBondToday}::date
        RETURNING study_cat_ids, roaming_cat_id, mobile_featured_cat_id, cafe_state
      ),
      diary_cat_bond AS (
        UPDATE companion_cats c
        SET
          affection = c.affection + ${DAILY_DIARY_STUDY_BOND},
          updated_at = CURRENT_TIMESTAMP
        FROM diary_bond_gate g
        WHERE c.owner_id = ${userId}::uuid
          AND c.template_code = ANY(${activeTemplateCodes}::text[])
          AND NOT (COALESCE(g.cafe_state->'barSlots', '[]'::jsonb) @> jsonb_build_array(c.id::text))
          AND (
            (
              jsonb_typeof(g.study_cat_ids) = 'array'
              AND jsonb_array_length(g.study_cat_ids) > 0
              AND c.id::text IN (SELECT jsonb_array_elements_text(g.study_cat_ids))
            )
            OR (
              (jsonb_typeof(g.study_cat_ids) IS DISTINCT FROM 'array' OR jsonb_array_length(g.study_cat_ids) = 0)
              AND g.roaming_cat_id IS NOT NULL
              AND c.id = g.roaming_cat_id
            )
            OR (
              g.mobile_featured_cat_id IS NOT NULL
              AND c.id = g.mobile_featured_cat_id
            )
          )
        RETURNING c.id
      ),
      deleted_draft AS (
        DELETE FROM entry_drafts d
        USING guard g, did_mutate dm
        WHERE dm.mutated
          AND g.draft_exists
          AND d.id = ${id}::uuid
          AND d.owner_id = ${userId}::uuid
      )
      SELECT
        ((SELECT mutated FROM did_mutate) OR (SELECT is_idempotent_retry FROM guard)) AS saved,
        EXISTS (SELECT 1 FROM diary_cat_bond) AS "diaryBondAwarded",
        (
          ${editing}::boolean
          AND EXISTS (
            SELECT 1 FROM existing_entry e
            WHERE e.owner_id = ${userId}::uuid
              AND e.deleted_at IS NULL
              AND e.version = ${safeVersion}::int
          )
          AND EXISTS (
            SELECT 1 FROM existing_draft d
            WHERE d.owner_id = ${userId}::uuid
              AND d.entry_id = ${id}::uuid
          )
          AND NOT (SELECT draft_ok FROM guard)
        ) AS "draftConflict"
    `;
    if (!row?.saved) {
      if (row?.draftConflict) {
        return {
          ok: false,
          status: "draft_conflict",
          message: "网页端有这篇日记尚未保存的草稿，继续保存将放弃网页草稿。",
        };
      }
      return { ok: false, status: "stale", message: STALE_ENTRY_MESSAGE };
    }
    return { ok: true, id, diaryBondAwarded: Boolean(row.diaryBondAwarded) };
  } catch {
    return { ok: false, status: "error", message: "这一篇没有保存成功，请稍后再试。" };
  }
}
