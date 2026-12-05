"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";

import { PaperFoldLoader } from "@/components/moments/paper-fold-loader";
import { SlidingTabs } from "@/components/moments/sliding-tabs";
import { isMotionEnabled } from "@/components/moments/spring";
import { RenderedProseWithChecklist } from "@/components/moments/stroke-checklist";
import moments from "@/components/moments/moments.module.css";
import { useIntentPrefetch } from "@/lib/client-prefetch";
import { formatDiaryDate, MOOD_OPTIONS, moodLabel } from "@/lib/entries";
import { solarTermOn } from "@/lib/solar-terms";
import { recallMinimalJournal, searchJournal } from "./actions";
import { emptySearch, recallOptions, type FoundEntry, type MemoryState, type SearchState } from "./revisit-types";
import styles from "./revisit.module.css";

export function RevisitBackLink() {
  const { linkPrefetchProps } = useIntentPrefetch();
  return <Link href="/timeline" {...linkPrefetchProps("/timeline")} className={styles.back} data-minimal-revisit-back="">
    ← 目录
  </Link>;
}

function EntryLink({ entry, minimal = false }: { entry: FoundEntry; minimal?: boolean }) {
  const mood = moodLabel(entry.mood);
  const { linkPrefetchProps } = useIntentPrefetch();
  const href = `/entries/${entry.id}`;
  return (
    <Link href={href} prefetch={false} {...linkPrefetchProps(href)} className={styles.entry} data-revisit-entry={minimal ? "" : undefined}>
      <span className={styles.meta} data-revisit-date={minimal ? "" : undefined}>
        <time dateTime={entry.date}>{formatDiaryDate(entry.date)}</time>
        {mood && <span>{" · "}{mood}</span>}
      </span>
      <strong>{entry.title}</strong>
      <span className={styles.excerpt} data-revisit-excerpt={minimal ? "" : undefined}>{entry.excerpt}</span>
      <span className={styles.read} data-revisit-read={minimal ? "" : undefined} aria-hidden="true">
        {minimal ? "阅读" : "阅读全文 →"}
      </span>
    </Link>
  );
}

function PageTurn({ state, turn, action, pending }: {
  state: SearchState; turn: "newer" | "older"; action: (form: FormData) => void; pending: boolean;
}) {
  const cursor = turn === "newer" ? state.entries[0] : state.entries[state.entries.length - 1];
  return (
    <form action={action}>
      <input type="hidden" name="turn" value={turn} />
      <input type="hidden" name="phrase" value={state.phrase} />
      <input type="hidden" name="mood" value={state.mood} />
      <input type="hidden" name="tag" value={state.tag} />
      <input type="hidden" name="cursorDate" value={cursor.date} />
      <input type="hidden" name="cursorId" value={cursor.id} />
      <button className={styles.textAction} disabled={pending}>{turn === "newer" ? "← 上一页" : "下一页 →"}</button>
    </form>
  );
}

