"use client";

import { memo } from "react";

import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import styles from "./hachimi.module.css";
import { NookIcon, cleanCopy } from "./nook-moments";
import type { HachimiScene } from "./nook-workbench";
import type { ActiveHachimiModule } from "./use-hachimi-room";

export type HachimiMobileDockProps = {
  scene: HachimiScene;
  activeModule: ActiveHachimiModule;
  mobileImmersive?: boolean;
  arranging?: boolean;
  catStatusText?: string;
  canPan?: boolean;
  panThumbRatio?: number;
  hasOwnedCats?: boolean;
  feedDisabled: boolean;
  feedMetaBadge: string;
  unopenedPacks: number;
  promotableCount: number;
  catsCount: number;
  placedCount: number;
  unreadLettersCount: number;
  lettersCount: number;
  onFeedStudy: () => void;
  onTriggerTeaser: () => void;
  onQuickOpenPack?: () => void;
  onToggleModule: (mod: Exclude<ActiveHachimiModule, "none">) => void;
};

export const HachimiMobileDock = memo(function HachimiMobileDock({
  scene,
  activeModule,
  mobileImmersive = false,
  arranging = false,
  catStatusText = "",
  canPan = false,
  panThumbRatio = 0.5,
  hasOwnedCats = true,
  feedDisabled,
  feedMetaBadge,
  unopenedPacks,
  promotableCount,
  catsCount,
  placedCount,
  unreadLettersCount,
  lettersCount,
  onFeedStudy,
  onTriggerTeaser,
  onQuickOpenPack,
  onToggleModule,
}: HachimiMobileDockProps) {
  const stageCopy = HACHIMI_STUDY_UI_COPY.stage;
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;

  return (
    <nav
      className={styles.mobileTouchDock}
      data-mobile-immersive={mobileImmersive ? "true" : "false"}
      data-arranging={arranging ? "true" : "false"}
      aria-label={wbCopy.sectionAriaLabel}
    >
      {/* Mobile Full-Bleed Study Status Row + 2 Subtle Right Micro-Action Icons */}
      {mobileImmersive && scene === "study" ? (
        <div className={styles.mobileStatusStrip}>
          <div className={styles.mobileStatusLeft}>
            <span
              className={styles.breathOrb}
              data-arranging={arranging ? "true" : "false"}
              aria-hidden="true"
            >
              <span className={styles.breathRingOuter} />
              <span className={styles.breathRingInner} />
              <span className={styles.breathCore} />
            </span>
            <span className={styles.mobileStatusText}>{catStatusText}</span>
            {canPan && !arranging ? (
              <span className={styles.mobilePanTrack} aria-hidden="true">
                <span
                  className={styles.mobilePanThumb}
                  style={{ left: `${(panThumbRatio * 20).toFixed(1)}px` }}
                />
              </span>
            ) : null}
          </div>

          <div className={styles.mobileMicroActionGroup}>
            {!hasOwnedCats && unopenedPacks > 0 && !arranging && onQuickOpenPack ? (
              <button
                type="button"
                className={styles.mobileMicroOpenPackBtn}
                onClick={onQuickOpenPack}
              >
                拆包
              </button>
            ) : null}

            <button
              type="button"
              className={styles.mobileMicroIconBtn}
              onClick={onTriggerTeaser}
              aria-label={cleanCopy(stageCopy.teaserBtn)}
              title={cleanCopy(stageCopy.teaserBtn)}
            >
              <NookIcon name="feather" size={14} />
            </button>

            <button
              type="button"
              className={styles.mobileMicroIconBtn}
              disabled={feedDisabled}
              onClick={onFeedStudy}
              aria-label={cleanCopy(stageCopy.feedEmptyBtn)}
              title={stageCopy.feedTooltip}
            >
              <NookIcon name="fish" size={14} />
              {feedMetaBadge ? (
                <span className={styles.mobileMicroBadge}>{feedMetaBadge}</span>
              ) : null}
            </button>
          </div>
        </div>
      ) : null}

      {/* Tablet (760..959px) Companion Row — hidden in Mobile Full-Bleed Study via CSS */}
      {scene === "study" ? (
        <div className={styles.mobileCompanionRow}>
          <button
            type="button"
            className={styles.mobileCareBtn}
            disabled={feedDisabled}
            onClick={onFeedStudy}
            title={stageCopy.feedTooltip}
          >
            <NookIcon name="bowl" size={16} />
            <span>{cleanCopy(stageCopy.feedEmptyBtn)}</span>
            {feedMetaBadge ? (
              <span className={styles.mobileCareBadge}>{feedMetaBadge}</span>
            ) : null}
          </button>

          <button
            type="button"
            className={styles.mobileCareBtn}
            onClick={onTriggerTeaser}
          >
            <NookIcon name="feather" size={16} />
            <span>{cleanCopy(stageCopy.teaserBtn)}</span>
          </button>
        </div>
      ) : null}

      {/* Single-Row 3-Button Pillar Dock */}
      <div className={styles.mobilePillarGrid}>
        <button
          type="button"
          className={styles.mobilePillarBtn}
          data-active={activeModule === "book" ? "true" : "false"}
          onClick={() => onToggleModule("book")}
        >
          <div className={styles.mobilePillarTop}>
            <NookIcon name="book" size={16} />
            {unopenedPacks > 0 ? (
              <span className={styles.mobileBadgeSage}>待拆 {unopenedPacks}</span>
            ) : promotableCount > 0 ? (
              <span className={styles.mobileBadgeGold}>可升阶</span>
            ) : (
              <span className={styles.mobilePillarCount}>{catsCount}/10</span>
            )}
          </div>
          <strong className={styles.mobilePillarLabel}>图鉴</strong>
        </button>

        <button
          type="button"
          className={styles.mobilePillarBtn}
          data-active={activeModule === "atelier" ? "true" : "false"}
          onClick={() => onToggleModule("atelier")}
        >
          <div className={styles.mobilePillarTop}>
            <NookIcon name="atelier" size={16} />
            <span className={styles.mobilePillarCount}>
              {scene === "cafe" ? "特调" : `${placedCount} 件`}
            </span>
          </div>
          <strong className={styles.mobilePillarLabel}>
            {scene === "cafe" ? "吧台" : activeModule === "atelier" ? "完成" : "营造"}
          </strong>
        </button>

        <button
          type="button"
          className={styles.mobilePillarBtn}
          data-active={activeModule === "letters" ? "true" : "false"}
          onClick={() => onToggleModule("letters")}
        >
          <div className={styles.mobilePillarTop}>
            <NookIcon name="letter" size={16} />
            {unreadLettersCount > 0 ? (
              <span className={styles.mobileBadgeMark}>{unreadLettersCount} 未读</span>
            ) : (
              <span className={styles.mobilePillarCount}>{lettersCount} 封</span>
            )}
          </div>
          <strong className={styles.mobilePillarLabel}>书信</strong>
        </button>
      </div>
    </nav>
  );
});
