"use client";

import React from "react";

import { PackTearCanvas } from "@/components/companion/pack-tear-canvas";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_CARD_POOL,
  STAMP_PACK_COST,
  getActiveTierOdds,
} from "@/lib/nook-catalog";
import styles from "./nook-compendium.module.css";
import { NookIcon, StepTrackBar, cleanCopy } from "./nook-moments";

export type NookCompendiumAltarProps = {
  stamps: number;
  unopenedPacks: number;
  pullingPack: boolean;
  onPullPack: (payMode: "pack" | "stamps") => void;
};

export function NookCompendiumAltar({
  stamps,
  unopenedPacks,
  pullingPack,
  onPullPack,
}: NookCompendiumAltarProps) {
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;

  const stampProgress = Math.min(STAMP_PACK_COST, stamps);
  const canPullFree = unopenedPacks > 0 && !pullingPack;
  const canPullStamps = stamps >= STAMP_PACK_COST && !pullingPack;
  const canTriggerOpen = canPullFree || canPullStamps;
  const activePayMode: "pack" | "stamps" = unopenedPacks > 0 ? "pack" : "stamps";
  const activeOdds = getActiveTierOdds(activePayMode);

  function handlePackClick() {
    if (canPullFree) onPullPack("pack");
    else if (canPullStamps) onPullPack("stamps");
  }

  return (
    <div className={`${styles.viewPane} ${styles.altarSpread}`}>
      {/* Left: Real WebGL1 Volumetric 3D Foil Booster Pack Showcase */}
      <div className={styles.altarPedestalCol}>
        <div className={styles.altarOrbitRing} aria-hidden="true" />
        <div className={styles.altarOrbitRingInner} aria-hidden="true" />

        <PackTearCanvas
          mode="showcase"
          craft={canTriggerOpen ? "gold" : "paper"}
          muted
          canTriggerOpen={canTriggerOpen}
          showcaseClassName={styles.altarWebglWrap}
          onShowcaseClick={handlePackClick}
        />

        <div className={styles.altarPackCue}>
          {canTriggerOpen
            ? "按住拖拽 360° 翻转把玩 · 轻点 3D 猫包即可撕封"
            : "按住拖拽可 360° 翻转把玩 · 写日记攒满 7 印章即可兑拆"}
        </div>
      </div>

      {/* Right: Series Selector, Stamp Track, Actions & Drop Odds */}
      <div className={styles.altarLedgerCol}>
        <div>
          <div className={styles.altarKicker}>ATELIER BOOSTER ALTAR · 独立拆包台</div>
          <div className={styles.altarTitleRow}>
            <h2 className={styles.altarTitle}>{wbCopy.packHero.title}</h2>
            <span className={styles.altarCountPill}>
              {cleanCopy(wbCopy.packHero.formatCountBadge(unopenedPacks))}
            </span>
          </div>
        </div>

        <div className={styles.altarSeriesStrip} aria-label="伴读卡池辑数">
          <span className={styles.altarSeriesActive}>第 01 辑 · 书房初遇（{CAT_CARD_POOL.length} 只）</span>
          <span className={styles.altarSeriesUpcoming}>第 02 辑 · 敬请期待</span>
        </div>

        <p className={styles.altarDesc}>{wbCopy.packHero.formatDesc(STAMP_PACK_COST)}</p>

        <div className={styles.altarStampBox}>
          <div className={styles.altarStampHead}>
            <span>猫猫印章兑换进度</span>
            <strong>
              {stampProgress} / {STAMP_PACK_COST}
            </strong>
          </div>
          <StepTrackBar
            total={STAMP_PACK_COST}
            completed={stampProgress}
            ariaLabel={wbCopy.packHero.formatStampGoal(STAMP_PACK_COST)}
            tone="vermilion"
          />
        </div>

        <div className={styles.altarActions}>
          <button
            type="button"
            className={styles.altarPrimaryBtn}
            disabled={!canPullFree}
            onClick={() => onPullPack("pack")}
          >
            <NookIcon name="pack" size={15} />
            <span>
              {pullingPack
                ? wbCopy.packHero.pullingBtn
                : unopenedPacks > 0
                  ? cleanCopy(wbCopy.packHero.formatPullFreeBtn(unopenedPacks))
                  : cleanCopy(wbCopy.packHero.emptyPackBtn)}
            </span>
          </button>

          <button
            type="button"
            className={styles.altarSecondaryBtn}
            disabled={!canPullStamps}
            onClick={() => onPullPack("stamps")}
          >
            <NookIcon name="stamp" size={14} />
            <span>{cleanCopy(wbCopy.packHero.formatPullStampsBtn(STAMP_PACK_COST))}</span>
          </button>
        </div>

        <div
          className={styles.altarOddsRow}
          aria-label={`第 01 辑工艺概率公示（${activePayMode === "pack" ? "免费猫包" : `${STAMP_PACK_COST} 印章精抽`}）`}
        >
          <span className={styles.altarOddChip}>
            {activePayMode === "pack" ? "免费猫包概率" : `${STAMP_PACK_COST} 印章精抽`}
          </span>
          {activeOdds.map((entry) => (
            <span key={entry.rarity} className={styles.altarOddChip}>
              {entry.craftLabel.replace(" · ", " ")} {entry.pct}%
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