function SearchPane({
  owner,
  minimal,
  availableTags,
  memoryPreview,
  initialSearch,
}: {
  owner: string;
  minimal: boolean;
  availableTags: string[];
  memoryPreview: MemoryState | null;
  initialSearch: SearchState;
}) {
  const [state, action, pending] = useActionState(searchJournal.bind(null, owner), initialSearch);
  const { linkPrefetchProps } = useIntentPrefetch();
  const [phrase, setPhrase] = useState(initialSearch.phrase);
  const [mood, setMood] = useState(initialSearch.mood);
  const [tag, setTag] = useState(initialSearch.tag);
  const output = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (state.phase === "results") output.current?.focus();
  }, [state]);

  return (
    <>
      <form ref={formRef} action={action} className={styles.search}>
        <input ref={tagInputRef} type="hidden" name="tag" value={tag} />
        <button ref={clearRef} name="turn" value="clear" type="submit" hidden tabIndex={-1} aria-hidden="true" />
        <label htmlFor="revisit-phrase" className={minimal ? "sr-only" : undefined}>关键词</label>
        <div className={styles.queryLine} data-revisit-query={minimal ? "" : undefined}>
          <input id="revisit-phrase" ref={input} name="phrase" type="search" maxLength={120}
            value={phrase} onChange={event => setPhrase(event.target.value)}
            autoComplete="off" placeholder="搜索标题或正文" enterKeyHint="search" />
          <button type="submit" disabled={pending} className={styles.primary}>
            {pending ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <PaperFoldLoader size={13} tone="onDark" />
                <span>查找中…</span>
              </span>
            ) : "查找"}
          </button>
        </div>
        <fieldset className={styles.moods} data-revisit-filter={minimal ? "" : undefined}>
          <legend className={minimal ? "sr-only" : undefined}>心情</legend>
          <div className={styles.options} data-revisit-options={minimal ? "" : undefined}>
            {[{ value: "", label: "全部" }, ...MOOD_OPTIONS].map(option => (
              <label key={option.value}>
                <input type="radio" name="mood" value={option.value}
                  checked={mood === String(option.value)} onChange={event => setMood(event.target.value)} />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {availableTags.length > 0 && (
          <div data-revisit-tag-filters="">
            {availableTags.map(item => (
              <button
                key={item}
                type="button"
                data-revisit-tag-chip=""
                aria-pressed={tag === item}
                onClick={() => {
                  const next = tag === item ? "" : item;
                  setTag(next);
                  if (tagInputRef.current) tagInputRef.current.value = next;
                  if (next || phrase.trim() || mood) {
                    formRef.current?.requestSubmit();
                  } else if (state.phase !== "idle" && clearRef.current) {
                    formRef.current?.requestSubmit(clearRef.current);
                  }
                }}
              >
                #{item}
              </button>
            ))}
          </div>
        )}
        {(phrase || mood || tag || state.phase !== "idle") && (
          <button name="turn" value="clear" type="submit" disabled={pending} className={styles.textAction}
            onClick={() => { setPhrase(""); setMood(""); setTag(""); input.current?.focus(); }}>
            清除查找
          </button>
        )}
      </form>
      {state.phase === "error" && <p className={styles.status} role="alert">{state.message}</p>}
      {state.phase === "results" && (
        <section className={styles.results} aria-labelledby="revisit-found" data-revisit-results={minimal ? "" : undefined}>
          <h2 id="revisit-found" ref={output} tabIndex={-1}>
            {state.entries.length ? `本页找到 ${state.entries.length} 篇` : state.message}
          </h2>
          {state.entries.length > 0 && (
            <ol key={minimal ? JSON.stringify([state.phrase, state.mood, state.tag, state.entries.map(entry => entry.id)]) : undefined}>
              {state.entries.map(entry => <li key={entry.id}><EntryLink entry={entry} minimal={minimal} /></li>)}
            </ol>
          )}
          {(state.hasNewer || state.hasOlder) && (
            <nav aria-label="查找结果翻页" className={styles.pager}>
              {state.hasNewer && <PageTurn state={state} action={action} turn="newer" pending={pending} />}
              {state.hasOlder && <PageTurn state={state} action={action} turn="older" pending={pending} />}
            </nav>
          )}
        </section>
      )}
      {memoryPreview?.entry && (
        <Link href={`/entries/${memoryPreview.entry.id}`} prefetch={false}
          {...linkPrefetchProps(`/entries/${memoryPreview.entry.id}`)} data-revisit-memory-preview="">
          <small>{memoryPreview.label} · {formatDiaryDate(memoryPreview.entry.date)}</small>
          <strong>{memoryPreview.entry.title}</strong>
          <span>{memoryPreview.entry.excerpt}</span>
        </Link>
      )}
    </>
  );
}

function setLocalDate(input: HTMLInputElement | null) {
  if (!input) return;
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  input.value = `${now.getFullYear()}-${month}-${day}`;
}

function MinimalMemoryPane({ owner }: { owner: string }) {
  const [state, action, pending] = useActionState(recallMinimalJournal.bind(null, owner), {});
  const { linkPrefetchProps } = useIntentPrefetch();
  const [choice, setChoice] = useState<(typeof recallOptions)[number]["value"]>("auto");
  const [coinDeg, setCoinDeg] = useState(0);
  const date = useRef<HTMLInputElement>(null);
  const recallInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const coinBtnRef = useRef<HTMLButtonElement>(null);
  const coinShadowRef = useRef<HTMLDivElement>(null);
  const { entry } = state;
  const mood = entry && moodLabel(entry.mood);
  const term = entry && solarTermOn(entry.date)?.name;

  function handleCoinToss() {
    if (pending) return;
    setChoice("random");
    if (recallInputRef.current) {
      recallInputRef.current.value = "random";
    }
    setLocalDate(date.current);

    const coin = coinBtnRef.current;
    const shadow = coinShadowRef.current;
    const nextDeg = coinDeg + 720 + 180;
    setCoinDeg(nextDeg);

    if (coin && isMotionEnabled() && typeof coin.animate === "function") {
      coin.animate(
        [
          { transform: `translateY(0) rotateY(${coinDeg}deg)` },
          { transform: `translateY(-54px) rotateY(${(coinDeg + nextDeg) / 2}deg)`, offset: 0.45 },
          { transform: `translateY(0) rotateY(${nextDeg}deg)`, offset: 0.85 },
          { transform: `translateY(-6px) rotateY(${nextDeg}deg)`, offset: 0.92 },
          { transform: `translateY(0) rotateY(${nextDeg}deg)` },
        ],
        { duration: 840, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "forwards" },
      );
      if (shadow && typeof shadow.animate === "function") {
        shadow.animate(
          [
            { transform: "scale(1)", opacity: 0.2 },
            { transform: "scale(0.45)", opacity: 0.06, offset: 0.45 },
            { transform: "scale(1)", opacity: 0.2, offset: 0.85 },
            { transform: "scale(1)", opacity: 0.2 },
          ],
          { duration: 840, fill: "forwards" },
        );
      }
    }

    formRef.current?.requestSubmit();
  }

  return (
    <div data-revisit-memory>
      <h2>翻一页旧日记</h2>
      <p>自动回望会依次查找往年今日、上月同日和最近一篇旧日记，也可以抛硬币随机拾遗。</p>

      <div className={moments.coinCard}>
        <div className={moments.coinStage}>
          <button
            ref={coinBtnRef}
            type="button"
            className={moments.coinBtn}
            aria-label="抛硬币随机拾遗一页旧日记"
            disabled={pending}
            onClick={handleCoinToss}
          >
            <span className={`${moments.coinFace} ${moments.coinFront}`}>
              <span className={moments.coinMainChar}>拾</span>
              <span className={moments.coinSubChar}>往日</span>
            </span>
            <span className={`${moments.coinFace} ${moments.coinBack}`}>
              <span className={moments.coinMainChar}>忆</span>
              <span className={moments.coinSubChar}>岁时</span>
            </span>
          </button>
          <div ref={coinShadowRef} className={moments.coinShadow} />
        </div>
        <div className={moments.coinInfo}>
          <div className={moments.coinTitle}>抛一枚硬币 · 随机拾遗</div>
          <p className={moments.coinDesc}>
            轻点这枚纪念币，随机为你翻出过去写下的一页记忆。
          </p>
        </div>
      </div>

      <form ref={formRef} action={action} onSubmit={() => setLocalDate(date.current)}>
        <input type="hidden" ref={date} name="today" />
        <input type="hidden" ref={recallInputRef} name="recall" value={choice} />
        <fieldset data-revisit-filter>
          <legend className="sr-only">回望日期</legend>
          <div className={styles.options} data-revisit-options>
            {recallOptions.map(option => (
              <label key={option.value}>
                <input
                  type="radio"
                  name="recall-choice"
                  value={option.value}
                  checked={choice === option.value}
                  onChange={() => {
                    setChoice(option.value);
                    if (recallInputRef.current) recallInputRef.current.value = option.value;
                  }}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" disabled={pending} className={styles.primary}>
          {pending ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <PaperFoldLoader size={13} tone="onDark" />
              <span>正在翻阅…</span>
            </span>
          ) : "翻开旧日记"}
        </button>
      </form>
      <p role="status" className={styles.status}>{entry ? `已找到 · ${state.label}` : state.message}</p>
      {entry && (
        <article aria-labelledby="revisit-memory-title" data-revisit-leaf data-minimal-reading>
          <div data-minimal-meta>
            <div>
              <time dateTime={entry.date}>{formatDiaryDate(entry.date)}</time>
              {mood && <span> · {mood}</span>}
              {term && <span> · {term}</span>}
            </div>
          </div>
          <h3 id="revisit-memory-title" data-notebook-reading-title>{entry.title}</h3>
          <div className="journal-prose">
            {(state.body ?? "").split(/(\r?\n(?:[^\S\r\n]*\r?\n)+)/).map((part, index) => index % 2
              ? <span key={index} data-minimal-paragraph-break="">{part}</span>
              : <RenderedProseWithChecklist key={index} part={part} />)}
          </div>
          <Link href={`/entries/${entry.id}`} prefetch={false} {...linkPrefetchProps(`/entries/${entry.id}`)}>阅读全文 →</Link>
        </article>
      )}
    </div>
  );
}

export function RevisitDesk({
  owner,
  availableTags = [],
  memoryPreview = null,
  initialSearch = emptySearch,
}: {
  owner: string;
  availableTags?: string[];
  memoryPreview?: MemoryState | null;
  initialSearch?: SearchState;
}) {
  const minimal = true;
  const [mode, setMode] = useState<"search" | "memory">("search");
  return (
    <div className={styles.sheet} data-revisit-sheet="">
      <SlidingTabs
        as="div"
        activeSelector="[aria-pressed='true']"
        dependency={mode}
        className={styles.modes}
        data-revisit-modes=""
        role="group"
        aria-label="翻阅方式"
      >
        <button type="button" aria-pressed={mode === "search"} aria-controls="revisit-search"
          onClick={() => setMode("search")}>搜索</button>
        <button type="button" aria-pressed={mode === "memory"} aria-controls="revisit-memory"
          onClick={() => setMode("memory")}>回顾</button>
      </SlidingTabs>
      <section id="revisit-search" hidden={mode !== "search"} aria-label="搜索">
        <SearchPane
          owner={owner}
          minimal={minimal}
          availableTags={availableTags}
          memoryPreview={memoryPreview}
          initialSearch={initialSearch}
        />
      </section>
      <section id="revisit-memory" hidden={mode !== "memory"} aria-label="回顾">
        <MinimalMemoryPane owner={owner} />
      </section>
    </div>
  );
}
