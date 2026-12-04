"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useIdleRoutePrefetch, useIntentPrefetch } from "@/lib/client-prefetch";
import { SlidingTabs } from "@/components/moments/sliding-tabs";
import { dateParts, formatDiaryDate, moodLabel } from "@/lib/entries";
import type { NotebookData, NotebookItem, NotebookTab } from "@/lib/notebook-types";
import { MobileJournalMonth } from "./mobile-journal-month";
import { NotebookAction } from "./notebook-actions";
import { NotebookCalendar, monthLabel } from "./notebook-calendar";
import { NotebookEmpty } from "./notebook-empty";
import { timelineHref } from "./notebook-links";
import styles from "./notebook.module.css";

const labels = { all: "全部", drafts: "草稿", favorites: "收藏", trash: "回收站" };
const tabs = ["all", "drafts", "favorites"] as const;
const desktopQuery = "(min-width: 760px)";

type IndexRow = Pick<NotebookItem, "id" | "kind" | "entryId" | "date" | "title" | "mood" | "tags" | "photoCount" | "favorite">;
type DirectoryProps = Pick<NotebookData, "counts" | "resume" | "days"> & {
  tab: NotebookTab; day: string; initialDay: string; selectedId: string; mobileReading: boolean; rows: IndexRow[];
};

function rowCaption(tab: NotebookTab, item: IndexRow, minimal = false) {
  if (tab === "trash") return item.kind === "draft" ? "草稿" : "日记";
  if (tab === "drafts") {
    if (!minimal) return item.entryId ? "修改草稿" : "未收进日记";
    const meta = moodLabel(item.mood) || (item.tags[0] ? `#${item.tags[0]}` : null);
    return [item.entryId ? "改稿" : null, meta, item.photoCount > 0 ? "图" : null].filter(Boolean).join(" · ") || "草稿";
  }
  if (minimal) {
    const primary = moodLabel(item.mood) || (item.tags[0] ? `#${item.tags[0]}` : null);
    return [primary, item.photoCount > 0 ? "图" : null].filter(Boolean).join(" · ") || null;
  }
  return moodLabel(item.mood);
}

function groupMonths(rows: IndexRow[]) {
  const groups: { month: string; items: IndexRow[] }[] = [];
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    const last = groups.at(-1);
    if (last?.month === month) last.items.push(row);
    else groups.push({ month, items: [row] });
  }
  return groups;
}

function rowLink(panel: HTMLElement | null, id: string) {
  return panel?.querySelector<HTMLAnchorElement>(`[data-entry="${CSS.escape(id)}"]`);
}

