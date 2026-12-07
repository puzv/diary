import { getCurrentSessionUser } from "@/lib/auth";
import { entryTitle, formatDiaryDate, moodLabel, todayInDiaryZone } from "@/lib/entries";
import { getPrisma } from "@/lib/prisma";
import { solarTermOn } from "@/lib/solar-terms";

type ExportMarkdownRow = {
  id: string;
  isoDate: string;
  title: string | null;
  body: string;
  mood: number | null;
  tags: string[];
  favorite: boolean;
  photoCaptions: string[];
};

export async function GET() {
  const user = await getCurrentSessionUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const entries = await getPrisma().$queryRaw<ExportMarkdownRow[]>`
    WITH active_entries AS (
      SELECT
        e.id,
        to_char(e.entry_date, 'YYYY-MM-DD') AS "isoDate",
        e.title,
        e.body,
        e.mood,
        COALESCE(e.tags, '{}'::text[]) AS tags,
        e.favorite,
        e.created_at
      FROM entries e
      WHERE e.owner_id = ${user.id}::uuid AND e.deleted_at IS NULL
    ),
    photo_captions AS (
      SELECT
        p.item_id,
        json_agg(
          COALESCE(NULLIF(p.caption, ''), '随手附图')
          ORDER BY p.sort_order ASC, p.created_at ASC
        ) AS captions
      FROM entry_photos p
      JOIN active_entries ae ON ae.id = p.item_id
      WHERE p.owner_id = ${user.id}::uuid
      GROUP BY p.item_id
    )
    SELECT
      ae.id,
      ae."isoDate",
      ae.title,
      ae.body,
      ae.mood,
      ae.tags,
      ae.favorite,
      COALESCE(pc.captions, '[]'::json) AS "photoCaptions"
    FROM active_entries ae
    LEFT JOIN photo_captions pc ON pc.item_id = ae.id
    ORDER BY ae."isoDate" DESC, ae.created_at DESC
  `;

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
    const isoDate = entry.isoDate;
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

    if (entry.photoCaptions.length > 0) {
      lines.push(`*附图（${entry.photoCaptions.length} 张）：${entry.photoCaptions.join("；")}*`, ``);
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
