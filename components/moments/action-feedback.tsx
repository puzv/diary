"use client";

import { useEffect, useRef, useState } from "react";
import moments from "./moments.module.css";

const RING_CIRCUMFERENCE = 31.42;

export function DownloadRingLink({
  href,
  onDownload,
  label = "下载",
  doneLabel = "已导出",
}: {
  href: string;
  onDownload?: () => void;
  label?: string;
  doneLabel?: string;
}) {
  const [phase, setPhase] = useState<"idle" | "progress" | "done">("idle");
  const timerRef = useRef<number | null>(null);
  const resetRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (resetRef.current) window.clearTimeout(resetRef.current);
    };
  }, []);

  function handleClick() {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (resetRef.current) window.clearTimeout(resetRef.current);
    onDownload?.();
    setPhase("progress");
    timerRef.current = window.setTimeout(() => {
      setPhase("done");
      resetRef.current = window.setTimeout(() => setPhase("idle"), 2200);
    }, 520);
  }

  return (
    <a
      href={href}
      download
      data-moment-control=""
      className={phase === "done" ? `${moments.pillAction} ${moments.pillActionDone}` : moments.pillAction}
      onClick={handleClick}
    >
      {phase === "progress" ? (
        <svg className={moments.ringSvg} viewBox="0 0 14 14" aria-hidden="true">
          <circle className={moments.ringTrack} cx="7" cy="7" r="5" />
          <circle
            className={moments.ringProgress}
            cx="7"
            cy="7"
            r="5"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={0}
          />
        </svg>
      ) : phase === "done" ? (
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M2.5 7.5L5.5 10.5L11.5 3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M7 2.2V8.8M4.3 6.4L7 9.1L9.7 6.4M2.5 11.5H11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <span>{phase === "done" ? doneLabel : label}</span>
    </a>
  );
}

export function CopyMorphButton({
  getText,
  label = "复制全文",
  copiedLabel = "已复制",
}: {
  getText: () => string;
  label?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(getText());
      if (timerRef.current) window.clearTimeout(timerRef.current);
      setCopied(true);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard write may be declined by browser permission settings.
    }
  }

  return (
    <button
      type="button"
      data-moment-control=""
      className={copied ? `${moments.pillAction} ${moments.pillActionDone}` : moments.pillAction}
      onClick={() => void handleCopy()}
    >
      {copied ? (
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M2.5 7.5L5.5 10.5L11.5 3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <rect x="4.5" y="4.5" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
          <path d="M9.5 4.5V3.3C9.5 2.75 9.05 2.3 8.5 2.3H3.3C2.75 2.3 2.3 2.75 2.3 3.3V8.5C2.3 9.05 2.75 9.5 3.3 9.5H4.5" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      )}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}