export function NotebookDirectory({ tab, day, initialDay, rows, counts, resume, days, selectedId, mobileReading }: DirectoryProps) {
  const minimal = true;
  const shanjian = false;
  const visibleCount = day ? rows.length : counts[tab];
  const [month, setMonth] = useState("");
  const panel = useRef<HTMLElement>(null);
  const openMonthButton = useRef<HTMLElement | null>(null);
  const readingRef = useRef(mobileReading);
  const openedFromLatest = useRef(false);
  const previousEntry = useRef(selectedId);
  const previousDay = useRef(day);
  const { linkPrefetchProps } = useIntentPrefetch();
  const idleRowTargets = rows
    .filter(row => row.id !== selectedId)
    .slice(0, 2)
    .map(row => timelineHref(tab, row.id, day));
  useIdleRoutePrefetch([
    tab !== "all" ? timelineHref("all") : null,
    tab !== "drafts" ? timelineHref("drafts") : null,
    tab !== "favorites" ? timelineHref("favorites") : null,
    ...idleRowTargets,
  ]);

  useLayoutEffect(() => {
    if (!matchMedia(desktopQuery).matches) return;
    const journal = panel.current?.closest("[data-desktop-journal]");
    journal?.querySelector("[data-journal-reader]")?.scrollTo({ top: 0, behavior: "instant" });
    rowLink(panel.current, selectedId)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }, [day, selectedId, tab]);

  useEffect(() => {
    if (previousDay.current === day) return;
    previousDay.current = day;
    // Filtering replaces the calendar button with a link to clear the filter.
    if (document.activeElement === document.body || panel.current?.contains(document.activeElement)) {
      const controls = panel.current?.querySelectorAll<HTMLElement>("[data-day-control]");
      const control = Array.from(controls ?? []).find(node => node.getClientRects().length) ?? controls?.[0];
      control?.focus({ preventScroll: true });
    }
  }, [day]);

  useEffect(() => {
    if (mobileReading) previousEntry.current = selectedId;
    if (readingRef.current === mobileReading) return;
    readingRef.current = mobileReading;
    if (!matchMedia("(max-width: 759.98px)").matches) return;
    const latest = openedFromLatest.current && !mobileReading
      ? panel.current?.querySelector<HTMLElement>(`[data-mobile-latest="${CSS.escape(previousEntry.current)}"]`)
      : null;
    const next = mobileReading ? document.querySelector<HTMLElement>("[data-notebook-back]")
      : latest
        ?? panel.current?.querySelector<HTMLElement>(`[data-entry="${CSS.escape(previousEntry.current)}"]`)
        ?? panel.current?.querySelector<HTMLElement>("[data-notebook-tab][aria-current=page]");
    next?.focus({ preventScroll: true });
    if (mobileReading) window.scrollTo({ top: 0, behavior: "instant" });
    else next?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [mobileReading, selectedId]);

  function openMonth(button: HTMLElement, value?: string) {
    openMonthButton.current = button;
    const now = new Date();
    const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    setMonth(value || day.slice(0, 7) || rows.find(row => row.id === selectedId)?.date.slice(0, 7) || current);
  }

  function closeMonth() {
    setMonth("");
    const previous = openMonthButton.current;
    if (previous?.isConnected) previous.focus({ preventScroll: true });
  }

  function renderRow(item: IndexRow) {
    const caption = rowCaption(tab, item, minimal);
    const mood = minimal && moodLabel(item.mood);
    const separateMood = mood && mood !== caption;
    const href = timelineHref(tab, item.id, day);
    return (
      <li key={item.kind + item.id}>
        <Link className={styles.row} href={href} prefetch={false} scroll={false}
          {...linkPrefetchProps(href)}
          transitionTypes={minimal && item.id !== selectedId ? ["minimal-read"] : undefined}
          aria-current={item.id === selectedId ? "page" : undefined} data-entry={item.id}>
          {item.date ? <time dateTime={item.date} aria-label={formatDiaryDate(item.date)}>{minimal ? item.date.slice(-2) : dateParts(item.date).day}</time> : <span aria-label="日期待填">—</span>}
          <span className={styles.rowCopy} data-minimal-row-copy={minimal ? "" : undefined}>
            <span>{item.title}</span>
            {separateMood && <small data-minimal-desktop-only="">{mood}</small>}
            {caption && <small data-minimal-mobile-only={separateMood ? "" : undefined}>{caption}</small>}
          </span>
          {!minimal && item.favorite && <i className={styles.ribbon} role="img" aria-label="已收藏" />}
        </Link>
      </li>
    );
  }

  return (
    <aside ref={panel} className={styles.index} data-journal-directory aria-label="日记目录"
      onClickCapture={event => {
        if (event.target instanceof Element && event.target.closest("a")) {
          openedFromLatest.current = Boolean(event.target.closest("[data-mobile-latest]"));
        }
      }}>
      {tab !== "trash" && !day && !mobileReading && (
        <MobileJournalMonth initialDay={initialDay} days={days} hasEntries={counts.all > 0} onOpenMonth={openMonth} />
      )}
      <header className={styles.indexHead} id="notebook-index-title" tabIndex={-1} data-minimal-index-head={minimal ? "" : undefined}>
        {shanjian ? (
          <>
            <h2>目录</h2>
            <span className={styles.mobileCount}>{visibleCount} 篇</span>
            <div className={styles.shanjianTools}>
              <Link href="/revisit">搜索</Link>
              {tab === "all" && !day && (
                <button data-day-control="" type="button" aria-haspopup="dialog" onClick={event => openMonth(event.currentTarget)}>
                  按月
                </button>
              )}
            </div>
          </>
        ) : minimal ? (
          <>
            <h2>
              <span data-minimal-desktop-only="">目录</span>
              <span data-minimal-mobile-only="">日记</span>
            </h2>
            <span data-minimal-desktop-only="">{visibleCount} 篇</span>
          </>
        ) : (
          <><h2>日记目录</h2><span>{visibleCount} 篇</span></>
        )}
      </header>
      <SlidingTabs as="nav" activeSelector="[aria-current='page']" dependency={tab} className={styles.tabs} aria-label="浏览范围" data-minimal-tabs={minimal ? "" : undefined}>
        {tabs.map(key => {
          const href = timelineHref(key);
          return (
            <Link key={key} href={href} scroll={false} prefetch={false} data-notebook-tab={key}
              {...linkPrefetchProps(href)}
              transitionTypes={minimal ? ["minimal-read"] : undefined}
              aria-current={key === tab ? "page" : undefined}>
              {labels[key]}
              {(!shanjian || (key === "drafts" && counts.drafts > 0)) && <small>{counts[key]}</small>}
            </Link>
          );
        })}
      </SlidingTabs>
      {minimal && (
        <div data-minimal-directory-tools="" data-minimal-desktop-only="">
          <Link href="/revisit" {...linkPrefetchProps("/revisit")}>搜索与回顾</Link>
          {tab === "all" && (
            <button data-day-control={day ? undefined : ""} type="button" aria-haspopup="dialog"
              onClick={event => openMonth(event.currentTarget)}>按月翻阅</button>
          )}
        </div>
      )}
      {(!minimal || tab === "trash" || Boolean(day)) && (
        <Link className={styles.revisit} href="/revisit"
          {...linkPrefetchProps("/revisit")}
          data-minimal-mobile-only={minimal ? "" : undefined}
          data-shanjian-mobile-only={shanjian ? "" : undefined}>搜索与回顾 <span aria-hidden="true">↗</span></Link>
      )}
      {tab === "all" && !day && resume && (
        <Link className={styles.resume} href={`/entries/new?draft=${resume.id}`} prefetch transitionTypes={["write-journal"]}
          data-minimal-resume={minimal ? "" : undefined}>
          <small>
            <span>继续上次草稿</span>
            <span aria-hidden="true">↗</span>
          </small>
          <strong>{resume.title}</strong>
          <span>{resume.excerpt || "继续写这份草稿"}</span>
        </Link>
      )}
      <div className={styles.indexContent} data-minimal-index-content={minimal ? "" : undefined}>
        {(tab === "all" || rows.length > 0) && (
          <div className={styles.listTools}
            data-minimal-mobile-only={minimal && tab !== "trash" && !day ? "" : undefined}
            data-shanjian-quiet-tools={shanjian && tab !== "trash" && !day ? "" : undefined}>
            <span>{tab === "all" ? (day ? formatDiaryDate(day) : "最近在前") : tab === "drafts" ? "最近修改在前" : tab === "favorites" ? `共 ${rows.length} 篇收藏` : labels[tab]}</span>
            {tab === "all" && (day ? <Link data-day-control="" href="/timeline" scroll={false}
              transitionTypes={minimal ? ["minimal-read"] : undefined}>看全部</Link> :
              <button data-day-control="" type="button" onClick={event => openMonth(event.currentTarget)}>按月翻阅</button>)}
            {tab === "trash" && counts.trash > 0 && (
              <NotebookAction holdConfirm target={{ mutation: { operation: "empty", kind: "entry", id: "" },
                destination: timelineHref("trash"), focus: "tab" }}>
                长按清空回收站
              </NotebookAction>
            )}
          </div>
        )}
        {rows.length ? (
          tab === "all" || tab === "favorites" ? (
            <ol>
              {groupMonths(rows).map(group => (
                <li key={group.month} className={styles.monthGroup}>
                  {group.month && <h3 className={styles.month} data-minimal-month={minimal ? "" : undefined}>{tab === "all"
                    ? <button type="button" aria-label={"翻阅" + monthLabel(group.month)} onClick={event => openMonth(event.currentTarget, group.month)}>{monthLabel(group.month)}</button>
                    : monthLabel(group.month)}</h3>}
                  <ol>{group.items.map(renderRow)}</ol>
                </li>
              ))}
            </ol>
          ) : <ol>{rows.map(renderRow)}</ol>
        ) : <div className={styles.mobileEmpty}><NotebookEmpty tab={tab} day={day} /></div>}
      </div>
      <footer className={styles.indexFoot} data-minimal-index-foot={minimal ? "" : undefined}>
        <Link href={timelineHref("trash")} scroll={false} prefetch={false} data-notebook-tab="trash"
          {...linkPrefetchProps(timelineHref("trash"))}
          transitionTypes={minimal ? ["minimal-read"] : undefined}
          aria-current={tab === "trash" ? "page" : undefined}>
          {shanjian ? (counts.trash > 0 ? `回收站 · ${counts.trash}` : "回收站") : `回收站 · ${counts.trash}`}
        </Link>
        {minimal && <Link href="/account" {...linkPrefetchProps("/account")}>账号与备份</Link>}
      </footer>
      {month && <NotebookCalendar initialMonth={month} days={days} onClose={closeMonth}
        selectedDay={minimal ? day || rows.find(row => row.id === selectedId)?.date : undefined} />}
    </aside>
  );
}
