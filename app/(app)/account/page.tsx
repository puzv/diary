import type { Metadata } from "next";

import { requireUser } from "@/lib/auth";
import { moodLabel, todayInDiaryZone } from "@/lib/entries";
import { AccountClient } from "./account-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "账号与岁时" };

function formatCharacterSummary(total: number): string {
  if (total >= 10_000) {
    return `约 ${(total / 10_000).toFixed(1)} 万字`;
  }
  return `约 ${total} 字`;
}

export default async function AccountPage() {
  const { prisma, user } = await requireUser();
  const year = Number(todayInDiaryZone().slice(0, 4));
  const yearStart = new Date(`${year}-01-01T00:00:00.000Z`);
  const yearEnd = new Date(`${year + 1}-01-01T00:00:00.000Z`);

  const entries = await prisma.entry.findMany({
    where: {
      ownerId: user.id,
      deletedAt: null,
      entryDate: { gte: yearStart, lt: yearEnd },
    },
    select: {
      entryDate: true,
      body: true,
      mood: true,
    },
  });

  const daySet = new Set<string>();
  let totalChars = 0;
  const moodCounts = new Map<number, number>();
  for (const entry of entries) {
    daySet.add(entry.entryDate.toISOString().slice(0, 10));
    totalChars += [...entry.body.replace(/\s/g, "")].length;
    if (entry.mood !== null) {
      moodCounts.set(entry.mood, (moodCounts.get(entry.mood) ?? 0) + 1);
    }
  }

  const totalWithMood = Array.from(moodCounts.values()).reduce((sum, count) => sum + count, 0);
  const sortedMoods = Array.from(moodCounts.entries()).sort((a, b) => b[1] - a[1]);
  const topThree = sortedMoods.slice(0, 3).map(([mood, count]) => ({
    label: moodLabel(mood) ?? "平静",
    count,
  }));
  const otherCount = sortedMoods.slice(3).reduce((sum, [, count]) => sum + count, 0);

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
      recordedDays={daySet.size}
      entryCount={entries.length}
      charSummary={formatCharacterSummary(totalChars)}
      segments={segments}
    />
  );
}
