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

type PublishCteRow = {
  saved: boolean;
};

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

  const entryDate = toDatabaseDate(parsed.date);
  const safeVersion = editing ? version : 0;
  const hasParsedPhotos = parsed.photos !== null;
  const photosPayload = parsed.photos !== null
    ? JSON.stringify(parsed.photos.map((photo, index) => ({
        id: photo.id,
        caption: photo.caption,
        sortOrder: index,
      })))
    : null;
  const hasRequestedPhotos = Boolean(parsed.photos && parsed.photos.length > 0);
  const diaryBondToday = todayInDiaryZone();
  const lockKey = id.toLowerCase();

  try {
    const [row] = await prisma.$queryRaw<PublishCteRow[]>`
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
            OR EXISTS (
              SELECT 1 FROM existing_draft d
              WHERE d.owner_id = ${user.id}::uuid
                AND d.deleted_at IS NULL
                AND d.revision = ${revision}::int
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
              WHERE e.owner_id = ${user.id}::uuid
                AND e.deleted_at IS NULL
                AND e.version = 1
                AND e.entry_date_str = ${parsed.date}
                AND e.title IS NOT DISTINCT FROM ${parsed.title}
                AND e.body = ${parsed.body}
                AND e.mood IS NOT DISTINCT FROM ${parsed.mood}::smallint
                AND e.tags = ${parsed.tags}::text[]
            )
          ) AS is_idempotent_retry,
          (
            ${hasParsedPhotos}::boolean
            AND (
              ${hasRequestedPhotos}::boolean
              OR EXISTS (
                SELECT 1 FROM entry_photos p
                WHERE p.owner_id = ${user.id}::uuid AND p.item_id = ${id}::uuid
              )
            )
          ) AS should_sync_photos
        FROM locked
      ),
      updated_entry AS (
        UPDATE entries e
        SET
          entry_date = ${entryDate}::date,
          title = ${parsed.title},
          body = ${parsed.body},
          mood = ${parsed.mood}::smallint,
          tags = ${parsed.tags}::text[],
          version = e.version + 1,
          updated_at = GREATEST(e.updated_at, clock_timestamp())
        FROM guard g
        WHERE ${editing}::boolean
          AND g.draft_ok
          AND (g.draft_exists OR ${revision}::int = 0)
          AND e.id = ${id}::uuid
          AND e.owner_id = ${user.id}::uuid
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
          ${user.id}::uuid,
          ${entryDate}::date,
          ${parsed.title},
          ${parsed.body},
          ${parsed.mood}::smallint,
          ${parsed.tags}::text[],
          1,
          clock_timestamp(),
          clock_timestamp(),
          false
        FROM guard g
        WHERE NOT ${editing}::boolean
          AND NOT g.entry_exists
          AND g.draft_ok
          AND (g.draft_exists OR ${revision}::int = 0)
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
          AND p.owner_id = ${user.id}::uuid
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
          AND p.owner_id = ${user.id}::uuid
          AND p.item_id = ${id}::uuid
      ),
      diary_bond_gate AS (
        UPDATE companion_profiles
        SET
          last_diary_bond_date = ${diaryBondToday}::date,
          updated_at = CURRENT_TIMESTAMP
        FROM did_mutate dm
        WHERE dm.created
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
      ),
      deleted_draft AS (
        DELETE FROM entry_drafts d
        USING guard g, did_mutate dm
        WHERE dm.mutated
          AND g.draft_exists
          AND d.id = ${id}::uuid
          AND d.owner_id = ${user.id}::uuid
      )
      SELECT ((SELECT mutated FROM did_mutate) OR (SELECT is_idempotent_retry FROM guard)) AS saved
    `;
    if (!row?.saved) return stale;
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
