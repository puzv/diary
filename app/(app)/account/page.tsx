import type { Metadata } from "next";

import { requireUser } from "@/lib/auth";
import { moodLabel, todayInDiaryZone } from "@/lib/entries";
import { AccountClient } from "./account-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "账号与备份" };

function formatCharacterSummary(total: number): string {
  if (total >= 10_000) {
    return `约 ${(total / 10_000).toFixed(1)} 万字`;
  }
  return `约 ${total} 字`;
}

type AccountAlmanacRow = {
  recorded_days: number;
  entry_count: number;
  total_chars: number;
  mood_counts: Array<{ mood: number; count: number }>;
};

export default async function AccountPage() {
  const { prisma, user } = await requireUser();
  const year = Number(todayInDiaryZone().slice(0, 4));
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year + 1}-01-01`;

  const [stats] = await prisma.$queryRaw<AccountAlmanacRow[]>`
    WITH year_entries AS (
      SELECT
        entry_date,
        mood,
        char_length(regexp_replace(body, '[[:space:]]+', '', 'g')) AS chars
      FROM entries
      WHERE owner_id = ${user.id}::uuid
        AND deleted_at IS NULL
        AND entry_date >= ${yearStart}::date
        AND entry_date < ${yearEnd}::date
    ),
    mood_agg AS (
      SELECT mood::int AS mood, count(*)::int AS count
      FROM year_entries
      WHERE mood IS NOT NULL
      GROUP BY mood
      ORDER BY count(*) DESC, mood ASC
    )
    SELECT
      COUNT(DISTINCT entry_date)::int AS recorded_days,
      COUNT(*)::int AS entry_count,
      COALESCE(SUM(chars), 0)::int AS total_chars,
      COALESCE((
        SELECT json_agg(json_build_object('mood', mood, 'count', count))
        FROM mood_agg
      ), '[]'::json) AS mood_counts
    FROM year_entries
  `;

  const recordedDays = stats?.recorded_days ?? 0;
  const entryCount = stats?.entry_count ?? 0;
  const totalChars = stats?.total_chars ?? 0;
  const sortedMoods = stats?.mood_counts ?? [];

  const totalWithMood = sortedMoods.reduce((sum, item) => sum + item.count, 0);
  const topThree = sortedMoods.slice(0, 3).map(({ mood, count }) => ({
    label: moodLabel(mood) ?? "平静",
    count,
  }));
  const otherCount = sortedMoods.slice(3).reduce((sum, item) => sum + item.count, 0);

  const segments: Array<{ label: string; percent: number }> = [];
  if (totalWithMood > 0) {
    const raw = [...topThree, ...(otherCount > 0 ? [{ label: "其他", count: otherCount }] : [])];
    let assigned = 0;
    raw.forEach((item, index) => {
      const percent = index === raw.length - 1
        ? Math.max(0, 100 - assigned)
        : Math.round((item.count / totalWithMood) * 100);
      assigned += percent;
      if (percent > 0) segments.push({ label: item.label, percent });
    });
  }

  return (
    <AccountClient
      userId={user.id}
      accountName={user.username ?? user.displayName}
      year={year}
      recordedDays={recordedDays}
      entryCount={entryCount}
      charSummary={formatCharacterSummary(totalChars)}
      segments={segments}
    />
  );
}
