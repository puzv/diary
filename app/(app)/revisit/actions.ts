"use server";

import { Prisma, type PrismaClient } from "@prisma/client";

import { requireUser } from "@/lib/auth";
import { isMood, isValidEntryDate, todayInDiaryZone } from "@/lib/entries";
import { isNotebookId } from "@/lib/notebook-data";
import { normalizeTag } from "@/lib/tags";
import { emptySearch, recallOptions, type FoundEntry, type MemoryState, type MinimalMemoryState, type SearchState } from "./revisit-types";

// Return just the display title and a bounded passage, including when the only
// matching word occurs far beyond the start of a long diary.
const entryFields = Prisma.sql`
  id, to_char(entry_date, 'YYYY-MM-DD') AS date, mood, tags,
  coalesce(nullif(btrim(title), ''), nullif(left(split_part(
    regexp_replace(body, '^[[:space:]]+', ''), chr(10), 1), 200), ''), '无题') AS title`;
const pageSize = 12;

async function runSearchQuery(prisma: PrismaClient, {
  ownerId,
  phrase,
  mood,
  tag,
  turn,
  cursorDate,
  cursorId,
}: {
  ownerId: string;
  phrase: string;
  mood: string;
  tag: string;
  turn: "newer" | "older" | null;
  cursorDate?: string;
  cursorId?: string;
}): Promise<SearchState> {
  const newer = turn === "newer";
  const older = turn === "older";
  const ascending = newer ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  let boundary = Prisma.empty;
  if ((newer || older) && cursorDate && cursorId) {
    const comparison = newer ? Prisma.sql`>` : Prisma.sql`<`;
    boundary = Prisma.sql`AND (entry_date, id) ${comparison} (${cursorDate}::date, ${cursorId}::uuid)`;
  }

  const position = phrase ? Prisma.sql`strpos(lower(body), lower(${phrase}))` : Prisma.sql`1`;
  const textFilter = phrase
    ? Prisma.sql`WHERE body_pos > 0 OR strpos(lower(coalesce(title, '')), lower(${phrase})) > 0`
    : Prisma.empty;
  const items = await prisma.$queryRaw<FoundEntry[]>`
    WITH visible AS (
      SELECT id, entry_date, title, body, mood, tags, ${position} AS body_pos
      FROM entries WHERE owner_id = ${ownerId}::uuid AND deleted_at IS NULL
      ${mood ? Prisma.sql`AND mood = ${Number(mood)}::smallint` : Prisma.empty}
      ${tag ? Prisma.sql`AND ${tag} = ANY(tags)` : Prisma.empty}
      ${boundary}
    )
    SELECT ${entryFields},
      (CASE WHEN body_pos > 25 THEN '…' ELSE '' END) ||
      substr(body, greatest(1, body_pos - 24), 160) ||
      (CASE WHEN char_length(body) >= greatest(1, body_pos - 24) + 160 THEN '…' ELSE '' END) AS excerpt
    FROM visible ${textFilter}
    ORDER BY entry_date ${ascending}, id ${ascending} LIMIT ${pageSize + 1}`;
  const more = items.length > pageSize;
  const entries = items.slice(0, pageSize);
  if (newer) entries.reverse();
  return {
    phase: "results", phrase, mood, tag, entries,
    hasNewer: entries.length > 0 && (newer ? more : older),
    hasOlder: entries.length > 0 && (newer || more),
    message: entries.length ? "" : "没有找到符合条件的日记。",
  };
}

export async function searchJournal(
  expectedOwner: string, _previous: SearchState, form: FormData,
): Promise<SearchState> {
  const { prisma, user } = await requireUser();
  const error = (message: string): SearchState => ({ ...emptySearch, phase: "error", message });
  if (expectedOwner !== user.id) return error("登录账号已切换，请刷新页面。");
  const turn = form.get("turn");
  if (turn === "clear") return emptySearch;
  const value = form.get("phrase");
  const mood = form.get("mood");
  const rawTag = form.get("tag");
  if (typeof value !== "string" || value.length > 120 || value.includes("\u0000") ||
      typeof mood !== "string" || (mood !== "" && (!/^[1-5]$/.test(mood) || !isMood(Number(mood)))) ||
      (rawTag !== null && typeof rawTag !== "string")) {
    return error("请检查关键词、心情与标签后重试。");
  }
  const phrase = value.trim();
  const tag = typeof rawTag === "string" ? (normalizeTag(rawTag) ?? "") : "";
  if (!phrase && !mood && !tag) return error("请输入关键词，或选一种心情或标签。");

  const newer = turn === "newer";
  const older = turn === "older";
  let cursorDate: string | undefined;
  let cursorId: string | undefined;
  if (newer || older) {
    const date = form.get("cursorDate");
    const id = form.get("cursorId");
    if (typeof date !== "string" || !isValidEntryDate(date) || !isNotebookId(id)) {
      return error("翻页位置无效，请重新查找。");
    }
    cursorDate = date;
    cursorId = id;
  }

  try {
    return await runSearchQuery(prisma, {
      ownerId: user.id,
      phrase,
      mood,
      tag,
      turn: newer ? "newer" : older ? "older" : null,
      cursorDate,
      cursorId,
    });
  } catch {
    return error("日记暂时没有取回，请稍后重试。");
  }
}

