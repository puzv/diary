"use client";

import { useEffect, useRef } from "react";

import { GachaCardMiniThumb } from "@/components/companion/gacha-card-art";
import { NookBoosterPackSvg } from "@/components/companion/nook-cat-art";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_CARD_POOL,
  MAX_STUDY_CATS,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
  canPromoteCat,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookIcon, StepTrackBar, cleanCopy } from "./nook-moments";

export type NookCompendiumIndexPageProps = {
  catsCount: number;
  studyCount: number;
  barCount: number;
  stamps: number;
  fish: number;
  unopenedPacks: number;
  pullingPack: boolean;
  selectedIdx: number;
  mobilePage: "index" | "specimen";
  ownedByTemplate: ReadonlyMap<string, OwnedCompanionCat>;
  studySet: ReadonlySet<string>;
  barSet: ReadonlySet<string>;
  onPullPack: (payMode: "pack" | "stamps") => void;
  onSelectTemplate: (templateCode: string) => void;
};

export function NookCompendiumIndexPage({
  catsCount,
  studyCount,
  barCount,
  stamps,
  fish,
  unopenedPacks,
  pullingPack,
  selectedIdx,
  mobilePage,
  ownedByTemplate,
  studySet,
  barSet,
  onPullPack,
  onSelectTemplate,
}: NookCompendiumIndexPageProps) {
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;
  const slotRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const ringRef = useRef<HTMLSpanElement | null>(null);

  const stampProgress = Math.min(STAMP_PACK_COST, stamps);
  const canPullFree = unopenedPacks > 0 && !pullingPack;
  const canPullStamps = stamps >= STAMP_PACK_COST && !pullingPack;

  useEffect(() => {
    const syncRing = () => {
      const btn = slotRefs.current[selectedIdx];
      const ring = ringRef.current;
      if (!btn || !ring || btn.offsetWidth === 0) return;
      ring.style.width = `${btn.offsetWidth}px`;
      ring.style.height = `${btn.offsetHeight}px`;
      ring.style.transform = `translate(${btn.offsetLeft}px, ${btn.offsetTop}px)`;
      ring.style.opacity = "1";
    };
    syncRing();
    window.addEventListener("resize", syncRing);
    return () => window.removeEventListener("resize", syncRing);
  }, [selectedIdx, catsCount, mobilePage]);

  return (
    <section className={`${styles.bookPage} ${styles.bookPageLeft}`} data-lit-card="">
      <header className={`${styles.bookPageHeader} ${styles.hideBookHeaderSm}`}>
        <div>
          <div className={styles.bookRunningKicker}>SERIES 01 · FIELD COMPENDIUM</div>
          <h2 className={styles.bookPageTitle}>{cleanCopy(wbCopy.binder.title)}</h2>
        </div>
        <div className={styles.bookPageFolio}>
          <span>已收录 {catsCount}/{CAT_CARD_POOL.length}</span>
          <span>·</span>
          <span>书房 {studyCount}/{MAX_STUDY_CATS}</span>
          <span>·</span>
          <span>吧台 {barCount}/2</span>
        </div>
      </header>

      <div
        className={styles.bookPackPocket}
        data-ready={canPullFree || canPullStamps ? "true" : "false"}
      >
        <button
          type="button"
          className={styles.bookPackThumbBtn}
          disabled={!canPullFree && !canPullStamps}
          onClick={() => {
            if (canPullFree) onPullPack("pack");
            else if (canPullStamps) onPullPack("stamps");
          }}
          title={
            canPullFree || canPullStamps
              ? wbCopy.packHero.artworkReadyTitle
              : wbCopy.packHero.artworkLockedTitle
          }
          aria-label={wbCopy.packHero.artworkAriaLabel}
        >
          <NookBoosterPackSvg className={styles.bookPackSvg} />
        </button>

        <div className={styles.bookPackBody}>
          <div className={styles.bookPackTitleRow}>
            <strong className={styles.bookPackName}>{wbCopy.packHero.title}</strong>
            <span className={styles.bookPackCount}>
              {cleanCopy(wbCopy.packHero.formatCountBadge(unopenedPacks))}
            </span>
          </div>
          <p className={styles.bookPackNote}>{wbCopy.packHero.formatDesc(STAMP_PACK_COST)}</p>
          <div className={styles.bookStampTrackRow}>
            <StepTrackBar
              total={STAMP_PACK_COST}
              completed={stampProgress}
              ariaLabel={wbCopy.packHero.formatStampGoal(STAMP_PACK_COST)}
              tone="vermilion"
            />
            <span className={styles.bookStampMeta}>
              {stampProgress}/{STAMP_PACK_COST}
            </span>
          </div>
          <div className={styles.bookPackActions}>
            <button
              type="button"
              className={styles.bookPrimaryBtn}
              disabled={!canPullFree}
              onClick={() => onPullPack("pack")}
            >
              <NookIcon name="pack" size={14} />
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
              className={styles.bookSecondaryBtn}
              disabled={!canPullStamps}
              onClick={() => onPullPack("stamps")}
            >
              <NookIcon name="stamp" size={13} />
              <span>{cleanCopy(wbCopy.packHero.formatPullStampsBtn(STAMP_PACK_COST))}</span>
            </button>
          </div>
        </div>
      </div>

      <div className={styles.bookIndexGrid} role="listbox" aria-label="图鉴编号索引">
        <span ref={ringRef} className={styles.bookPlanRing} aria-hidden="true" />
        {CAT_CARD_POOL.map((tpl, idx) => {
          const owned = ownedByTemplate.get(tpl.templateCode);
          const selected = idx === selectedIdx;
          const noStr = `No.${String(idx + 1).padStart(2, "0")}`;
          const inStudy = owned ? studySet.has(owned.id) : false;
          const inCafe = owned ? barSet.has(owned.id) : false;
          const ready = owned ? canPromoteCat(owned, fish) : false;

          return (
            <button
              key={tpl.templateCode}
              ref={(node) => {
                slotRefs.current[idx] = node;
              }}
              type="button"
              role="option"
              aria-selected={selected}
              className={styles.bookIndexPlate}
              data-owned={owned ? "true" : "false"}
              data-selected={selected ? "true" : "false"}
              data-craft={owned?.craft ?? "locked"}
              onClick={() => onSelectTemplate(tpl.templateCode)}
            >
              <div className={styles.bookPlateThumb}>
                {owned ? (
                  <GachaCardMiniThumb template={tpl} craftOverride={owned.craft} />
                ) : (
                  <svg
                    viewBox="0 0 48 48"
                    width="26"
                    height="26"
                    className={styles.bookLockedSilhouette}
                    aria-hidden="true"
                  >
                    <path
                      d="M14 22 L11 11 L20 16 C22.5 15.2 25.5 15.2 28 16 L37 11 L34 22 C36 25.5 36.2 31.5 33.5 35.5 C31.2 38.5 28 39.5 24 39.5 C20 39.5 16.8 38.5 14.5 35.5 C11.8 31.5 12 25.5 14 22 Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeDasharray="2.4 2.4"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
              <div className={styles.bookPlateMeta}>
                <div className={styles.bookPlateTopRow}>
                  <span className={styles.bookPlateNo}>{noStr}</span>
                  {owned ? (
                    <span className={styles.bookPlateTier} data-rarity={owned.rarity}>
                      {owned.hasWaxSeal ? "UR+" : owned.rarity}
                    </span>
                  ) : (
                    <span className={styles.bookPlateTierLocked}>{tpl.rarity}</span>
                  )}
                </div>
                <div className={styles.bookPlateName}>
                  {owned ? owned.name : wbCopy.binder.lockedName}
                </div>
                <div className={styles.bookPlateSub}>
                  {owned ? (
                    ready ? (
                      <span className={styles.bookPlateHintGold}>
                        {cleanCopy(wbCopy.binder.bondReady)}
                      </span>
                    ) : inStudy ? (
                      <span className={styles.bookPlateHintSage}>
                        {cleanCopy(wbCopy.binder.locStudy)}
                      </span>
                    ) : inCafe ? (
                      <span className={styles.bookPlateHintAmber}>
                        {cleanCopy(wbCopy.binder.locCafe)}
                      </span>
                    ) : (
                      <span>{tpl.natureLabel}</span>
                    )
                  ) : (
                    <span>{tpl.natureLabel}</span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
