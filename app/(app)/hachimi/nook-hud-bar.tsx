"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { CHECKIN_CLAIMED_EVENT } from "@/components/companion/daily-supply-beacon";
import { useEdition } from "@/components/edition/edition";
import { convertStampToFishAction } from "@/lib/actions/companion";
import { clearClientPrefetchCache, useIntentPrefetch } from "@/lib/client-prefetch";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import styles from "./hachimi.module.css";
import { newRequestId } from "./use-nook-drag";

type NookHudBarProps = {
  userId: string;
  today: string;
  newlyCheckedIn: boolean;
  stamps: number;
  fish: number;
  unopenedPacks: number;
  bumpKey: number;
  sandboxMode?: boolean;
  onBump: () => void;
  onSelectPacksTab: () => void;
  onConverted: (res: { stamps: number; fish: number; unopenedPacks: number }) => void;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
};

export function NookHudBar({
  userId,
  today,
  newlyCheckedIn,
  stamps,
  fish,
  unopenedPacks,
  bumpKey,
  sandboxMode = false,
  onBump,
  onSelectPacksTab,
  onConverted,
  showToast,
}: NookHudBarProps) {
  const { linkPrefetchProps } = useIntentPrefetch();
  const { setEdition } = useEdition();

  const [noticeOpen, setNoticeOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchanging, setExchanging] = useState(false);
  const [exchangeError, setExchangeError] = useState("");
  const pendingReqIdRef = useRef<string | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  // Ephemeral check-in toast listener
  useEffect(() => {
    const seenKey = `hachimi:checkin:${userId}`;
    const unseenKey = `hachimi:checkin-unseen:${userId}`;
    let shouldReveal = newlyCheckedIn;

    try {
      localStorage.setItem(seenKey, today);
      if (localStorage.getItem(unseenKey) === today) {
        shouldReveal = true;
      }
      localStorage.removeItem(unseenKey);
    } catch {
      // Ignore storage access errors.
    }

    const reveal = () => {
      setNoticeOpen(true);
      onBump();
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        setNoticeOpen(false);
      }, 2400);
    };

    if (shouldReveal) reveal();

    const onClaimed = () => {
      try {
        localStorage.removeItem(unseenKey);
      } catch {
        // Ignore storage errors.
      }
      reveal();
    };

    window.addEventListener(CHECKIN_CLAIMED_EVENT, onClaimed);
    return () => {
      window.removeEventListener(CHECKIN_CLAIMED_EVENT, onClaimed);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [newlyCheckedIn, today, userId, onBump]);

  async function handleConvert() {
    if (exchanging || stamps < 1) return;
    if (sandboxMode) {
      onConverted({
        stamps: stamps - 1,
        fish: fish + 10,
        unopenedPacks,
      });
      setExchangeOpen(false);
      showToast(HACHIMI_STUDY_UI_COPY.hud.exchangeSandboxToast, "ok");
      return;
    }
    setExchanging(true);
    setExchangeError("");
    const requestId = pendingReqIdRef.current ?? newRequestId();
    pendingReqIdRef.current = requestId;

    try {
      const result = await convertStampToFishAction(requestId);
      if (!result.ok) {
        setExchangeError(result.message);
        return;
      }
      pendingReqIdRef.current = null;
      clearClientPrefetchCache();
      onConverted({
        stamps: result.stamps,
        fish: result.fish,
        unopenedPacks: result.unopenedPacks,
      });
      setExchangeOpen(false);
      showToast(HACHIMI_STUDY_UI_COPY.hud.exchangeSuccessToast, "ok");
    } catch {
      setExchangeError(HACHIMI_STUDY_UI_COPY.hud.exchangeNetworkError);
    } finally {
      setExchanging(false);
    }
  }

  return (
    <>
      {/* Ephemeral Check-in Notification */}
      <div
        className={styles.checkinWrap}
        data-state={noticeOpen ? "visible" : "hidden"}
        role="status"
        aria-live="polite"
      >
        <div className={styles.checkinBanner}>
          <span>{HACHIMI_STUDY_UI_COPY.hud.formatCheckinBanner(today)}</span>
          <span>{HACHIMI_STUDY_UI_COPY.hud.checkinAutoHide}</span>
        </div>
      </div>

      {/* Top Currency HUD Bar */}
      <div className={styles.hudBar}>
        <Link
          href="/entries/new"
          {...linkPrefetchProps("/entries/new")}
          transitionTypes={["write-journal"]}
          className={styles.writeLink}
          onClick={() => setEdition("minimal")}
        >
          {HACHIMI_STUDY_UI_COPY.hud.writeDiaryLink}
        </Link>

        <div className={styles.currencyGroup}>
          <div className={styles.currencyPill} title={HACHIMI_STUDY_UI_COPY.hud.stampsTitle}>
            <span>🐾</span>
            <span key={`stamps-${bumpKey}`} className={`${styles.stampsVal} ${bumpKey > 0 ? styles.bump : ""}`}>
              {stamps}
            </span>
          </div>

          <div className={styles.currencyPill} title={HACHIMI_STUDY_UI_COPY.hud.fishTitle}>
            <span>🐟</span>
            <span key={`fish-${bumpKey}`} className={`${styles.fishVal} ${bumpKey > 0 ? styles.bump : ""}`}>
              {fish}
            </span>
            <button
              type="button"
              className={styles.exchangeToggle}
              aria-expanded={exchangeOpen}
              aria-label={HACHIMI_STUDY_UI_COPY.hud.exchangeAriaLabel}
              onClick={() => {
                setExchangeError("");
                setExchangeOpen((prev) => !prev);
              }}
            >
              +
            </button>
          </div>

          <button
            type="button"
            className={`${styles.currencyPill} ${styles.packPillBtn}`}
            title={HACHIMI_STUDY_UI_COPY.hud.packsTitle}
            onClick={onSelectPacksTab}
          >
            <span>🎁</span>
            <span className={styles.packsVal}>{unopenedPacks}</span>
          </button>

          {exchangeOpen ? (
            <div
              className={styles.exchangePopover}
              role="dialog"
              aria-label={HACHIMI_STUDY_UI_COPY.hud.exchangeDialogLabel}
            >
              <div className={styles.exchangeTitle}>{HACHIMI_STUDY_UI_COPY.hud.exchangeTitle}</div>
              <div className={styles.exchangeDesc}>{HACHIMI_STUDY_UI_COPY.hud.exchangeDesc}</div>
              {exchangeError ? <p className={styles.exchangeError}>{exchangeError}</p> : null}
              <div className={styles.exchangeActions}>
                <button type="button" className={styles.cancelBtn} onClick={() => setExchangeOpen(false)}>
                  {HACHIMI_STUDY_UI_COPY.hud.exchangeCancel}
                </button>
                <button
                  type="button"
                  className={styles.confirmBtn}
                  disabled={exchanging || stamps < 1}
                  onClick={handleConvert}
                >
                  {exchanging
                    ? HACHIMI_STUDY_UI_COPY.hud.exchangeBusy
                    : stamps < 1
                      ? HACHIMI_STUDY_UI_COPY.hud.exchangeInsufficient
                      : HACHIMI_STUDY_UI_COPY.hud.exchangeConfirm}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
