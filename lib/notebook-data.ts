import { Prisma } from "@prisma/client";

import { isMood, isValidEntryDate } from "@/lib/entries";
import type { EntryView } from "@/lib/entry-view";
import type { DraftView, NotebookData, NotebookItem, NotebookTab, PhotoMeta } from "@/lib/notebook-types";
import { getPrisma } from "@/lib/prisma";
import { serializeTags } from "@/lib/tags";

export function isNotebookId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function getEditorDraft(ownerId: string, id: string): Promise<DraftView | null> {
  if (!isNotebookId(id)) return null;
  const row = await getPrisma().entryDraft.findFirst({
    where: { id, ownerId, deletedAt: null, OR: [{ entryId: null }, { entry: { ownerId, deletedAt: null } }] },
  });
  return row && {
    id: row.id, entryId: row.entryId, revision: row.revision, baseVersion: row.baseVersion,
    fields: {
      date: row.entryDate?.toISOString().slice(0, 10) ?? "",
      title: row.title,
      body: row.body,
      mood: String(row.mood ?? ""),
      tags: serializeTags(row.tags ?? []),
    },
  };
}

export async function getItemPhotos(ownerId: string, itemId: string): Promise<PhotoMeta[]> {
  if (!isNotebookId(itemId)) return [];
  return getPrisma().entryPhoto.findMany({
    where: { ownerId, itemId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, width: true, height: true, caption: true, sortOrder: true },
  });
}

function titleSql(titleCol: Prisma.Sql, bodyCol: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`COALESCE(NULLIF(btrim(${titleCol}), ''), NULLIF(left(split_part(
    regexp_replace(${bodyCol}, '^[[:space:]]+', ''), chr(10), 1), 200), ''), '无题')`;
}

const displayTitle = titleSql(Prisma.sql`title`, Prisma.sql`body`);
const displayExcerpt = Prisma.sql`left(btrim(regexp_replace(body, '[[:space:]]+', ' ', 'g')), 111)`;

type RawNotebookPayload = {
  rows: Array<Omit<NotebookItem, "selectedTimestamp"> & { selectedTimestamp: string | null }>;
  dates: Array<{ day: string; total: number; favorite: number }>;
  latest_draft: { id: string; entryId: string | null; title: string; excerpt: string; total: number } | null;
  trash_total: number;
  selected_photos: PhotoMeta[];
};

