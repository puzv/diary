"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { useEdition } from "@/components/edition/edition";
import { NotebookReader } from "@/app/(app)/timeline/notebook-reader";
import type { NotebookItem, PhotoMeta } from "@/lib/notebook-types";
import styles from "@/app/(app)/timeline/timeline.module.css";

type Neighbor = { title: string; href: string } | null;

export function EntryDetailView({
  item,
  body,
  characters,
  date,
  timestamp,
  mood,
  solarTerm,
  tags,
  photos,
  previous,
  next,
  fallback,
}: {
  item: Pick<NotebookItem, "id" | "kind" | "entryId" | "favorite" | "hasDraft" | "title" | "revised">;
  body: string;
  characters: number;
  date: { value: string; label: string };
  timestamp: { value: string; label: string };
  mood: string | null;
  solarTerm: string | null;
  tags: string[];
  photos: PhotoMeta[];
  previous: Neighbor;
  next: Neighbor;
  fallback: ReactNode;
}) {
  const { edition } = useEdition();
  if (edition !== "minimal") {
    return <>{fallback}</>;
  }

  return (
    <main data-desktop-journal="" data-minimal-entry-detail="">
      <div className={styles.desktop} data-mobile-view="leaf">
        <section className={styles.reader} data-journal-reader aria-label="日记正文">
          <div className={styles.readerHeader}>
            <Link href="/timeline" data-notebook-back="" className={styles.mobileBack}>← 返回目录</Link>
            <span className={styles.leafLabel} data-tab="all">日记正文</span>
          </div>
          <div className="appearance-spread">
            <NotebookReader
              item={item}
              tab="all"
              day=""
              body={body}
              characters={characters}
              date={date}
              timestamp={timestamp}
              mood={mood}
              solarTerm={solarTerm}
              tags={tags}
              photos={photos}
              previous={previous}
              next={next}
            />
            <div data-appearance-outlet="" />
          </div>
        </section>
      </div>
    </main>
  );
}
