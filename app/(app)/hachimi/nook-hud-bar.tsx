"use client";

import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";

import { CHECKIN_CLAIMED_EVENT } from "@/components/companion/daily-supply-beacon";
import { useEdition } from "@/components/edition/edition";
import { isMotionEnabled } from "@/components/moments/spring";
import { convertStampToFishAction } from "@/lib/actions/companion";
import { clearClientPrefetchCache, useIntentPrefetch } from "@/lib/client-prefetch";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import { MAX_STUDY_CATS } from "@/lib/nook-catalog";
import { IS_DEV_SANDBOX_AVAILABLE } from "./dev-sandbox";
import styles from "./hachimi.module.css";
import {
  NookIcon,
  OdometerNumber,
  SceneRockerSwitch,
  cleanCopy,
} from "./nook-moments";
import type { HachimiScene } from "./nook-workbench";
import { newRequestId } from "./use-nook-drag";

export type NookHudBarProps = {
  userId: string;
  today: string;
  newlyCheckedIn: boolean;
  scene: HachimiScene;
  studyCatCount: number;
  cafeJarFish: number;
  stamps: number;
  fish: number;
  unopenedPacks: number;
  sandboxMode: boolean;
  mobileImmersive?: boolean;
  desktopCuriosOpen?: boolean;
  onToggleDesktopCurios?: () => void;
  onSwitchScene: (next: HachimiScene) => void;
  onOpenCompendium: () => void;
  onEnterSandbox: () => void;
  onExitSandbox: () => void;
  onBoostSandbox: () => void;
  onResetSandboxCooldowns: () => void;
  onConverted: (res: { stamps: number; fish: number; unopenedPacks: number }) => void;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
};

