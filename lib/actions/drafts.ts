"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { isMood, isValidEntryDate } from "@/lib/entries";
import { isNotebookId } from "@/lib/notebook-data";
import type { DraftResult, SaveDraftInput } from "@/lib/notebook-types";
import { parseTagsInput } from "@/lib/tags";

const stale: DraftResult = { ok: false, conflict: true, message: "草稿已在其他页面更改，请保留当前文字并重新打开。" };

type SaveDraftCteRow = {
  revision: number | null;
};

export async function saveDraftAction(input: SaveDraftInput): Promise<DraftResult> {
  const { prisma, user } = await requireUser();
  if (!input || input.expectedOwnerId !== user.id) return { ok: false, conflict: true, message: "登录账号已切换，请重新打开日记。" };
  const { id, entryId, revision, baseVersion, fields } = input;
  if (!isNotebookId(id) || (entryId !== null && entryId !== id) || !Number.isSafeInteger(revision) || revision < 0 ||
      (entryId === null ? baseVersion !== null : !Number.isSafeInteger(baseVersion) || Number(baseVersion) < 1)) return stale;
  if (!fields || typeof fields.title !== "string" || fields.title.length > 200 ||
      typeof fields.body !== "string" || fields.body.length > 50000 || typeof fields.date !== "string" ||
      (fields.date !== "" && !isValidEntryDate(fields.date)) || typeof fields.mood !== "string" ||
      (fields.mood !== "" && !isMood(Number(fields.mood))) ||
      (fields.tags !== undefined && (typeof fields.tags !== "string" || fields.tags.length > 400))) {
    return { ok: false, message: "草稿的日期、字数、情绪或标签无效，请检查后重试。" };
  }
  const tags = parseTagsInput(fields.tags ?? "");
  const entryDate = fields.date ? new Date(fields.date + "T00:00:00Z") : null;
  const mood = fields.mood ? Number(fields.mood) : null;
  const lockKey = `${user.id}:${id.toLowerCase()}`;

  try {
    const [row] = await prisma.$queryRaw<SaveDraftCteRow[]>`
      WITH locked AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0)) AS _lock
      ),
      existing_entry AS MATERIALIZED (
        SELECT e.owner_id, e.version, e.deleted_at
        FROM entries e, locked
        WHERE e.id = ${id}::uuid
        LIMIT 1
      ),
      existing_draft AS MATERIALIZED (
        SELECT
          d.owner_id,
          d.entry_id,
          CASE WHEN d.entry_date IS NOT NULL THEN to_char(d.entry_date, 'YYYY-MM-DD') ELSE '' END AS entry_date_str,
          d.title,
          d.body,
          d.mood,
          COALESCE(d.tags, '{}'::text[]) AS tags,
          d.revision,
          d.base_version,
          d.deleted_at
        FROM entry_drafts d, locked
        WHERE d.id = ${id}::uuid
        LIMIT 1
      ),
      guard AS MATERIALIZED (
        SELECT
          CASE
            WHEN ${entryId}::uuid IS NOT NULL THEN
              EXISTS (
                SELECT 1 FROM existing_entry e
                WHERE e.owner_id = ${user.id}::uuid
                  AND e.deleted_at IS NULL
                  AND e.version = ${baseVersion}::int
              )
            ELSE NOT EXISTS (SELECT 1 FROM existing_entry)
          END AS entry_ok,
          EXISTS (SELECT 1 FROM existing_draft) AS draft_exists,
          EXISTS (
            SELECT 1 FROM existing_draft d
            WHERE d.owner_id = ${user.id}::uuid
              AND d.deleted_at IS NULL
              AND d.entry_id IS NOT DISTINCT FROM ${entryId}::uuid
              AND d.base_version IS NOT DISTINCT FROM ${baseVersion}::int
          ) AS draft_valid,
          EXISTS (
            SELECT 1 FROM existing_draft d
            WHERE d.owner_id = ${user.id}::uuid
              AND d.deleted_at IS NULL
              AND d.entry_id IS NOT DISTINCT FROM ${entryId}::uuid
              AND d.base_version IS NOT DISTINCT FROM ${baseVersion}::int
              AND d.title = ${fields.title}
              AND d.body = ${fields.body}
              AND d.mood IS NOT DISTINCT FROM ${mood}::smallint
              AND d.tags = ${tags}::text[]
              AND d.entry_date_str = ${fields.date}
          ) AS is_noop,
          (SELECT d.revision FROM existing_draft d LIMIT 1) AS current_revision
        FROM locked
      ),
      updated_draft AS (
        UPDATE entry_drafts d
        SET
          title = ${fields.title},
          body = ${fields.body},
          mood = ${mood}::smallint,
          tags = ${tags}::text[],
          entry_date = ${entryDate}::date,
          revision = nextval('entry_draft_revision_seq'),
          updated_at = now()
        FROM guard g
        WHERE g.entry_ok
          AND g.draft_exists
          AND g.draft_valid
          AND NOT g.is_noop
          AND d.id = ${id}::uuid
          AND d.owner_id = ${user.id}::uuid
          AND d.revision = ${revision}::int
          AND d.deleted_at IS NULL
        RETURNING d.revision
      ),
      inserted_draft AS (
        INSERT INTO entry_drafts (
          id, owner_id, entry_id, entry_date, title, body, mood, tags, revision, base_version, updated_at
        )
        SELECT
          ${id}::uuid,
          ${user.id}::uuid,
          ${entryId}::uuid,
          ${entryDate}::date,
          ${fields.title},
          ${fields.body},
          ${mood}::smallint,
          ${tags}::text[],
          nextval('entry_draft_revision_seq'),
          ${baseVersion}::int,
          now()
        FROM guard g
        WHERE g.entry_ok
          AND NOT g.draft_exists
          AND ${revision}::int = 0
        RETURNING revision
      )
      SELECT COALESCE(
        (SELECT CASE WHEN g.entry_ok AND g.is_noop THEN g.current_revision END FROM guard g),
        (SELECT revision FROM updated_draft),
        (SELECT revision FROM inserted_draft)
      ) AS revision
    `;

    const nextRevision = row?.revision ?? null;
    if (nextRevision === null) return stale;

    revalidatePath("/timeline");
    revalidatePath("/entries/new");
    if (entryId) {
      revalidatePath(`/entries/${entryId}`);
      revalidatePath(`/entries/${entryId}/edit`);
    }
    return { ok: true, revision: nextRevision };
  } catch {
    return { ok: false, message: "草稿暂时没有保存成功，请稍后重试。" };
  }
}
