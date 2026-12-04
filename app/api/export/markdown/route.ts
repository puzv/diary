import { getCurrentSessionUser } from "@/lib/auth";
import { entryTitle, formatDiaryDate, moodLabel, todayInDiaryZone } from "@/lib/entries";
import { getPrisma } from "@/lib/prisma";
import { solarTermOn } from "@/lib/solar-terms";

export async function GET() {
  const user = await getCurrentSessionUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const prisma = getPrisma();
  const [entries, photos] = await Promise.all([
    prisma.entry.findMany({
      where: { ownerId: user.id, deletedAt: null },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        entryDate: true,
        title: true,
        body: true,
        mood: true,
        tags: true,
        favorite: true,
      },
    }),
    prisma.entryPhoto.findMany({
      where: { ownerId: user.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { itemId: true, caption: true },
    }),
  ]);

  const photosByEntry = new Map<string, string[]>();
  for (const photo of photos) {
    const list = photosByEntry.get(photo.itemId) ?? [];
    list.push(photo.caption || "随手附图");
    photosByEntry.set(photo.itemId, list);
  }

  const today = todayInDiaryZone();
  const lines: string[] = [
    `# 今日哈基米 · 日记归档`,
    ``,
    `- 账号：${user.username ?? user.displayName}`,
    `- 导出日期：${today}`,
    `- 共 ${entries.length} 篇日记`,
    ``,
  ];

  let currentMonth = "";
  for (const entry of entries) {
    const isoDate = entry.entryDate.toISOString().slice(0, 10);
    const monthKey = isoDate.slice(0, 7);
    if (monthKey !== currentMonth) {
      currentMonth = monthKey;
      const [year, month] = monthKey.split("-");
      lines.push(`## ${year} 年 ${Number(month)} 月`, ``);
    }

    const title = entryTitle({ title: entry.title, body: entry.body });
    const mood = moodLabel(entry.mood);
    const term = solarTermOn(isoDate)?.name ?? null;
    const meta = [
      formatDiaryDate(isoDate),
      mood,
      term,
      entry.favorite ? "已收藏" : null,
    ].filter(Boolean);

    lines.push(`### ${title}`, ``, `> ${meta.join(" · ")}`);
    if (entry.tags.length > 0) {
      lines.push(`> 标签：${entry.tags.map(tag => `#${tag}`).join(" ")}`);
    }
    lines.push(``, entry.body, ``);

    const entryPhotos = photosByEntry.get(entry.id);
    if (entryPhotos?.length) {
      lines.push(`*附图（${entryPhotos.length} 张）：${entryPhotos.join("；")}*`, ``);
    }
    lines.push(`---`, ``);
  }

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="hachimi-archive-${today}.md"`,
      "Cache-Control": "no-store",
    },
  });
}
