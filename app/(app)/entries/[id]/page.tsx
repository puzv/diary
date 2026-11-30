import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";

import { InlinePhotoFigure, TagChipList } from "@/components/entry-media";
import { requireUser } from "@/lib/auth";
import { getItemPhotos } from "@/lib/notebook-data";
import { NotebookBookmark, NotebookEntryActions } from "../../timeline/notebook-entry-actions";
import { timelineHref } from "../../timeline/notebook-links";
import {
  entryTitle,
  formatDiaryDate,
  formatUpdatedAt,
  moodLabel,
} from "@/lib/entries";
import { toEntryView } from "@/lib/entry-view";
import { solarTermOn } from "@/lib/solar-terms";
import { EntryDetailView } from "./entry-detail-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "翻阅日记",
};

type EntryPageProps = {
  params: Promise<{ id: string }>;
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export default async function EntryPage({ params }: EntryPageProps) {
  const { id } = await params;
  if (!isUuid(id)) {
    notFound();
  }

  const { prisma, user } = await requireUser();
  const [row, photos, neighbors] = await Promise.all([
    prisma.entry.findFirst({
      where: {
        id,
        ownerId: user.id,
        deletedAt: null,
      },
      include: { draft: { select: { ownerId: true, deletedAt: true } } },
    }),
    getItemPhotos(user.id, id),
    prisma.entry.findMany({
      where: { ownerId: user.id, deletedAt: null },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: { id: true, title: true, body: true },
      take: 200,
    }),
  ]);

  if (!row) {
    notFound();
  }

  const entry = toEntryView(row);

  const item = {
    id: row.id,
    kind: "entry" as const,
    entryId: row.id,
    favorite: row.favorite,
    hasDraft: row.draft?.ownerId === user.id && row.draft.deletedAt === null,
    title: entryTitle(entry),
    revised: row.version > 1,
  };
  const mood = moodLabel(entry.mood);
  const title = item.title;
  const characters = [...entry.body.replace(/\s/g, "")].length;
  const solarTerm = solarTermOn(entry.entry_date)?.name ?? null;
  const timestampValue = row.version > 1 ? entry.updated_at : entry.created_at;
  const currentIndex = neighbors.findIndex(neighbor => neighbor.id === row.id);
  const [previous, next] = [
    currentIndex > 0 ? neighbors[currentIndex - 1] : null,
    currentIndex >= 0 && currentIndex + 1 < neighbors.length ? neighbors[currentIndex + 1] : null,
  ].map(neighbor => neighbor ? { title: entryTitle(neighbor), href: timelineHref("all", neighbor.id) } : null);

  const fallback = (
    <main className="entry-detail">
      <Link href="/timeline" className="back-link">
        <span aria-hidden="true">←</span>
        回到日记
      </Link>

      <div className="appearance-spread">
        <article className="journal-paper">
          <header className="reading-header">
            <div className="reading-meta">
              <time dateTime={entry.entry_date}>
                {formatDiaryDate(entry.entry_date)}
              </time>
              {mood ? (
                <span className="badge badge-outline mood-tag">
                  <span className="mood-dot" aria-hidden="true" />
                  {mood}
                </span>
              ) : null}
              <NotebookBookmark item={item} />
            </div>
            <h1>{title}</h1>
            <p className="reading-byline">
              第 {entry.version} 版 · 最近保存于 {formatUpdatedAt(entry.updated_at)}
            </p>
          </header>

          <div className="reading-body journal-prose">{entry.body}</div>
          {photos.map(photo => <InlinePhotoFigure key={photo.id} photo={photo} />)}
          <TagChipList tags={entry.tags} />
          <NotebookEntryActions item={item} editTransition="open-paper" />
        </article>
        <div data-appearance-outlet="" />
      </div>

      <footer className="reading-actions">
        <Link href="/entries/new" className="button-secondary">
          再写一篇
        </Link>
      </footer>
    </main>
  );

  return (
    <ViewTransition name="notebook-page" exit={{ "open-paper": "auto", default: "none" }} default="none">
      <EntryDetailView
        item={item}
        body={entry.body}
        characters={characters}
        date={{ value: entry.entry_date, label: formatDiaryDate(entry.entry_date) }}
        timestamp={{ value: timestampValue, label: formatUpdatedAt(timestampValue) }}
        mood={mood}
        solarTerm={solarTerm}
        tags={entry.tags}
        photos={photos}
        previous={previous}
        next={next}
        fallback={fallback}
      />
    </ViewTransition>
  );
}
