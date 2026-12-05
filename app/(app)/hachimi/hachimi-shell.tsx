"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { CHECKIN_CLAIMED_EVENT } from "@/components/companion/daily-supply-beacon";
import { convertStampToFishAction } from "@/lib/actions/companion";
import { useIntentPrefetch } from "@/lib/client-prefetch";
import type { CompanionSummary } from "@/lib/companion-data";
import styles from "./hachimi.module.css";

function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`;
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function HachimiShell({
  userId,
  initial,
}: {
  userId: string;
  initial: CompanionSummary;
}) {
  const { linkPrefetchProps } = useIntentPrefetch();
  const [stamps, setStamps] = useState(initial.stamps);
  const [fish, setFish] = useState(initial.fish);
  const [unopenedPacks, setUnopenedPacks] = useState(initial.unopenedPacks);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [bumpKey, setBumpKey] = useState(0);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchanging, setExchanging] = useState(false);
  const [exchangeError, setExchangeError] = useState("");
  const pendingReqIdRef = useRef<string | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const seenKey = `hachimi:checkin:${userId}`;
    const unseenKey = `hachimi:checkin-unseen:${userId}`;
    let shouldReveal = initial.newlyCheckedIn;

    try {
      localStorage.setItem(seenKey, initial.today);
      if (localStorage.getItem(unseenKey) === initial.today) {
        shouldReveal = true;
      }
      localStorage.removeItem(unseenKey);
    } catch {
      // Ignore storage access errors.
    }

    const reveal = () => {
      setNoticeOpen(true);
      setBumpKey(k => k + 1);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        setNoticeOpen(false);
      }, 2400);
    };

    if (shouldReveal) {
      reveal();
    }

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
  }, [initial.newlyCheckedIn, initial.today, userId]);

  async function handleConvert() {
    if (exchanging || stamps < 1) return;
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
      setStamps(result.stamps);
      setFish(result.fish);
      setUnopenedPacks(result.unopenedPacks);
      setBumpKey(k => k + 1);
      setExchangeOpen(false);
    } catch {
      setExchangeError("网络波动，再点一次会自动沿用原凭据完成兑换。");
    } finally {
      setExchanging(false);
    }
  }

  return (
    <main className={styles.shell} data-lit-scope="">
      {/* Ephemeral Check-in Notification (appears briefly then animates out) */}
      <div
        className={styles.checkinWrap}
        data-state={noticeOpen ? "visible" : "hidden"}
        role="status"
        aria-live="polite"
      >
        <div className={styles.checkinBanner}>
          <span>✓ 今日（{initial.today}）伴读补给到账：+1 🐾 印章 · +10 🐟 小鱼干</span>
          <span>即将自动收起</span>
        </div>
      </div>

      {/* Top Currency HUD Bar */}
      <div className={styles.hudBar}>
        <Link href="/timeline" {...linkPrefetchProps("/timeline")} className={styles.backChip}>
          ← 切回「今日」写日记
        </Link>

        <div className={styles.currencyGroup}>
          <div className={styles.currencyPill} title="猫猫印章（7枚可换猫猫包）">
            <span aria-hidden="true">🐾</span>
            <span key={`s-${bumpKey}`} className={`${styles.stampsVal} ${bumpKey > 0 ? styles.bump : ""}`}>
              {stamps}
            </span>
          </div>

          <div className={styles.currencyPill} title="小鱼干">
            <span aria-hidden="true">🐟</span>
            <span key={`f-${bumpKey}`} className={`${styles.fishVal} ${bumpKey > 0 ? styles.bump : ""}`}>
              {fish}
            </span>
            <button
              type="button"
              className={styles.exchangeToggle}
              aria-expanded={exchangeOpen}
              aria-label="用印章兑换小鱼干"
              onClick={() => {
                setExchangeError("");
                setExchangeOpen(v => !v);
              }}
            >
              +
            </button>
          </div>

          <div className={styles.currencyPill} title="待拆猫猫包">
            <span aria-hidden="true">🎁</span>
            <span className={styles.packsVal}>{unopenedPacks}</span>
          </div>

          {exchangeOpen && (
            <div className={styles.exchangePopover} role="dialog" aria-label="印章兑换小鱼干">
              <div className={styles.exchangeTitle}>印章兑换小鱼干（单向）</div>
              <div className={styles.exchangeDesc}>
                每 1 枚猫猫印章可兑换 10 条小鱼干，按单次请求凭据幂等落库。
              </div>
              {exchangeError && <p className={styles.exchangeError} role="alert">{exchangeError}</p>}
              <div className={styles.exchangeActions}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setExchangeOpen(false)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className={styles.confirmBtn}
                  disabled={exchanging || stamps < 1}
                  onClick={() => void handleConvert()}
                >
                  {exchanging ? "兑换中…" : "1 🐾 → 10 🐟"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Step 2 Nook Canvas Slot */}
      <section className={styles.nookCanvasSlot} data-lit-card="" aria-label="手账风书房小窝画布区">
        <span className={styles.nookIcon} aria-hidden="true">🏡</span>
        <h1 className={styles.nookTitle}>手账风书房小窝画布区</h1>
        <p className={styles.nookHint}>
          第 1 步已把顶栏货币栏、后台签到与账本数据接通；第 2 步将直接在这块画布里铺入纯空书房，并划定区域自由拖拽摆放家具。
        </p>
      </section>
    </main>
  );
}