export async function recallMinimalJournal(
  expectedOwner: string, _previous: MinimalMemoryState, form: FormData,
): Promise<MinimalMemoryState> {
  const { prisma, user } = await requireUser();
  if (expectedOwner !== user.id) return { message: "登录账号已切换，请刷新页面。" };
  const localDate = form.get("today");
  const today = typeof localDate === "string" && isValidEntryDate(localDate)
    ? localDate : todayInDiaryZone();
  const choice = recallOptions.find(option => option.value === form.get("recall"))?.value ?? "auto";

  try {
    return await queryMemoryMatch(prisma, user.id, today, choice);
  } catch {
    return { message: "旧日记暂时没有取回，请稍后重试。" };
  }
}

async function queryMemoryMatch(
  prisma: PrismaClient,
  ownerId: string,
  today: string,
  choice: (typeof recallOptions)[number]["value"],
): Promise<MinimalMemoryState> {
  if (choice === "random") {
    const [picked] = await prisma.$queryRaw<(FoundEntry & { body?: string })[]>`
      SELECT ${entryFields}, left(body, 160) ||
        (CASE WHEN char_length(body) > 160 THEN '…' ELSE '' END) AS excerpt, body
      FROM entries
      WHERE owner_id = ${ownerId}::uuid AND deleted_at IS NULL
      ORDER BY (CASE WHEN entry_date < ${today}::date THEN 0 ELSE 1 END), random()
      LIMIT 1`;
    if (!picked) {
      return { message: "还没有可翻阅的日记。" };
    }
    const { body, ...entry } = picked;
    return { entry, label: "随机拾遗", body };
  }

  const filter = choice === "anniversary" ? Prisma.sql`WHERE priority = 1`
    : choice === "last-month" ? Prisma.sql`WHERE priority = 2` : Prisma.empty;
  const order = choice === "latest" ? Prisma.empty : Prisma.sql`priority,`;

  const [match] = await prisma.$queryRaw<(FoundEntry & { priority: number; body?: string })[]>`
    WITH earlier AS (
      SELECT e.id, e.entry_date, e.title, e.body, e.mood, e.tags,
        CASE
          WHEN extract(month FROM e.entry_date) = extract(month FROM ref.today)
            AND extract(day FROM e.entry_date) = extract(day FROM ref.today) THEN 1
          WHEN e.entry_date >= (date_trunc('month', ref.today::timestamp) - interval '1 month')::date
            AND e.entry_date < date_trunc('month', ref.today::timestamp)::date
            AND extract(day FROM e.entry_date) = extract(day FROM ref.today) THEN 2
          ELSE 3
        END AS priority
      FROM entries e CROSS JOIN (SELECT ${today}::date AS today) ref
      WHERE e.owner_id = ${ownerId}::uuid AND e.deleted_at IS NULL AND e.entry_date < ref.today
    ), picked AS (
      SELECT * FROM earlier ${filter}
      ORDER BY ${order} entry_date DESC, id DESC LIMIT 1
    )
    SELECT ${entryFields}, priority, left(body, 160) ||
      (CASE WHEN char_length(body) > 160 THEN '…' ELSE '' END) AS excerpt, body
    FROM picked`;
  if (!match) {
    return { message: choice === "anniversary" ? "没有往年今日的日记。"
      : choice === "last-month" ? "没有上月同日的日记。" : "还没有今天以前的日记。" };
  }
  const { priority, body, ...entry } = match;
  const label = choice === "latest" ? "最近一篇"
    : priority === 1 ? "往年今日" : priority === 2 ? "上月同日" : "最近的旧日记";
  return { entry, label, body };
}