export async function getNotebook(ownerId: string, tab: NotebookTab, selectedId: string, day: string): Promise<NotebookData> {
  const db = getPrisma();
  const owner = Prisma.sql`${ownerId}::uuid`;
  const saved = Prisma.sql`SELECT e.id, 'entry'::text AS kind, e.id AS "entryId", e.entry_date, e.title, e.body, e.mood, e.tags,
    e.favorite, (d.id IS NOT NULL) AS "hasDraft", e.deleted_at, e.created_at AS touched,
    CASE WHEN e.version > 1 THEN e.updated_at END AS revised_at, true AS valid_target
    FROM all_entries e LEFT JOIN all_drafts d ON d.entry_id = e.id`;
  const drafts = Prisma.sql`SELECT d.id, 'draft'::text AS kind, d.entry_id AS "entryId", d.entry_date, d.title, d.body, d.mood, d.tags,
    COALESCE(e.favorite, false) AS favorite, true AS "hasDraft", d.deleted_at, d.updated_at AS touched,
    d.updated_at AS revised_at, (d.entry_id IS NULL OR (e.id IS NOT NULL AND e.deleted_at IS NULL)) AS valid_target
    FROM all_drafts d LEFT JOIN all_entries e ON e.id = d.entry_id`;

  let source: Prisma.Sql;
  if (tab === "trash") {
    source = Prisma.sql`${saved} WHERE e.deleted_at IS NOT NULL UNION ALL ${drafts} WHERE d.entry_id IS NULL AND d.deleted_at IS NOT NULL`;
  } else if (tab === "drafts") {
    source = Prisma.sql`SELECT * FROM (${drafts}) draft_items WHERE deleted_at IS NULL AND valid_target`;
  } else {
    const filter = tab === "favorites" ? Prisma.sql`AND e.favorite` :
      isValidEntryDate(day) ? Prisma.sql`AND e.entry_date = ${day}::date` : Prisma.empty;
    source = Prisma.sql`${saved} WHERE e.deleted_at IS NULL ${filter}`;
  }
  const order = tab === "trash" ? Prisma.sql`deleted_at DESC, id DESC` :
    tab === "drafts" ? Prisma.sql`touched DESC, id DESC` : Prisma.sql`entry_date DESC, touched DESC, id DESC`;

  const [payload] = await db.$queryRaw<RawNotebookPayload[]>`
    WITH all_entries AS (
      SELECT id, entry_date, title, body, mood, tags, favorite, deleted_at, created_at, updated_at, version
      FROM entries WHERE owner_id = ${owner}
    ),
    all_drafts AS (
      SELECT id, entry_id, entry_date, title, body, mood, tags, deleted_at, updated_at
      FROM entry_drafts WHERE owner_id = ${owner}
    ),
    photo_counts AS (
      SELECT p.item_id, count(*)::int AS total
      FROM entry_photos p
      LEFT JOIN all_entries ae ON ae.id = p.item_id
      WHERE p.owner_id = ${owner}
        AND (ae.id IS NULL OR p.created_at <= ae.updated_at)
      GROUP BY p.item_id
    ),
    visible AS (${source}),
    ordered AS (
      SELECT v.id, v.kind, v."entryId", COALESCE(to_char(v.entry_date, 'YYYY-MM-DD'), '') AS date,
        ${titleSql(Prisma.sql`v.title`, Prisma.sql`v.body`)} AS title,
        left(btrim(regexp_replace(v.body, '[[:space:]]+', ' ', 'g')), 111) AS excerpt,
        v.mood, COALESCE(v.tags, '{}'::text[]) AS tags,
        COALESCE(pc.total, 0) AS "photoCount",
        v.favorite, v."hasDraft",
        row_number() OVER (ORDER BY (v.id::text = ${selectedId}) DESC, ${order}) AS sel_rn,
        row_number() OVER (ORDER BY ${order}) AS ord_rn,
        v.body,
        COALESCE(v.revised_at, v.touched) AS ts,
        (v.revised_at IS NOT NULL) AS revised
      FROM visible v
      LEFT JOIN photo_counts pc ON pc.item_id = v.id
    ),
    selected_photos AS (
      SELECT p.id, p.width, p.height, p.caption, p.sort_order AS "sortOrder", p.created_at
      FROM entry_photos p
      JOIN ordered o ON o.sel_rn = 1 AND p.item_id = o.id
      LEFT JOIN all_entries ae ON o.kind = 'entry' AND ae.id = o.id
      WHERE p.owner_id = ${owner}
        AND (o.kind = 'draft' OR p.created_at <= ae.updated_at)
    ),
    day_counts AS (
      SELECT to_char(entry_date, 'YYYY-MM-DD') AS day, count(*)::int AS total,
        (count(*) FILTER (WHERE favorite))::int AS favorite
      FROM all_entries WHERE deleted_at IS NULL GROUP BY entry_date
    ),
    active_drafts AS (
      SELECT id, "entryId", ${displayTitle} AS title, ${displayExcerpt} AS excerpt, (count(*) OVER())::int AS total
      FROM (${drafts}) draft_list
      WHERE deleted_at IS NULL AND valid_target
      ORDER BY touched DESC, id DESC LIMIT 1
    ),
    trash_count AS (
      SELECT (
        (SELECT count(*) FROM all_entries WHERE deleted_at IS NOT NULL) +
        (SELECT count(*) FROM all_drafts WHERE entry_id IS NULL AND deleted_at IS NOT NULL)
      )::int AS total
    )
    SELECT
      COALESCE((
        SELECT json_agg(json_build_object(
          'id', id,
          'kind', kind,
          'entryId', "entryId",
          'date', date,
          'title', title,
          'excerpt', excerpt,
          'mood', mood,
          'tags', tags,
          'photoCount', "photoCount",
          'favorite', favorite,
          'hasDraft', "hasDraft",
          'selectedBody', CASE WHEN sel_rn = 1 THEN body END,
          'selectedTimestamp', CASE WHEN sel_rn = 1 THEN ts END,
          'revised', revised
        ) ORDER BY ord_rn)
        FROM ordered
      ), '[]'::json) AS rows,
      COALESCE((
        SELECT json_agg(json_build_object('day', day, 'total', total, 'favorite', favorite))
        FROM day_counts
      ), '[]'::json) AS dates,
      (SELECT json_build_object('id', id, 'entryId', "entryId", 'title', title, 'excerpt', excerpt, 'total', total) FROM active_drafts LIMIT 1) AS latest_draft,
      (SELECT total FROM trash_count) AS trash_total,
      COALESCE((
        SELECT json_agg(json_build_object('id', id, 'width', width, 'height', height, 'caption', caption, 'sortOrder', "sortOrder") ORDER BY "sortOrder" ASC, created_at ASC)
        FROM selected_photos
      ), '[]'::json) AS selected_photos`;

  const rows: NotebookItem[] = (payload?.rows ?? []).map(row => ({
    ...row,
    selectedTimestamp: row.selectedTimestamp ? new Date(row.selectedTimestamp) : null,
  }));
  const latest = payload?.latest_draft ?? null;
  const counts = { all: 0, favorites: 0, drafts: latest?.total ?? 0, trash: payload?.trash_total ?? 0 };
  const days: Record<string, number> = {};
  for (const row of payload?.dates ?? []) {
    days[row.day] = row.total;
    counts.all += row.total;
    counts.favorites += row.favorite;
  }
  return {
    rows,
    counts,
    days,
    resume: latest ? { id: latest.id, entryId: latest.entryId, title: latest.title, excerpt: latest.excerpt } : null,
    selectedPhotos: payload?.selected_photos ?? [],
  };
}

