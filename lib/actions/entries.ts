"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth";
import {
  isMood,
  isValidEntryDate,
  todayInDiaryZone,
  type Mood,
} from "@/lib/entries";
import type { EntryState } from "@/lib/entry-state";
import { DAILY_DIARY_STUDY_BOND } from "@/lib/nook-catalog";

import { isNotebookId } from "@/lib/notebook-data";
import { parseTagsInput } from "@/lib/tags";

type PhotoRef = { id: string; caption: string };

function parsePhotosJson(raw: FormDataEntryValue | null): PhotoRef[] | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const refs: PhotoRef[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const id = String((item as Record<string, unknown>).id ?? "");
      if (!isNotebookId(id) || seen.has(id)) continue;
      seen.add(id);
      const caption = String((item as Record<string, unknown>).caption ?? "")
        .replace(/\u0000/g, "")
        .trim()
        .slice(0, 200);
      refs.push({ id, caption });
      if (refs.length >= 3) break;
    }
    return refs;
  } catch {
    return null;
  }
}

type ParsedEntry =
  | {
      ok: true;
      date: string;
      title: string | null;
      body: string;
      mood: Mood | null;
      tags: string[];
      photos: PhotoRef[] | null;
    }
  | {
      ok: false;
      state: EntryState;
    };

function toDatabaseDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function parseEntryForm(formData: FormData): ParsedEntry {
  const rawDate = String(formData.get("date") ?? "").trim();
  const rawTitle = String(formData.get("title") ?? "");
  // HTML form submissions can encode textarea newlines as CRLF. Drafts and the
  // editor count LF, including for the 50,000-character body limit.
  const body = String(formData.get("body") ?? "").replace(/\r\n/g, "\n");
  const rawMood = String(formData.get("mood") ?? "").trim();
  const tags = parseTagsInput(String(formData.get("tags") ?? ""));
  const photos = parsePhotosJson(formData.get("photos_json"));
  const fieldErrors: NonNullable<EntryState["fieldErrors"]> = {};

  if (!rawDate) {
    fieldErrors.date = "请选择这一篇的日期。";
  } else if (!isValidEntryDate(rawDate)) {
    fieldErrors.date = "日期格式不正确。";
  }

  const title = rawTitle.trim() || null;
  if (title && title.length > 200) {
    fieldErrors.title = "标题最多 200 个字。";
  }

  if (!body.trim()) {
    fieldErrors.body = "正文不能为空，写一句也可以。";
  } else if (body.length > 50_000) {
    fieldErrors.body = "正文最多 50,000 个字。";
  }

  let mood: Mood | null = null;
  if (rawMood) {
    const parsedMood = Number(rawMood);
    if (!isMood(parsedMood)) {
      fieldErrors.mood = "请选择有效的情绪标记。";
    } else {
      mood = parsedMood;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      state: {
        status: "error",
        message: "还有几处需要调整。",
        fieldErrors,
      },
    };
  }

  return {
    ok: true,
    date: rawDate,
    title,
    body,
    mood,
    tags,
    photos,
  };
}

const stale: EntryState = { status: "error", message: "日记或草稿已在其他页面更改。请保留当前文字，再重新打开。" };

type PrecheckRow = {
  draft: {
    ownerId: string;
    revision: number;
    entryId: string | null;
    deletedAt: string | null;
    baseVersion: number | null;
  } | null;
  existing: {
    ownerId: string;
    deletedAt: string | null;
    version: number;
    entryDate: string;
    title: string | null;
    body: string;
    mood: number | null;
    tags: string[];
  } | null;
  hasPhotos: boolean;
};