type RawRevisitBootstrap = {
  available_tags: string[];
  memory_match: (FoundEntry & { priority: number }) | null;
  tag_entries: FoundEntry[];
};

export async function getRevisitBootstrap(ownerId: string, rawTag: string): Promise<{
  availableTags: string[];
  memoryPreview: MemoryState | null;
  initialSearch: SearchState;
}> {
  const { prisma, user } = await requireUser();
  if (ownerId !== user.id) {
    return { availableTags: [], memoryPreview: null, initialSearch: emptySearch };
  }
  const initialTag = normalizeTag(rawTag) ?? "";
  const today = todayInDiaryZone();

  const [bootstrap] = await prisma.$queryRaw<RawRevisitBootstrap[]>`
    WITH top_tags AS (
      SELECT tag
      FROM entries, unnest(tags) AS tag
      WHERE owner_id = ${user.id}::uuid AND deleted_at IS NULL
      GROUP BY tag
      ORDER BY count(*) DESC, tag ASC
      LIMIT 12
    ),
    earlier AS (
      SELECT e.id, e.entry_date, e.title, e.body, e.mood, e.tags,
        CASE
          WHEN extract(month FROM e.entry_date) = extract(month FROM ref.today)
            AND extract(day FROM e.entry_date) = extract(day FROM ref.today) THEN 1
          WHEN e.entry_date >= (date_trunc('month', ref.today::timestamp) - interval '1 month')::date
            AND e.entry_date < date_trunc('month', ref.today::timestamp)::date
            AND extract(day FROM e.entry_date) = extract(day FROM ref.today) THEN 2
          ELSE 3
        END AS priority
      FROM entries e CROSS JOIN (SELECT ${today}::date AS today) ref
      WHERE e.owner_id = ${user.id}::uuid AND e.deleted_at IS NULL AND e.entry_date < ref.today
    ),
    picked AS (
      SELECT ${entryFields}, priority, left(body, 160) ||
        (CASE WHEN char_length(body) > 160 THEN '…' ELSE '' END) AS excerpt
      FROM earlier
      ORDER BY priority, entry_date DESC, id DESC
      LIMIT 1
    ),
    tag_matches AS (
      SELECT ${entryFields},
        substr(body, 1, 160) ||
        (CASE WHEN char_length(body) >= 161 THEN '…' ELSE '' END) AS excerpt,
        entry_date
      FROM entries
      WHERE ${initialTag !== ""}::boolean
        AND owner_id = ${user.id}::uuid
        AND deleted_at IS NULL
        AND ${initialTag} = ANY(tags)
      ORDER BY entry_date DESC, id DESC
      LIMIT ${pageSize + 1}
    )
    SELECT
      COALESCE((SELECT json_agg(tag) FROM top_tags), '[]'::json) AS available_tags,
      (SELECT json_build_object(
        'id', id,
        'date', date,
        'mood', mood,
        'tags', tags,
        'title', title,
        'excerpt', excerpt,
        'priority', priority
      ) FROM picked) AS memory_match,
      COALESCE((
        SELECT json_agg(json_build_object(
          'id', id,
          'date', date,
          'mood', mood,
          'tags', tags,
          'title', title,
          'excerpt', excerpt
        ) ORDER BY entry_date DESC, id DESC)
        FROM tag_matches
      ), '[]'::json) AS tag_entries`;

  let memoryPreview: MemoryState | null = null;
  if (bootstrap?.memory_match) {
    const { priority, ...entry } = bootstrap.memory_match;
    const label = priority === 1 ? "往年今日" : priority === 2 ? "上月同日" : "最近的旧日记";
    memoryPreview = { entry, label };
  }

  let initialSearch: SearchState = emptySearch;
  if (initialTag) {
    const rawItems = bootstrap?.tag_entries ?? [];
    const more = rawItems.length > pageSize;
    const entries = rawItems.slice(0, pageSize);
    initialSearch = {
      phase: "results",
      phrase: "",
      mood: "",
      tag: initialTag,
      entries,
      hasNewer: false,
      hasOlder: entries.length > 0 && more,
      message: entries.length ? "" : "没有找到符合条件的日记。",
    };
  }

  return {
    availableTags: bootstrap?.available_tags ?? [],
    memoryPreview,
    initialSearch,
  };
}
