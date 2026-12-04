import type { Metadata } from "next";
import Link from "next/link";

import { StatusStage } from "@/components/moments/status-stage";
import { requireUser } from "@/lib/auth";
import { formatDiaryDate, formatUpdatedAt, isValidEntryDate, moodLabel, todayInDiaryZone } from "@/lib/entries";
import { getNotebook } from "@/lib/notebook-data";
import type { NotebookData, NotebookTab } from "@/lib/notebook-types";
import { solarTermOn } from "@/lib/solar-terms";
import { NotebookDirectory } from "./notebook-directory";
import { NotebookEmpty } from "./notebook-empty";
import { timelineHref } from "./notebook-links";
import { NotebookReader } from "./notebook-reader";
import styles from "./timeline.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "我的日记" };

const leafLabels = { all: "日记正文", drafts: "草稿预览", favorites: "收藏的日记", trash: "回收站预览" };

type Search = Partial<Record<"tab" | "entry" | "day", string | string[]>>;

export default async function TimelinePage({ searchParams }: { searchParams: Promise<Search> }) {
  const [{ user }, query] = await Promise.all([requireUser(), searchParams]);
  const tab: NotebookTab = query.tab === "drafts" || query.tab === "favorites" || query.tab === "trash" ? query.tab : "all";
  const requestedId = typeof query.entry === "string" ? query.entry : "";
  const day = tab === "all" && typeof query.day === "string" && isValidEntryDate(query.day) ? query.day : "";

  let data: NotebookData;
  try {
    data = await getNotebook(user.id, tab, requestedId, day);
  } catch {
    return (
      <StatusStage
        tone="error"
        badge="读取受阻"
        title="这一页暂时没有打开"
        description="日记目录读取稍慢或暂时中断，请重新加载再试一次。"
        retryHref={timelineHref(tab, requestedId, day)}
        retryLabel="重新加载"
      />
    );
  }

  const selectedIndex = data.rows.findIndex(item => item.selectedBody !== null);
  const selected = data.rows[selectedIndex];
  const selectedPhotos = data.selectedPhotos;
  const selectedMood = selected && moodLabel(selected.mood);
  const selectedTerm = selected?.date ? solarTermOn(selected.date) : null;
  const timestamp = selected?.selectedTimestamp?.toISOString();
  const characters = [...(selected?.selectedBody ?? "").replace(/\s/g, "")].length;
  const mobileReading = Boolean(requestedId && selected?.id === requestedId);
  const rows = data.rows.map(({ id, kind, entryId, date, title, mood, tags, photoCount, favorite }) => ({
    id, kind, entryId, date, title, mood, tags: tags ?? [], photoCount: photoCount ?? 0, favorite,
  }));
  const [previous, next] = [rows[selectedIndex - 1], rows[selectedIndex + 1]].map(item =>
    item ? { title: item.title, href: timelineHref(tab, item.id, day) } : null);

  return (
    <main data-desktop-journal="">
      <div className={styles.desktop} data-mobile-view={mobileReading ? "leaf" : "index"}
        data-mobile-home={tab !== "trash" && !day && !mobileReading ? "" : undefined}>
        <NotebookDirectory tab={tab} day={day} rows={rows} counts={data.counts} resume={data.resume} days={data.days}
          initialDay={todayInDiaryZone()}
          selectedId={selected?.id || ""} mobileReading={mobileReading} />

        <section className={styles.reader} data-journal-reader aria-label={leafLabels[tab]}>
          <div className={styles.readerHeader}>
            <Link href={timelineHref(tab, "", day)} data-notebook-back="" className={styles.mobileBack} scroll={false}>← 返回目录</Link>
            <span className={styles.leafLabel} data-tab={tab}>{leafLabels[tab]}</span>
          </div>
          <div className="appearance-spread">
            {selected ? (
              <NotebookReader
                item={{ id: selected.id, kind: selected.kind, entryId: selected.entryId, title: selected.title,
                  favorite: selected.favorite, hasDraft: selected.hasDraft, revised: selected.revised }}
                tab={tab} day={day} body={selected.selectedBody ?? ""} characters={characters}
                date={selected.date ? { value: selected.date, label: formatDiaryDate(selected.date) } : null}
                timestamp={timestamp ? { value: timestamp, label: formatUpdatedAt(timestamp) } : null}
                mood={selectedMood} solarTerm={selectedTerm?.name ?? null} tags={selected.tags ?? []}
                photos={selectedPhotos} previous={previous} next={next}
              />
            ) : <NotebookEmpty tab={tab} day={day} />}
          </div>
        </section>
      </div>
    </main>
  );
}
