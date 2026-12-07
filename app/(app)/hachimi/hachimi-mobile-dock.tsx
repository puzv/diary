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
  onToggleModule: (mod: Exclude<ActiveHachimiModule, "none">) => void;
};

export const HachimiMobileDock = memo(function HachimiMobileDock({
  scene,
  activeModule,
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
  onToggleModule,
}: HachimiMobileDockProps) {
  const stageCopy = HACHIMI_STUDY_UI_COPY.stage;
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;

  return (
    <nav className={styles.mobileTouchDock} aria-label={wbCopy.sectionAriaLabel}>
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

      <div className={styles.mobilePillarGrid}>
        <button
          type="button"
          className={styles.mobilePillarBtn}
          data-active={activeModule === "book" ? "true" : "false"}
          onClick={() => onToggleModule("book")}
        >
          <div className={styles.mobilePillarTop}>
            <NookIcon name="book" size={17} />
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
            <NookIcon name="atelier" size={17} />
            <span className={styles.mobilePillarCount}>
              {scene === "cafe" ? "特调" : `${placedCount} 件`}
            </span>
          </div>
          <strong className={styles.mobilePillarLabel}>
            {scene === "cafe" ? "吧台" : activeModule === "atelier" ? "收起营造" : "营造"}
          </strong>
        </button>

        <button
          type="button"
          className={styles.mobilePillarBtn}
          data-active={activeModule === "letters" ? "true" : "false"}
          onClick={() => onToggleModule("letters")}
        >
          <div className={styles.mobilePillarTop}>
            <NookIcon name="letter" size={17} />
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