export type EntryDetailBundle = {
  entry: EntryView & { favorite: boolean; hasDraft: boolean };
  photos: PhotoMeta[];
  previous: { id: string; title: string } | null;
  next: { id: string; title: string } | null;
};

type RawEntryDetailPayload = {
  entry: {
    id: string;
    entry_date: string;
    title: string | null;
    body: string;
    mood: number | null;
    tags: string[];
    favorite: boolean;
    version: number;
    created_at: string;
    updated_at: string;
    hasDraft: boolean;
  } | null;
  photos: PhotoMeta[];
  previous: { id: string; title: string } | null;
  next: { id: string; title: string } | null;
};

export async function getEntryDetailBundle(ownerId: string, id: string): Promise<EntryDetailBundle | null> {
  if (!isNotebookId(id)) return null;
  const db = getPrisma();
  const owner = Prisma.sql`${ownerId}::uuid`;
  const targetId = Prisma.sql`${id}::uuid`;

  const [payload] = await db.$queryRaw<RawEntryDetailPayload[]>`
    WITH target AS (
      SELECT e.id, e.entry_date, e.title, e.body, e.mood, COALESCE(e.tags, '{}'::text[]) AS tags,
        e.favorite, e.version, e.created_at, e.updated_at,
        EXISTS (
          SELECT 1 FROM entry_drafts d
          WHERE d.entry_id = e.id AND d.owner_id = e.owner_id AND d.deleted_at IS NULL
        ) AS "hasDraft"
      FROM entries e
      WHERE e.id = ${targetId} AND e.owner_id = ${owner} AND e.deleted_at IS NULL
      LIMIT 1
    ),
    prev_entry AS (
      SELECT e.id, ${titleSql(Prisma.sql`e.title`, Prisma.sql`e.body`)} AS title
      FROM entries e, target t
      WHERE e.owner_id = ${owner} AND e.deleted_at IS NULL
        AND (e.entry_date, e.created_at, e.id) > (t.entry_date, t.created_at, t.id)
      ORDER BY e.entry_date ASC, e.created_at ASC, e.id ASC
      LIMIT 1
    ),
    next_entry AS (
      SELECT e.id, ${titleSql(Prisma.sql`e.title`, Prisma.sql`e.body`)} AS title
      FROM entries e, target t
      WHERE e.owner_id = ${owner} AND e.deleted_at IS NULL
        AND (e.entry_date, e.created_at, e.id) < (t.entry_date, t.created_at, t.id)
      ORDER BY e.entry_date DESC, e.created_at DESC, e.id DESC
      LIMIT 1
    ),
    photos AS (
      SELECT p.id, p.width, p.height, p.caption, p.sort_order AS "sortOrder", p.created_at
      FROM entry_photos p, target t
      WHERE p.owner_id = ${owner} AND p.item_id = t.id AND p.created_at <= t.updated_at
    )
    SELECT
      (SELECT json_build_object(
        'id', id,
        'entry_date', to_char(entry_date, 'YYYY-MM-DD'),
        'title', title,
        'body', body,
        'mood', mood,
        'tags', tags,
        'favorite', favorite,
        'version', version,
        'created_at', created_at,
        'updated_at', updated_at,
        'hasDraft', "hasDraft"
      ) FROM target) AS entry,
      COALESCE((
        SELECT json_agg(json_build_object('id', id, 'width', width, 'height', height, 'caption', caption, 'sortOrder', "sortOrder") ORDER BY "sortOrder" ASC, created_at ASC)
        FROM photos
      ), '[]'::json) AS photos,
      (SELECT json_build_object('id', id, 'title', title) FROM prev_entry) AS previous,
      (SELECT json_build_object('id', id, 'title', title) FROM next_entry) AS next`;

  if (!payload?.entry) return null;
  const raw = payload.entry;
  return {
    entry: {
      id: raw.id,
      entry_date: raw.entry_date,
      title: raw.title,
      body: raw.body,
      mood: raw.mood !== null && isMood(raw.mood) ? raw.mood : null,
      tags: raw.tags ?? [],
      favorite: raw.favorite,
      version: raw.version,
      created_at: new Date(raw.created_at).toISOString(),
      updated_at: new Date(raw.updated_at).toISOString(),
      deleted_at: null,
      hasDraft: raw.hasDraft,
    },
    photos: payload.photos ?? [],
    previous: payload.previous ?? null,
    next: payload.next ?? null,
  };
}

