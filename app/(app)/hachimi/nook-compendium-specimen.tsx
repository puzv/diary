"use client";

import type React from "react";
import { useMemo } from "react";

import { HoloCatCardView, type PromoCeremonyKind } from "@/components/companion/holo-cat-card";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_PROMOTION_TIERS,
  CAT_STYLE_META,
  type CatCardTemplate,
  type OwnedCompanionCat,
  canPromoteCat,
  canRenameCat,
  getCatCraftDisplayLabel,
  getCatTierIndex,
  getCatTierMeta,
  getNextPromotionSpec,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import {
  LeafTabsBar,
  NookIcon,
  StepTrackBar,
  TideBondMeter,
  cleanCopy,
} from "./nook-moments";

export type NookCompendiumSpecimenPageProps = {
  selectedIdx: number;
  selectedTemplate: CatCardTemplate;
  selectedCat: OwnedCompanionCat | null;
  inStudy: boolean;
  inCafe: boolean;
  fish: number;
  muted: boolean;
  specimenDir: "none" | "next" | "prev";
  promoFace: "front" | "back";
  promoFlash: boolean;
  flippingPromo: boolean;
  promoCeremony: PromoCeremonyKind;
  promoteBusy: boolean;
  renameBusy: boolean;
  renameDraft: string | null;
  dispatchingCatId: string | null;
  canPullFree: boolean;
  canPullStamps: boolean;
  onStepSpecimen: (delta: -1 | 1) => void;
  onToggleMuted: () => void;
  onRequestClose: () => void;
  onDispatchCat: (catId: string, target: "study" | "cafe_auto" | "rest") => void;
  onRunPromotion: () => void;
  onChangeRenameDraft: (next: string) => void;
  onSaveRename: (e: React.FormEvent) => void;
  onPullFromLocked: () => void;
};