function sameStringArray(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

async function publish(formData: FormData, editing: boolean): Promise<EntryState> {
  const parsed = parseEntryForm(formData);
  if (!parsed.ok) return parsed.state;
  const draftId = String(formData.get("draft_id") ?? "");
  const revision = Number(formData.get("draft_revision") ?? 0);
  const version = Number(formData.get("version"));
  const id = editing ? String(formData.get("entry_id") ?? "") : draftId || randomUUID();
  if (!isNotebookId(id) || (draftId && draftId !== id) || !Number.isSafeInteger(revision) || revision < 0 ||
      (editing && (!Number.isSafeInteger(version) || version < 1))) return stale;

  const { prisma, user } = await requireUser();
  if (formData.has("editor_owner_id") && formData.get("editor_owner_id") !== user.id) {
    return { status: "error", message: "登录账号已切换，请重新打开日记。" };
  }
  const data = { entryDate: toDatabaseDate(parsed.date), title: parsed.title, body: parsed.body, mood: parsed.mood, tags: parsed.tags };
  try {
    const saved = await prisma.$transaction(async tx => {
      const [precheck] = await tx.$queryRaw<PrecheckRow[]>`
        SELECT
          (
            SELECT json_build_object(
              'ownerId', owner_id,
              'revision', revision,
              'entryId', entry_id,
              'deletedAt', deleted_at,
              'baseVersion', base_version
            )
            FROM entry_drafts
            WHERE id = ${id}::uuid
          ) AS draft,
          (
            SELECT json_build_object(
              'ownerId', owner_id,
              'deletedAt', deleted_at,
              'version', version,
              'entryDate', to_char(entry_date, 'YYYY-MM-DD'),
              'title', title,
              'body', body,
              'mood', mood,
              'tags', COALESCE(tags, '{}'::text[])
            )
            FROM entries
            WHERE id = ${id}::uuid
          ) AS existing,
          EXISTS (
            SELECT 1 FROM entry_photos WHERE owner_id = ${user.id}::uuid AND item_id = ${id}::uuid
          ) AS "hasPhotos"
        FROM pg_advisory_xact_lock(hashtextextended(${id.toLowerCase()}, 0))`;

      const draft = precheck?.draft ?? null;
      const existing = precheck?.existing ?? null;
      const hasPhotos = Boolean(precheck?.hasPhotos);

      if (draft && (draft.ownerId !== user.id || draft.deletedAt || draft.revision !== revision ||
          (editing ? draft.entryId !== id || draft.baseVersion !== version : draft.entryId !== null))) return false;

      if (editing) {
        if (!draft && revision > 0) return false;
        const result = await tx.entry.updateMany({
          where: { id, ownerId: user.id, deletedAt: null, version },
          data: { ...data, version: { increment: 1 } },
        });
        if (result.count !== 1) return false;
      } else {
        if (existing) {
          // A retried request for a newly published draft can return its existing reading page.
          return !draft && existing.ownerId === user.id && !existing.deletedAt && existing.version === 1 &&
            existing.entryDate === parsed.date && existing.title === data.title &&
            existing.body === data.body && existing.mood === data.mood &&
            sameStringArray(existing.tags ?? [], data.tags);
        }
        if (!draft && revision > 0) return false;
        await tx.entry.create({ data: { ...data, id, ownerId: user.id } });
      }
      const photosPayload = parsed.photos !== null && (hasPhotos || parsed.photos.length > 0)
        ? JSON.stringify(parsed.photos.map((photo, index) => ({
            id: photo.id,
            caption: photo.caption,
            sortOrder: index,
          })))
        : null;

      const diaryBondToday = todayInDiaryZone();
      await tx.$executeRaw`
        WITH sync_entry_ts AS (
          UPDATE entries
          SET updated_at = GREATEST(updated_at, clock_timestamp())
          WHERE id = ${id}::uuid AND owner_id = ${user.id}::uuid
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
          WHERE ${photosPayload !== null}::boolean
            AND p.owner_id = ${user.id}::uuid
            AND p.item_id = ${id}::uuid
            AND NOT EXISTS (SELECT 1 FROM kept k WHERE k.id = p.id)
        ),
        updated_photos AS (
          UPDATE entry_photos p
          SET caption = k.caption, sort_order = k.sort_order
          FROM kept k
          WHERE ${photosPayload !== null}::boolean
            AND p.id = k.id
            AND p.owner_id = ${user.id}::uuid
            AND p.item_id = ${id}::uuid
        ),
        diary_bond_gate AS (
          UPDATE companion_profiles
          SET
            last_diary_bond_date = ${diaryBondToday}::date,
            updated_at = CURRENT_TIMESTAMP
          WHERE ${!editing}::boolean
            AND owner_id = ${user.id}::uuid
            AND last_diary_bond_date IS DISTINCT FROM ${diaryBondToday}::date
          RETURNING study_cat_ids, roaming_cat_id
        ),
        diary_cat_bond AS (
          UPDATE companion_cats c
          SET
            affection = c.affection + ${DAILY_DIARY_STUDY_BOND},
            updated_at = CURRENT_TIMESTAMP
          FROM diary_bond_gate g
          WHERE c.owner_id = ${user.id}::uuid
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
            )
        )
        DELETE FROM entry_drafts
        WHERE ${Boolean(draft)}::boolean
          AND id = ${id}::uuid
          AND owner_id = ${user.id}::uuid
      `;
      return true;
    });
    if (!saved) return stale;
  } catch {
    return { status: "error", message: "这一篇没有保存成功，请稍后再试。" };
  }
  revalidatePath("/timeline");
  revalidatePath("/entries/new");
  revalidatePath("/revisit");
  revalidatePath("/account");
  revalidatePath("/hachimi");
  revalidatePath(`/entries/${id}`);
  revalidatePath(`/entries/${id}/edit`);
  redirect(`/entries/${id}`);
}

export async function createEntryAction(_state: EntryState, data: FormData) {
  return publish(data, false);
}

export async function updateEntryAction(_state: EntryState, data: FormData) {
  return publish(data, true);
}
