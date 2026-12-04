import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";

import { requireUser } from "@/lib/auth";
import { getEntryDetailBundle } from "@/lib/notebook-data";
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
  const characters = [...entry.body.replace(/\s/g, "")].length;
  const solarTerm = solarTermOn(entry.entry_date)?.name ?? null;
  const timestampValue = entry.version > 1 ? entry.updated_at : entry.created_at;
  const previous = bundle.previous ? { title: bundle.previous.title, href: timelineHref("all", bundle.previous.id) } : null;
  const next = bundle.next ? { title: bundle.next.title, href: timelineHref("all", bundle.next.id) } : null;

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
      />
    </ViewTransition>
  );
}
