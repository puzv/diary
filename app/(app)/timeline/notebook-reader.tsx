"use client";

import { InlinePhotoFigure, TagChipList } from "@/components/entry-media";
import { RenderedProseWithChecklist } from "@/components/moments/stroke-checklist";
import type { NotebookItem, NotebookTab, PhotoMeta } from "@/lib/notebook-types";
import { NotebookBookmark, NotebookEntryActions } from "./notebook-entry-actions";
import { NotebookPageTurns } from "./notebook-page-turns";
import { NotebookReaderMotion } from "./notebook-reader-motion";
import styles from "./timeline.module.css";

type LabeledTime = { value: string; label: string };
type Neighbor = { title: string; href: string } | null;
type ReadingItem = Pick<NotebookItem, "id" | "kind" | "entryId" | "favorite" | "hasDraft" | "title" | "revised">;

export function NotebookReader({ item, tab, day, body, characters, date, timestamp, mood, solarTerm, tags = [], photos = [], previous, next }: {
  item: ReadingItem;
  tab: NotebookTab;
  day: string;
  body: string;
  characters: number;
  date: LabeledTime | null;
  timestamp: LabeledTime | null;
  mood: string | null;
  solarTerm: string | null;
  tags?: string[];
  photos?: PhotoMeta[];
  previous: Neighbor;
  next: Neighbor;
}) {
  const minimal = true;
  const text = body || "这份草稿还没有正文。";
  const dateText = date ? <time dateTime={date.value}>{date.label}</time> : <span>日期待填</span>;
  const legacyTerm = item.kind === "entry" ? solarTerm : null;
  const timeLabel = item.kind === "draft" ? "保存于" : item.revised ? "修改于" : "写于";
  const paragraphParts = minimal ? text.split(/(\r?\n(?:[^\S\r\n]*\r?\n)+)/) : [];
  const hasMultipleParagraphs = minimal && paragraphParts.length >= 3;
  const interleavedFirstPhoto = hasMultipleParagraphs ? photos[0] : undefined;
  const trailingPhotos = interleavedFirstPhoto ? photos.slice(1) : photos;

  return (
    <NotebookReaderMotion>
      <article className={`journal-paper ${styles.spread}`} data-minimal-reading={minimal ? "" : undefined}>
        <div className={styles.meta} data-minimal-meta={minimal ? "" : undefined}>
          {minimal ? (
            <div data-minimal-meta-text="">
              {item.kind === "draft" && <span data-minimal-draft-badge="">草稿</span>}
              <span>{dateText}</span>
              {mood && <span>{" · "}{mood}</span>}
              {solarTerm && <span>{" · "}{solarTerm}</span>}
            </div>
          ) : (
            <>
              {date ? (
                <time dateTime={date.value}>
                  {date.label}
                  {legacyTerm && <span className={styles.solarTerm}>{" · "}{legacyTerm}</span>}
                </time>
              ) : dateText}
              {mood && <span className={styles.mood}>{mood}</span>}
            </>
          )}
          {tab !== "trash" && item.kind === "entry" && (
            <div data-minimal-meta-actions="">
              <NotebookBookmark item={item} tab={tab} minimal={minimal} />
            </div>
          )}
        </div>
        <h2 className={styles.entryTitle} data-notebook-reading-title="" tabIndex={-1}>{item.title}</h2>
        <TagChipList tags={tags} />
        <div className={`journal-prose ${styles.prose}`}>
          {minimal ? paragraphParts.flatMap((part, index) => {
            const node = index % 2
              ? <span key={`b-${index}`} data-minimal-paragraph-break="">{part}</span>
              : <RenderedProseWithChecklist key={`p-${index}`} part={part} />;
            if (index === 0 && interleavedFirstPhoto) {
              return [node, <InlinePhotoFigure key={`photo-${interleavedFirstPhoto.id}`} photo={interleavedFirstPhoto} />];
            }
            return [node];
          }) : text}
        </div>
        {trailingPhotos.map(photo => <InlinePhotoFigure key={photo.id} photo={photo} />)}
        <div className={styles.paperFooterBar}>
          <p className={`hidden ${styles.readingNote}`} data-minimal-reading-note={minimal ? "" : undefined}>
            约 {characters} 字
            {timestamp && <> · {timeLabel} <time dateTime={timestamp.value}>{timestamp.label}</time></>}
          </p>
          <NotebookEntryActions
            item={item}
            tab={tab}
            day={day}
            minimal={minimal}
            copyText={
              item.kind === "entry" || body.trim().length > 0
                ? () => (item.title ? `${item.title}\n\n${body}` : body)
                : undefined
            }
          />
        </div>
        <NotebookPageTurns selectedId={item.id} previous={previous} next={next} />
      </article>
    </NotebookReaderMotion>
  );
}