export function NookCompendiumSpecimenPage({
  selectedIdx,
  selectedTemplate,
  selectedCat,
  inStudy,
  inCafe,
  fish,
  muted,
  specimenDir,
  promoFace,
  promoFlash,
  flippingPromo,
  promoCeremony,
  promoteBusy,
  renameBusy,
  renameDraft,
  dispatchingCatId,
  canPullFree,
  canPullStamps,
  onStepSpecimen,
  onToggleMuted,
  onRequestClose,
  onDispatchCat,
  onRunPromotion,
  onChangeRenameDraft,
  onSaveRename,
  onPullFromLocked,
}: NookCompendiumSpecimenPageProps) {
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;

  const residenceItems = useMemo(
    () =>
      [
        { id: "study" as const, label: cleanCopy(wbCopy.binder.locStudy) },
        { id: "cafe" as const, label: cleanCopy(wbCopy.binder.locCafe) },
        { id: "rest" as const, label: cleanCopy(wbCopy.binder.locRest) },
      ] as const,
    [wbCopy.binder.locCafe, wbCopy.binder.locRest, wbCopy.binder.locStudy],
  );

  const ladderLabels = useMemo(
    () => CAT_PROMOTION_TIERS.map((t) => (t.idx === 5 ? "火漆" : t.rarity)),
    [],
  );

  const curLoc: "study" | "cafe" | "rest" = inStudy ? "study" : inCafe ? "cafe" : "rest";
  const tierIdx = selectedCat ? getCatTierIndex(selectedCat.rarity, selectedCat.hasWaxSeal) : 0;
  const tierMeta = selectedCat ? getCatTierMeta(selectedCat) : CAT_PROMOTION_TIERS[0];
  const nextPromo = selectedCat ? getNextPromotionSpec(selectedCat) : null;
  const readyToPromote = selectedCat ? canPromoteCat(selectedCat, fish) : false;
  const bondReady = selectedCat && nextPromo
    ? selectedCat.affection >= nextPromo.current.nextBond
    : false;
  const renameUnlocked = selectedCat ? canRenameCat(selectedCat) : false;
  const effectiveName = selectedCat ? (renameDraft ?? selectedCat.name) : "";
  const isDispatching = selectedCat ? dispatchingCatId === selectedCat.id : false;
  const craftDisplay = selectedCat
    ? getCatCraftDisplayLabel(selectedCat.rarity, selectedCat.craft, selectedCat.hasWaxSeal)
    : "";

  return (
    <section className={`${styles.bookPage} ${styles.bookPageRight}`} data-lit-card="">
      <header className={`${styles.bookPageHeader} ${styles.hideBookHeaderSm}`}>
        <div className={styles.bookRunningKicker}>
          SPECIMEN {`NO.${String(selectedIdx + 1).padStart(2, "0")}`} ·{" "}
          {CAT_STYLE_META[selectedTemplate.artStyle].label}
        </div>
        <div className={styles.bookRightTools}>
          <button
            type="button"
            className={styles.bookIconTool}
            onClick={() => onStepSpecimen(-1)}
            aria-label="上一页小猫"
            title="上一页"
          >
            <NookIcon name="chevronLeft" size={13} />
          </button>
          <button
            type="button"
            className={styles.bookIconTool}
            onClick={() => onStepSpecimen(1)}
            aria-label="下一页小猫"
            title="下一页"
          >
            <NookIcon name="chevronRight" size={13} />
          </button>
          <button
            type="button"
            className={styles.bookIconTool}
            onClick={onToggleMuted}
            title={muted ? "开启翻卡音效" : "静音"}
          >
            <span>{muted ? "静音" : "音效"}</span>
          </button>
          <button
            type="button"
            className={styles.bookCloseBtn}
            onClick={onRequestClose}
            aria-label="合上图鉴书"
          >
            <NookIcon name="close" size={14} />
            <span>合上</span>
          </button>
        </div>
      </header>

      {selectedCat ? (
        <div
          key={selectedCat.id}
          className={styles.bookSpecimenBody}
          data-dir={specimenDir !== "none" ? specimenDir : undefined}
        >
          <div className={styles.bookSpecimenShowcase}>
            <HoloCatCardView
              cat={selectedCat}
              size="book"
              cardFace={promoFace}
              flipFlash={promoFlash}
              flippingPromo={flippingPromo}
              promoCeremony={promoCeremony}
              animateRise={false}
            />

            <div className={styles.bookSpecimenAside}>
              <div className={styles.bookSpecimenTitleBlock}>
                <div className={styles.bookSpecimenHeading}>
                  <h3 className={styles.bookSpecimenName}>{selectedCat.name}</h3>
                  {selectedCat.copies > 1 ? (
                    <span className={styles.bookCopiesStamp}>×{selectedCat.copies}</span>
                  ) : null}
                </div>
                <div className={styles.bookSpecimenCraftLine}>
                  <span>{craftDisplay}</span>
                  <span>·</span>
                  <span>小费 {tierMeta.tipMult.toFixed(2).replace(/\.00$/, ".0")}×</span>
                </div>
              </div>

              {/* 3-Way Residence Leaf Tabs Switch */}
              <div className={styles.bookControlGroup}>
                <div className={styles.bookControlLabel}>
                  <span>驻留安排</span>
                  <span className={styles.bookControlSub}>
                    {isDispatching
                      ? "调度中…"
                      : inStudy
                        ? "书房陪伴攒好感"
                        : inCafe
                          ? "吧台当班赚鱼干"
                          : "休息中"}
                  </span>
                </div>
                <LeafTabsBar
                  items={residenceItems}
                  value={curLoc}
                  ariaLabel="切换小猫驻留去向"
                  onChange={(next) => {
                    if (isDispatching) return;
                    onDispatchCat(
                      selectedCat.id,
                      next === "cafe" ? "cafe_auto" : next,
                    );
                  }}
                />
              </div>

              {/* Tide Progress Bond Meter */}
              <div className={styles.bookTideCard}>
                <TideBondMeter
                  current={selectedCat.affection}
                  target={tierMeta.nextBond}
                  maxed={selectedCat.hasWaxSeal}
                />
                <div className={styles.bookTideInfo}>
                  <div className={styles.bookTideNumbers}>
                    <span>{cleanCopy(wbCopy.binder.bondLabel)}</span>
                    <strong>
                      {Math.min(tierMeta.nextBond, selectedCat.affection)} /{" "}
                      {tierMeta.nextBond}
                    </strong>
                  </div>
                  <p className={styles.bookTideNote}>
                    每日来坐 +8 · 首篇日记 +15 · 书房投喂 +15~18
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 6-Step Promotion Step Track & CTA */}
          <div className={styles.bookPromoPlate}>
            <StepTrackBar
              total={CAT_PROMOTION_TIERS.length}
              completed={tierIdx + 1}
              currentIdx={tierIdx}
              labels={ladderLabels}
              ariaLabel="六阶装裱晋升进度"
              tone="gold"
            />

            {nextPromo ? (
              <div className={styles.bookPromoFooter}>
                <div className={styles.bookPromoText}>
                  <div className={styles.bookPromoNext}>
                    {nextPromo.current.label} → {nextPromo.next.label}
                  </div>
                  <div className={styles.bookPromoDesc}>{nextPromo.current.nextDesc}</div>
                </div>
                <button
                  type="button"
                  className={styles.bookPromoBtn}
                  disabled={!readyToPromote || promoteBusy || flippingPromo}
                  onClick={onRunPromotion}
                >
                  <NookIcon name="sparkle" size={13} />
                  <span>
                    {promoteBusy || flippingPromo
                      ? "装裱升阶中…"
                      : !bondReady
                        ? `差 ${nextPromo.current.nextBond - selectedCat.affection} 好感`
                        : fish < nextPromo.current.nextFish
                          ? `需 ${nextPromo.current.nextFish} 鱼干`
                          : `装裱晋升 (-${nextPromo.current.nextFish})`}
                  </span>
                </button>
              </div>
            ) : (
              <div className={styles.bookPromoFooter}>
                <div className={styles.bookPromoText}>
                  <div className={styles.bookPromoNext}>
                    {cleanCopy(wbCopy.binder.bondMaxed)} · 朱砂金边知己火漆章
                  </div>
                  <div className={styles.bookPromoDesc}>
                    已完成全部六阶蜕变，永久享有 2.2× 最高吧台小费倍率。
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Calligraphy Nickname Input (R+) */}
          <form className={styles.bookRenameRow} onSubmit={onSaveRename}>
            <span className={styles.bookRenameLabel}>
              {renameUnlocked ? "专属署名" : "晋升至 R · 压纹解锁署名"}
            </span>
            <input
              type="text"
              className={styles.bookRenameInput}
              maxLength={10}
              disabled={!renameUnlocked || renameBusy}
              value={effectiveName}
              onChange={(e) => onChangeRenameDraft(e.target.value)}
              aria-label="小猫专属署名"
            />
            <button
              type="submit"
              className={styles.bookRenameBtn}
              disabled={
                !renameUnlocked ||
                renameBusy ||
                !effectiveName.trim() ||
                effectiveName.trim() === selectedCat.name
              }
            >
              {renameBusy ? "保存中" : "题名"}
            </button>
          </form>
        </div>
      ) : (
        /* Unowned Specimen Archival Rubbing Page */
        <div
          key={selectedTemplate.templateCode}
          className={styles.bookUnownedPage}
          data-dir={specimenDir !== "none" ? specimenDir : undefined}
        >
          <div className={styles.bookRubbingFrame}>
            <svg
              viewBox="0 0 80 80"
              width="64"
              height="64"
              className={styles.bookRubbingSvg}
              aria-hidden="true"
            >
              <circle
                cx="40"
                cy="40"
                r="34"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="3 3"
                opacity="0.45"
              />
              <path
                d="M24 37 L19 19 L34 27 C37.8 25.8 42.2 25.8 46 27 L61 19 L56 37 C59.2 42.6 59.5 51.8 55.2 58 C51.5 62.8 46.4 64.5 40 64.5 C33.6 64.5 28.5 62.8 24.8 58 C20.5 51.8 20.8 42.6 24 37 Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray="3.5 2.8"
                strokeLinejoin="round"
              />
            </svg>
            <div className={styles.bookRubbingNo}>
              {`NO.${String(selectedIdx + 1).padStart(2, "0")}`} ·{" "}
              {selectedTemplate.craftLabel}
            </div>
            <h3 className={styles.bookRubbingTitle}>{wbCopy.binder.lockedName}</h3>
            <p className={styles.bookRubbingSub}>
              {wbCopy.binder.formatLockedSub(selectedTemplate.natureLabel)}
            </p>
            <div className={styles.bookRubbingSpecs}>
              <span>画风：{CAT_STYLE_META[selectedTemplate.artStyle].label}</span>
              <span>·</span>
              <span>偏爱：{selectedTemplate.favoriteFood}</span>
            </div>
            {canPullFree || canPullStamps ? (
              <button
                type="button"
                className={styles.bookPrimaryBtn}
                style={{ marginTop: 6 }}
                onClick={onPullFromLocked}
              >
                <NookIcon name="pack" size={14} />
                <span>现在拆开盲袋结缘</span>
              </button>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
