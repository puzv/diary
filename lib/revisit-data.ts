import "server-only";

import { Prisma } from "@prisma/client";

import {
  emptySearch,
  type FoundEntry,
  type MemoryState,
  type SearchState,
} from "@/app/(app)/revisit/revisit-types";
import { requireUser } from "@/lib/auth";
import { todayInDiaryZone } from "@/lib/entries";
import { normalizeTag } from "@/lib/tags";

// Return just the display title and a bounded passage, including when the only
// matching word occurs far beyond the start of a long diary.
export const REVISIT_ENTRY_FIELDS_SQL = Prisma.sql`
  id, to_char(entry_date, 'YYYY-MM-DD') AS date, mood, tags,
  coalesce(nullif(btrim(title), ''), nullif(left(split_part(
    regexp_replace(body, '^[[:space:]]+', ''), chr(10), 1), 200), ''), '无题') AS title`;

export const REVISIT_PAGE_SIZE = 12;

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
      SELECT ${REVISIT_ENTRY_FIELDS_SQL}, priority, left(body, 160) ||
        (CASE WHEN char_length(body) > 160 THEN '…' ELSE '' END) AS excerpt
      FROM earlier
      ORDER BY priority, entry_date DESC, id DESC
      LIMIT 1
    ),
    tag_matches AS (
      SELECT ${REVISIT_ENTRY_FIELDS_SQL},
        substr(body, 1, 160) ||
        (CASE WHEN char_length(body) >= 161 THEN '…' ELSE '' END) AS excerpt,
        entry_date
      FROM entries
      WHERE ${initialTag !== ""}::boolean
        AND owner_id = ${user.id}::uuid
        AND deleted_at IS NULL
        AND ${initialTag} = ANY(tags)
      ORDER BY entry_date DESC, id DESC
      LIMIT ${REVISIT_PAGE_SIZE + 1}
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
    const more = rawItems.length > REVISIT_PAGE_SIZE;
    const entries = rawItems.slice(0, REVISIT_PAGE_SIZE);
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
