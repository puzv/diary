"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

import { useIntentPrefetch } from "@/lib/client-prefetch";
import styles from "./mobile-journal-month.module.css";

function localDay() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

function subscribeToDay(update: () => void) {
  let timer: number;
  function nextMidnight() {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 100);
    timer = window.setTimeout(() => { update(); nextMidnight(); }, midnight.getTime() - Date.now());
  }
  nextMidnight();
  window.addEventListener("focus", update);
  return () => { window.clearTimeout(timer); window.removeEventListener("focus", update); };
}

type Props = {
  days: Record<string, number>;
  initialDay: string;
  latest?: { id: string; title: string };
  onOpenMonth: (button: HTMLElement, month: string) => void;
};

export function MobileJournalMonth({ days, initialDay, latest, onOpenMonth }: Props) {
  const { linkPrefetchProps } = useIntentPrefetch();
  const today = useSyncExternalStore(subscribeToDay, localDay, () => initialDay);
  const month = today.slice(0, 7);
  const end = new Date(month + "-01T00:00:00Z");
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  const dates = Array.from({ length: end.getUTCDate() }, (_, index) => {
    const date = month + "-" + String(index + 1).padStart(2, "0");
    return { date, count: days[date] ?? 0 };
  });
  const recorded = dates.filter(day => day.count > 0).length;
  const entries = dates.reduce((sum, day) => sum + day.count, 0);

  return (
    <section className={styles.overview} data-mobile-journal="" data-minimal-mobile-overview="" aria-labelledby="mobile-journal-title">
      <header className={styles.masthead}>
        <h1 id="mobile-journal-title">我的日记</h1>
      </header>
      <p data-minimal-overview-stats="">
        本月已记录 {recorded} 天 · {entries} 篇日记
      </p>
      <div data-minimal-overview-cta="">
        <Link className="button-primary" href="/entries/new" {...linkPrefetchProps("/entries/new")} transitionTypes={["write-journal"]}>
          {latest ? "写今天" : "写下第一篇"}
        </Link>
      </div>
      <div data-minimal-overview-links="">
        <button data-day-control="" type="button" aria-haspopup="dialog" onClick={event => onOpenMonth(event.currentTarget, month)}>
          按月翻阅
        </button>
        <Link href="/revisit" {...linkPrefetchProps("/revisit")}>寻笺与回望</Link>
      </div>
    </section>
  );
}
