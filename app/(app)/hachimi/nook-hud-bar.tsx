"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { CHECKIN_CLAIMED_EVENT } from "@/components/companion/daily-supply-beacon";
import { useEdition } from "@/components/edition/edition";
import { convertStampToFishAction } from "@/lib/actions/companion";
import { clearClientPrefetchCache, useIntentPrefetch } from "@/lib/client-prefetch";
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
      showToast("🧪 沙盒：已用 1 🐾 兑换 +10 🐟 小鱼干（不写库）", "ok");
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
      showToast("已用 1 🐾 兑换 +10 🐟 小鱼干", "ok");
    } catch {
      setExchangeError("网络异常，请重试兑换。");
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
          <span>✓ 今日（{today}）伴读补给到账：+1 🐾 印章 · +10 🐟 小鱼干</span>
          <span>即将自动收起</span>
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
          ← 写日记
        </Link>

        <div className={styles.currencyGroup}>
          <div className={styles.currencyPill} title="猫猫印章">
            <span>🐾</span>
            <span key={`stamps-${bumpKey}`} className={`${styles.stampsVal} ${bumpKey > 0 ? styles.bump : ""}`}>
              {stamps}
            </span>
          </div>

          <div className={styles.currencyPill} title="小鱼干">
            <span>🐟</span>
            <span key={`fish-${bumpKey}`} className={`${styles.fishVal} ${bumpKey > 0 ? styles.bump : ""}`}>
              {fish}
            </span>
            <button
              type="button"
              className={styles.exchangeToggle}
              aria-expanded={exchangeOpen}
              aria-label="兑换小鱼干（1 枚猫猫印章换 10 条小鱼干）"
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
            title="未拆猫咪卡包（前往猫包与猫册查看）"
            onClick={onSelectPacksTab}
          >
            <span>🎁</span>
            <span className={styles.packsVal}>{unopenedPacks}</span>
          </button>

          {exchangeOpen ? (
            <div className={styles.exchangePopover} role="dialog" aria-label="印章兑换小鱼干">
              <div className={styles.exchangeTitle}>1 🐾 印章 → 10 🐟 小鱼干</div>
              <div className={styles.exchangeDesc}>单向兑换，小鱼干可用于在家具铺解锁新墙纸、地板与猫窝家具。</div>
              {exchangeError ? <p className={styles.exchangeError}>{exchangeError}</p> : null}
              <div className={styles.exchangeActions}>
                <button type="button" className={styles.cancelBtn} onClick={() => setExchangeOpen(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className={styles.confirmBtn}
                  disabled={exchanging || stamps < 1}
                  onClick={handleConvert}
                >
                  {exchanging ? "兑换中..." : stamps < 1 ? "印章不足" : "确认兑换"}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