export function NookHudBar({
  userId,
  today,
  newlyCheckedIn,
  scene,
  studyCatCount,
  cafeJarFish,
  stamps,
  fish,
  unopenedPacks,
  sandboxMode,
  mobileImmersive = false,
  desktopCuriosOpen = true,
  onToggleDesktopCurios,
  onSwitchScene,
  onOpenCompendium,
  onEnterSandbox,
  onExitSandbox,
  onBoostSandbox,
  onResetSandboxCooldowns,
  onConverted,
  showToast,
}: NookHudBarProps) {
  const { setEdition, theme, toggleTheme } = useEdition();
  const { linkPrefetchProps } = useIntentPrefetch();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [sandboxMenuOpen, setSandboxMenuOpen] = useState(false);
  const [exchanging, setExchanging] = useState(false);
  const [exchangeError, setExchangeError] = useState("");
  const [stampDelta, setStampDelta] = useState<{ key: number; diff: number } | null>(null);
  const [fishDelta, setFishDelta] = useState<{ key: number; diff: number } | null>(null);
  const [packDelta, setPackDelta] = useState<{ key: number; diff: number } | null>(null);
  const pendingReqIdRef = useRef<string | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const deltaSeqRef = useRef(0);
  const prevCurrenciesRef = useRef({ stamps, fish, unopenedPacks });
  const deltaTimersRef = useRef<{
    stamp: number | null;
    fish: number | null;
    pack: number | null;
  }>({ stamp: null, fish: null, pack: null });

  useEffect(() => {
    const timers = deltaTimersRef.current;
    return () => {
      if (timers.stamp) window.clearTimeout(timers.stamp);
      if (timers.fish) window.clearTimeout(timers.fish);
      if (timers.pack) window.clearTimeout(timers.pack);
    };
  }, []);

  useEffect(() => {
    const prev = prevCurrenciesRef.current;
    const dStamps = stamps - prev.stamps;
    const dFish = fish - prev.fish;
    const dPacks = unopenedPacks - prev.unopenedPacks;
    prevCurrenciesRef.current = { stamps, fish, unopenedPacks };

    if (!isMotionEnabled()) return;
    const timers = deltaTimersRef.current;

    if (dStamps !== 0) {
      const key = ++deltaSeqRef.current;
      setStampDelta({ key, diff: dStamps });
      if (timers.stamp) window.clearTimeout(timers.stamp);
      timers.stamp = window.setTimeout(() => {
        setStampDelta((cur) => (cur?.key === key ? null : cur));
      }, 860);
    }

    if (dFish !== 0) {
      const key = ++deltaSeqRef.current;
      setFishDelta({ key, diff: dFish });
      if (timers.fish) window.clearTimeout(timers.fish);
      timers.fish = window.setTimeout(() => {
        setFishDelta((cur) => (cur?.key === key ? null : cur));
      }, 940);
    }

    if (dPacks !== 0) {
      const key = ++deltaSeqRef.current;
      setPackDelta({ key, diff: dPacks });
      if (timers.pack) window.clearTimeout(timers.pack);
      timers.pack = window.setTimeout(() => {
        setPackDelta((cur) => (cur?.key === key ? null : cur));
      }, 860);
    }
  }, [fish, stamps, unopenedPacks]);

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
  }, [newlyCheckedIn, today, userId]);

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

  const hudCopy = HACHIMI_STUDY_UI_COPY.hud;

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
          <span>{cleanCopy(hudCopy.formatCheckinBanner(today))}</span>
          <span>{hudCopy.checkinAutoHide}</span>
        </div>
      </div>

      {/* Minimalist Gallery Eyebrow Header: 3D Rocker Switch + Odometer Ledger */}
      <header
        className={styles.galleryHeader}
        data-mobile-immersive={mobileImmersive ? "true" : "false"}
      >
        <div className={styles.galleryHeaderLeft}>
          {mobileImmersive ? (
            <Link
              href="/timeline"
              {...linkPrefetchProps("/timeline")}
              className={styles.mobileDiaryBackPill}
              onClick={() => setEdition("minimal")}
              aria-label="返回今日日记"
            >
              <NookIcon name="chevronLeft" size={13} />
              <span>日记</span>
            </Link>
          ) : null}

          <div className={styles.desktopSceneRockerWrap}>
            <SceneRockerSwitch
              scene={scene}
              studyLabel={`书房 ${studyCatCount}/${MAX_STUDY_CATS}`}
              cafeLabel="街角猫咖"
              cafeJarFish={cafeJarFish}
              onChange={onSwitchScene}
            />
          </div>

          {mobileImmersive ? (
            <div className={styles.mobileScenePillSwitch} role="group" aria-label="切换伴读书房与街角猫咖">
              <button
                type="button"
                className={styles.mobileScenePillBtn}
                aria-pressed={scene === "study"}
                onClick={() => onSwitchScene("study")}
              >
                书房
              </button>
              <button
                type="button"
                className={styles.mobileScenePillBtn}
                aria-pressed={scene === "cafe"}
                onClick={() => onSwitchScene("cafe")}
              >
                <span>猫咖</span>
                {cafeJarFish > 0 && scene !== "cafe" ? (
                  <span className={styles.sceneRockerBadge}>{cafeJarFish}</span>
                ) : null}
              </button>
            </div>
          ) : null}

          {mobileImmersive ? (
            <button
              type="button"
              className={styles.mobileThemePill}
              aria-label={theme === "dark" ? "切换到日间" : "切换到夜间"}
              title={theme === "dark" ? "日间模式" : "夜间模式"}
              onClick={toggleTheme}
            >
              <NookIcon name={theme === "dark" ? "sun" : "moon"} size={14} />
            </button>
          ) : null}
        </div>

        {IS_DEV_SANDBOX_AVAILABLE ? (
          <div className={styles.sandboxAnchor}>
            <button
              type="button"
              className={styles.sandboxMicroBtn}
              data-active={sandboxMode ? "true" : "false"}
              aria-expanded={sandboxMenuOpen}
              title={sandboxMode ? "测试沙盒已开启（不写数据库）" : "开发者内存沙盒"}
              onClick={() => setSandboxMenuOpen((prev) => !prev)}
            >
              <NookIcon name="flask" size={13} />
              {sandboxMode ? <span>沙盒中</span> : null}
            </button>

            {sandboxMenuOpen ? (
              <div className={styles.sandboxPopover} role="dialog" aria-label="本地开发内存沙盒">
                <div className={styles.sandboxPopTitle}>
                  {sandboxMode ? "内存沙盒运行中（零写库）" : "本地测试沙盒"}
                </div>
                <p className={styles.sandboxPopDesc}>
                  在内存中体验多猫同住、3D 撕包、图鉴书装裱与双栏书信台，退出后恢复真实存档。
                </p>
                <div className={styles.sandboxPopActions}>
                  {sandboxMode ? (
                    <>
                      <button
                        type="button"
                        className={styles.sandboxActionBtn}
                        onClick={onBoostSandbox}
                      >
                        +300 好感 · +1000 鱼干 · +2 包
                      </button>
                      <button
                        type="button"
                        className={styles.sandboxActionBtn}
                        onClick={onResetSandboxCooldowns}
                      >
                        重置 4h 投喂冷却与猫咖熟客
                      </button>
                      <button
                        type="button"
                        className={styles.sandboxExitBtn}
                        onClick={() => {
                          onExitSandbox();
                          setSandboxMenuOpen(false);
                        }}
                      >
                        退出沙盒
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={styles.confirmBtn}
                      onClick={() => {
                        onEnterSandbox();
                        setSandboxMenuOpen(false);
                      }}
                    >
                      开启内存沙盒
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className={styles.ledgerBar}>
          <div
            className={styles.ledgerItem}
            data-pulse={stampDelta ? (stampDelta.diff > 0 ? "gain" : "spend") : undefined}
            title={hudCopy.stampsTitle}
          >
            <NookIcon name="stamp" size={14} className={styles.ledgerIconMark} />
            <OdometerNumber value={stamps} className={styles.ledgerNum} />
            {stampDelta ? (
              <span
                key={stampDelta.key}
                className={styles.ledgerDeltaChip}
                data-tone={stampDelta.diff > 0 ? "gain" : "spend"}
                aria-hidden="true"
              >
                {stampDelta.diff > 0 ? `+${stampDelta.diff}` : stampDelta.diff}
              </span>
            ) : null}
          </div>

          <span className={styles.ledgerSep} aria-hidden="true" />

          <div
            className={styles.ledgerItem}
            data-pulse={fishDelta ? (fishDelta.diff > 0 ? "gain" : "spend") : undefined}
            title={hudCopy.fishTitle}
          >
            <NookIcon name="fish" size={14} className={styles.ledgerIconAmber} />
            <OdometerNumber value={fish} className={styles.ledgerNum} />
            {fishDelta ? (
              <span
                key={fishDelta.key}
                className={styles.ledgerDeltaChip}
                data-tone={fishDelta.diff > 0 ? "gold" : "spend"}
                aria-hidden="true"
              >
                {fishDelta.diff > 0 ? `+${fishDelta.diff}` : fishDelta.diff}
              </span>
            ) : null}
            <button
              type="button"
              className={styles.exchangeMicroBtn}
              aria-expanded={exchangeOpen}
              aria-label={hudCopy.exchangeAriaLabel}
              onClick={() => {
                setExchangeError("");
                setExchangeOpen((prev) => !prev);
              }}
            >
              <NookIcon name="plus" size={11} />
            </button>
          </div>

          <span className={styles.ledgerSep} aria-hidden="true" />

          <button
            type="button"
            className={`${styles.ledgerItem} ${styles.ledgerPackBtn}`}
            data-pulse={packDelta ? (packDelta.diff > 0 ? "gain" : "spend") : undefined}
            title={hudCopy.packsTitle}
            onClick={onOpenCompendium}
          >
            <NookIcon name="pack" size={14} className={styles.ledgerIconSage} />
            <OdometerNumber value={unopenedPacks} className={styles.ledgerNum} />
            {packDelta ? (
              <span
                key={packDelta.key}
                className={styles.ledgerDeltaChip}
                data-tone={packDelta.diff > 0 ? "sage" : "spend"}
                aria-hidden="true"
              >
                {packDelta.diff > 0 ? `+${packDelta.diff}` : packDelta.diff}
              </span>
            ) : null}
          </button>

          {exchangeOpen ? (
            <div
              className={styles.exchangePopover}
              role="dialog"
              aria-label={hudCopy.exchangeDialogLabel}
            >
              <div className={styles.exchangeTitle}>{cleanCopy(hudCopy.exchangeTitle)}</div>
              <div className={styles.exchangeDesc}>{hudCopy.exchangeDesc}</div>
              {exchangeError ? <p className={styles.exchangeError}>{exchangeError}</p> : null}
              <div className={styles.exchangeActions}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setExchangeOpen(false)}
                >
                  {hudCopy.exchangeCancel}
                </button>
                <button
                  type="button"
                  className={styles.confirmBtn}
                  disabled={exchanging || stamps < 1}
                  onClick={handleConvert}
                >
                  {exchanging
                    ? hudCopy.exchangeBusy
                    : stamps < 1
                      ? hudCopy.exchangeInsufficient
                      : hudCopy.exchangeConfirm}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {mobileImmersive && onToggleDesktopCurios ? (
          <button
            type="button"
            className={styles.desktopCuriosToggleBtn}
            aria-expanded={desktopCuriosOpen}
            onClick={onToggleDesktopCurios}
          >
            <span>{desktopCuriosOpen ? "收起桌台" : "展开桌台"}</span>
            <NookIcon name={desktopCuriosOpen ? "chevronRight" : "chevronLeft"} size={13} />
          </button>
        ) : null}
      </header>
    </>
  );
}