export type EditorBundle = {
  entry: EntryView | null;
  draft: DraftView | null;
  photos: PhotoMeta[];
  availableTags: string[];
};

type RawEditorPayload = {
  entry: {
    id: string;
    entry_date: string;
    title: string | null;
    body: string;
    mood: number | null;
    tags: string[];
    version: number;
    created_at: string;
    updated_at: string;
  } | null;
  draft: {
    id: string;
    entryId: string | null;
    entryDate: string | null;
    title: string;
    body: string;
    mood: number | null;
    tags: string[];
    revision: number;
    baseVersion: number | null;
  } | null;
  photos: PhotoMeta[];
  available_tags: string[];
};

export async function getEditorBundle(ownerId: string, id: string | null, mode: "create" | "edit"): Promise<EditorBundle> {
  const validId = id && isNotebookId(id) ? id : null;
  if (!validId && mode === "edit") return { entry: null, draft: null, photos: [], availableTags: [] };
  const db = getPrisma();
  const owner = Prisma.sql`${ownerId}::uuid`;
  const targetId = validId ? Prisma.sql`${validId}::uuid` : null;

  const [payload] = await db.$queryRaw<RawEditorPayload[]>`
    WITH target_entry AS (
      SELECT id, entry_date, title, body, mood, COALESCE(tags, '{}'::text[]) AS tags, version, created_at, updated_at
      FROM entries
      WHERE ${targetId !== null && mode === "edit"}::boolean AND id = ${targetId} AND owner_id = ${owner} AND deleted_at IS NULL
      LIMIT 1
    ),
    target_draft AS (
      SELECT d.id, d.entry_id AS "entryId", d.entry_date AS "entryDate", d.title, d.body, d.mood,
        COALESCE(d.tags, '{}'::text[]) AS tags, d.revision, d.base_version AS "baseVersion"
      FROM entry_drafts d
      WHERE ${targetId !== null}::boolean AND d.id = ${targetId} AND d.owner_id = ${owner} AND d.deleted_at IS NULL
        AND (
          d.entry_id IS NULL
          OR EXISTS (SELECT 1 FROM entries e WHERE e.id = d.entry_id AND e.owner_id = ${owner} AND e.deleted_at IS NULL)
        )
      LIMIT 1
    ),
    photos AS (
      SELECT p.id, p.width, p.height, p.caption, p.sort_order AS "sortOrder", p.created_at
      FROM entry_photos p
      WHERE ${targetId !== null}::boolean AND p.owner_id = ${owner} AND p.item_id = ${targetId}
    ),
    recent_tags AS (
      SELECT tag
      FROM entries, unnest(tags) AS tag
      WHERE owner_id = ${owner} AND deleted_at IS NULL
      GROUP BY tag
      ORDER BY max(entry_date) DESC, count(*) DESC, tag ASC
      LIMIT 10
    )
    SELECT
      (SELECT json_build_object(
        'id', id,
        'entry_date', to_char(entry_date, 'YYYY-MM-DD'),
        'title', title,
        'body', body,
        'mood', mood,
        'tags', tags,
        'version', version,
        'created_at', created_at,
        'updated_at', updated_at
      ) FROM target_entry) AS entry,
      (SELECT json_build_object(
        'id', id,
        'entryId', "entryId",
        'entryDate', CASE WHEN "entryDate" IS NOT NULL THEN to_char("entryDate", 'YYYY-MM-DD') END,
        'title', title,
        'body', body,
        'mood', mood,
        'tags', tags,
        'revision', revision,
        'baseVersion', "baseVersion"
      ) FROM target_draft) AS draft,
      COALESCE((
        SELECT json_agg(json_build_object('id', id, 'width', width, 'height', height, 'caption', caption, 'sortOrder', "sortOrder") ORDER BY "sortOrder" ASC, created_at ASC)
        FROM photos
      ), '[]'::json) AS photos,
      COALESCE((SELECT json_agg(tag) FROM recent_tags), '[]'::json) AS available_tags`;

  const rawEntry = payload?.entry ?? null;
  const rawDraft = payload?.draft ?? null;
  return {
    entry: rawEntry ? {
      id: rawEntry.id,
      entry_date: rawEntry.entry_date,
      title: rawEntry.title,
      body: rawEntry.body,
      mood: rawEntry.mood !== null && isMood(rawEntry.mood) ? rawEntry.mood : null,
      tags: rawEntry.tags ?? [],
      version: rawEntry.version,
      created_at: new Date(rawEntry.created_at).toISOString(),
      updated_at: new Date(rawEntry.updated_at).toISOString(),
      deleted_at: null,
    } : null,
    draft: rawDraft ? {
      id: rawDraft.id,
      entryId: rawDraft.entryId,
      revision: rawDraft.revision,
      baseVersion: rawDraft.baseVersion,
      fields: {
        date: rawDraft.entryDate ?? "",
        title: rawDraft.title,
        body: rawDraft.body,
        mood: String(rawDraft.mood ?? ""),
        tags: serializeTags(rawDraft.tags ?? []),
      },
    } : null,
    photos: payload?.photos ?? [],
    availableTags: payload?.available_tags ?? [],
  };
}
