"use client";

import React, { useEffect, useRef, useState } from "react";

import { CHECKIN_CLAIMED_EVENT } from "@/components/companion/daily-supply-beacon";
import { convertStampToFishAction } from "@/lib/actions/companion";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";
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
  onSwitchScene: (next: HachimiScene) => void;
  onBump: () => void;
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
  onSwitchScene,
  onBump,
  onOpenCompendium,
  onEnterSandbox,
  onExitSandbox,
  onBoostSandbox,
  onResetSandboxCooldowns,
  onConverted,
  showToast,
}: NookHudBarProps) {
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [sandboxMenuOpen, setSandboxMenuOpen] = useState(false);
  const [exchanging, setExchanging] = useState(false);
  const [exchangeError, setExchangeError] = useState("");
  const pendingReqIdRef = useRef<string | null>(null);
  const hideTimerRef = useRef<number | null>(null);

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
      <header className={styles.galleryHeader}>
        <div className={styles.galleryHeaderLeft}>
          <SceneRockerSwitch
            scene={scene}
            studyLabel={`书房 ${studyCatCount}/${MAX_STUDY_CATS}`}
            cafeLabel="街角猫咖"
            cafeJarFish={cafeJarFish}
            onChange={onSwitchScene}
          />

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
        </div>

        <div className={styles.ledgerBar}>
          <div className={styles.ledgerItem} title={hudCopy.stampsTitle}>
            <NookIcon name="stamp" size={14} className={styles.ledgerIconMark} />
            <OdometerNumber value={stamps} className={styles.ledgerNum} />
          </div>

          <span className={styles.ledgerSep} aria-hidden="true" />

          <div className={styles.ledgerItem} title={hudCopy.fishTitle}>
            <NookIcon name="fish" size={14} className={styles.ledgerIconAmber} />
            <OdometerNumber value={fish} className={styles.ledgerNum} />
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
            title={hudCopy.packsTitle}
            onClick={onOpenCompendium}
          >
            <NookIcon name="pack" size={14} className={styles.ledgerIconSage} />
            <OdometerNumber value={unopenedPacks} className={styles.ledgerNum} />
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
      </header>
    </>
  );
}
