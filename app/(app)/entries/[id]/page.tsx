import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";

import { InlinePhotoFigure, TagChipList } from "@/components/entry-media";
import { requireUser } from "@/lib/auth";
import { getEntryDetailBundle } from "@/lib/notebook-data";
import { NotebookBookmark, NotebookEntryActions } from "../../timeline/notebook-entry-actions";
import { timelineHref } from "../../timeline/notebook-links";
import {
  entryTitle,
  formatDiaryDate,
  formatUpdatedAt,
  moodLabel,
} from "@/lib/entries";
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

  const { user } = await requireUser();
  const bundle = await getEntryDetailBundle(user.id, id);

  if (!bundle) {
    notFound();
  }

  const { entry, photos } = bundle;
  const item = {
    id: entry.id,
    kind: "entry" as const,
    entryId: entry.id,
    favorite: entry.favorite,
    hasDraft: entry.hasDraft,
    title: entryTitle(entry),
    revised: entry.version > 1,
  };
  const mood = moodLabel(entry.mood);
  const title = item.title;
  const characters = [...entry.body.replace(/\s/g, "")].length;
  const solarTerm = solarTermOn(entry.entry_date)?.name ?? null;
  const timestampValue = entry.version > 1 ? entry.updated_at : entry.created_at;
  const previous = bundle.previous ? { title: bundle.previous.title, href: timelineHref("all", bundle.previous.id) } : null;
  const next = bundle.next ? { title: bundle.next.title, href: timelineHref("all", bundle.next.id) } : null;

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
