import { Prisma, type PrismaClient } from "@prisma/client";

import {
  recallOptions,
  type FoundEntry,
  type MinimalMemoryState,
  type SearchState,
} from "@/app/(app)/revisit/revisit-types";
import { REVISIT_ENTRY_FIELDS_SQL, REVISIT_PAGE_SIZE } from "@/lib/revisit-data";

const entryFields = REVISIT_ENTRY_FIELDS_SQL;
const pageSize = REVISIT_PAGE_SIZE;

export type RecallChoice = (typeof recallOptions)[number]["value"];

export async function runSearchQuery(prisma: PrismaClient, {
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
    phase: "results",
    phrase,
    mood,
    tag,
    entries,
    hasNewer: entries.length > 0 && (newer ? more : older),
    hasOlder: entries.length > 0 && (newer || more),
    message: entries.length ? "" : "没有找到符合条件的日记。",
  };
}

export async function queryMemoryMatch(
  prisma: PrismaClient,
  ownerId: string,
  today: string,
  choice: RecallChoice,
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
