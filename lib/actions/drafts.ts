"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { isMood, isValidEntryDate } from "@/lib/entries";
import { isNotebookId } from "@/lib/notebook-data";
import type { DraftResult, SaveDraftInput } from "@/lib/notebook-types";
import { parseTagsInput } from "@/lib/tags";

const stale: DraftResult = { ok: false, conflict: true, message: "草稿已在其他页面更改，请保留当前文字并重新打开。" };

type DraftPrecheckRow = {
  entry: {
    ownerId: string;
    version: number;
    deletedAt: string | null;
  } | null;
  draft: {
    ownerId: string;
    entryId: string | null;
    entryDate: string | null;
    title: string;
    body: string;
    mood: number | null;
    tags: string[];
    revision: number;
    baseVersion: number | null;
    deletedAt: string | null;
  } | null;
};

function sameStringArray(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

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
  const data = {
    entryDate: fields.date ? new Date(fields.date + "T00:00:00Z") : null,
    title: fields.title, body: fields.body, mood: fields.mood ? Number(fields.mood) : null, tags,
  };
  try {
    const result = await prisma.$transaction<DraftResult>(async tx => {
      const [precheck] = await tx.$queryRaw<DraftPrecheckRow[]>`
        SELECT
          (
            SELECT json_build_object(
              'ownerId', owner_id,
              'version', version,
              'deletedAt', deleted_at
            )
            FROM entries
            WHERE id = ${id}::uuid
          ) AS entry,
          (
            SELECT json_build_object(
              'ownerId', owner_id,
              'entryId', entry_id,
              'entryDate', CASE WHEN entry_date IS NOT NULL THEN to_char(entry_date, 'YYYY-MM-DD') END,
              'title', title,
              'body', body,
              'mood', mood,
              'tags', COALESCE(tags, '{}'::text[]),
              'revision', revision,
              'baseVersion', base_version,
              'deletedAt', deleted_at
            )
            FROM entry_drafts
            WHERE id = ${id}::uuid
          ) AS draft
        FROM pg_advisory_xact_lock(hashtextextended(${id.toLowerCase()}, 0))`;

      const entry = precheck?.entry ?? null;
      if (entryId ? (!entry || entry.ownerId !== user.id || entry.deletedAt || entry.version !== baseVersion) : !!entry) return stale;
      const current = precheck?.draft ?? null;
      if (current) {
        if (current.ownerId !== user.id || current.deletedAt || current.entryId !== entryId || current.baseVersion !== baseVersion) return stale;
        if (current.title === data.title && current.body === data.body && current.mood === data.mood &&
            sameStringArray(current.tags ?? [], data.tags) &&
            (current.entryDate ?? "") === fields.date) return { ok: true, revision: current.revision };
        if (current.revision !== revision) return stale;
        const [updated] = await tx.$queryRaw<{revision: number}[]>`
          UPDATE entry_drafts SET title = ${data.title}, body = ${data.body}, mood = ${data.mood}::smallint,
            tags = ${data.tags}::text[], entry_date = ${data.entryDate}::date, revision = nextval('entry_draft_revision_seq'), updated_at = now()
          WHERE id = ${id}::uuid AND owner_id = ${user.id}::uuid AND revision = ${revision} AND deleted_at IS NULL RETURNING revision`;
        return updated ? { ok: true, revision: updated.revision } : stale;
      }
      if (revision !== 0) return stale;
      const draft = await tx.entryDraft.create({ data: { ...data, id, entryId, baseVersion, ownerId: user.id }, select: { revision: true } });
      return { ok: true, revision: draft.revision };
    });
    if (result.ok) {
      revalidatePath("/timeline");
      revalidatePath("/entries/new");
      if (entryId) {
        revalidatePath(`/entries/${entryId}`);
        revalidatePath(`/entries/${entryId}/edit`);
      }
    }
    return result;
  } catch {
    return { ok: false, message: "草稿暂时没有保存成功，请稍后重试。" };
  }
}
