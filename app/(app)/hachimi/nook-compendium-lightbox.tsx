"use client";

import type React from "react";
import { useEffect, useMemo, useState } from "react";

import { HoloCatCardView, type PromoCeremonyKind } from "@/components/companion/holo-cat-card";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_PROMOTION_TIERS,
  CAT_STYLE_META,
  type OwnedCompanionCat,
  canPromoteCat,
  canRenameCat,
  getCatCraftDisplayLabel,
  getCatTierIndex,
  getCatTierMeta,
  getNextPromotionSpec,
} from "@/lib/nook-catalog";
import styles from "./nook-compendium.module.css";
import {
  LeafTabsBar,
  NookIcon,
  StepTrackBar,
  TideBondMeter,
  cleanCopy,
} from "./nook-moments";

export type NookCompendiumLightboxProps = {
  cat: OwnedCompanionCat;
  ownedIndex: number;
  ownedTotal: number;
  inStudy: boolean;
  inCafe: boolean;
  fish: number;
  muted: boolean;
  promoFace: "front" | "back";
  promoFlash: boolean;
  flippingPromo: boolean;
  promoCeremony: PromoCeremonyKind;
  promoteBusy: boolean;
  renameBusy: boolean;
  renameDraft: string | null;
  dispatchingCatId: string | null;
  onStepOwned: (delta: -1 | 1) => void;
  onToggleFace: () => void;
  onToggleMuted: () => void;
  onDispatchCat: (catId: string, target: "study" | "cafe_auto" | "rest") => void;
  onRunPromotion: () => void;
  onChangeRenameDraft: (next: string) => void;
  onSaveRename: (e: React.FormEvent) => void;
  onClose: () => void;
};

export function NookCompendiumLightbox({
  cat,
  ownedIndex,
  ownedTotal,
  inStudy,
  inCafe,
  fish,
  muted,
  promoFace,
  promoFlash,
  flippingPromo,
  promoCeremony,
  promoteBusy,
  renameBusy,
  renameDraft,
  dispatchingCatId,
  onStepOwned,
  onToggleFace,
  onToggleMuted,
  onDispatchCat,
  onRunPromotion,
  onChangeRenameDraft,
  onSaveRename,
  onClose,
}: NookCompendiumLightboxProps) {
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;
  const [pureInspect, setPureInspect] = useState(false);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (inInput) return;
      if (e.key === "ArrowLeft" && ownedTotal > 1) {
        e.preventDefault();
        onStepOwned(-1);
      } else if (e.key === "ArrowRight" && ownedTotal > 1) {
        e.preventDefault();
        onStepOwned(1);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose, onStepOwned, ownedTotal]);

  const curLoc: "study" | "cafe" | "rest" = inStudy ? "study" : inCafe ? "cafe" : "rest";
  const tierIdx = getCatTierIndex(cat.rarity, cat.hasWaxSeal);
  const tierMeta = getCatTierMeta(cat);
  const nextPromo = getNextPromotionSpec(cat);
  const readyToPromote = canPromoteCat(cat, fish);
  const bondReady = nextPromo ? cat.affection >= nextPromo.current.nextBond : false;
  const renameUnlocked = canRenameCat(cat);
  const effectiveName = renameDraft ?? cat.name;
  const isDispatching = dispatchingCatId === cat.id;
  const craftDisplay = getCatCraftDisplayLabel(cat.rarity, cat.craft, cat.hasWaxSeal);

  return (
    <div
      className={styles.lightboxBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label={`${cat.name} 全屏 3D 猫卡赏玩`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.lightboxTopBar}>
        <div className={styles.lightboxBarGroup}>
          <button
            type="button"
            className={styles.lightboxChip}
            data-active={pureInspect ? "true" : "false"}
            onClick={() => setPureInspect((prev) => !prev)}
          >
            <NookIcon name="sparkle" size={13} />
            <span>{pureInspect ? "显示操控栏" : "纯赏模式"}</span>
          </button>

          <button
            type="button"
            className={styles.lightboxChip}
            disabled={flippingPromo}
            onClick={onToggleFace}
          >
            <span>{promoFace === "back" ? "翻回正面" : "翻转看卡背"}</span>
          </button>

          <button type="button" className={styles.lightboxChip} onClick={onToggleMuted}>
            <span>{muted ? "已静音" : "音效开"}</span>
          </button>
        </div>

        <button type="button" className={styles.lightboxCloseChip} onClick={onClose}>
          <NookIcon name="close" size={13} />
          <span>返回活页册</span>
        </button>
      </div>

      <div className={styles.lightboxBody} data-pure={pureInspect ? "true" : "false"}>
        {/* Full-Size 286x406 3D Holographic Card Stage */}
        <div className={styles.lightboxCardCol}>
          <div className={styles.lightboxCardRow}>
            {ownedTotal > 1 ? (
              <button
                type="button"
                className={styles.lightboxNavArrow}
                onClick={() => onStepOwned(-1)}
                aria-label="上一只已收录小猫"
                title="上一只 (←)"
              >
                <NookIcon name="chevronLeft" size={18} />
              </button>
            ) : null}

            <HoloCatCardView
              cat={cat}
              size="default"
              cardFace={promoFace}
              flipFlash={promoFlash}
              flippingPromo={flippingPromo}
              promoCeremony={promoCeremony}
              animateRise={false}
              onFlipToFront={() => {
                if (promoFace === "back" && !flippingPromo) onToggleFace();
              }}
            />

            {ownedTotal > 1 ? (
              <button
                type="button"
                className={styles.lightboxNavArrow}
                onClick={() => onStepOwned(1)}
                aria-label="下一只已收录小猫"
                title="下一只 (→)"
              >
                <NookIcon name="chevronRight" size={18} />
              </button>
            ) : null}
          </div>

          <div className={styles.lightboxHint}>
            移动指针赏玩 3D 立体光栅 · 已收录 {ownedIndex + 1} / {ownedTotal} · 按 Esc 返回活页册
          </div>
        </div>

        {/* Collapsible Right Permanent Specimen Controls Drawer */}
        <aside className={styles.lightboxDrawer} aria-label="小猫驻留与装裱操控栏">
          <header className={styles.drawerHead}>
            <div>
              <div className={styles.drawerNameRow}>
                <h3 className={styles.drawerName}>{cat.name}</h3>
                {cat.copies > 1 ? <span className={styles.drawerCopies}>×{cat.copies}</span> : null}
              </div>
              <div className={styles.drawerSub}>
                {craftDisplay} · {CAT_STYLE_META[cat.artStyle].label} · 小费{" "}
                {tierMeta.tipMult.toFixed(2).replace(/\.00$/, ".0")}×
              </div>
            </div>
          </header>

          {/* 3-Way Residence Switch */}
          <div className={styles.drawerBlock}>
            <div className={styles.drawerLabelRow}>
              <span>驻留安排</span>
              <span className={styles.drawerSubMuted}>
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
                onDispatchCat(cat.id, next === "cafe" ? "cafe_auto" : next);
              }}
            />
          </div>

          {/* Tide Progress Bond Meter */}
          <div className={styles.drawerTideRow}>
            <TideBondMeter
              current={cat.affection}
              target={tierMeta.nextBond}
              maxed={cat.hasWaxSeal}
            />
            <div className={styles.drawerTideMeta}>
              <div className={styles.drawerTideNums}>
                <span>{cleanCopy(wbCopy.binder.bondLabel)}</span>
                <strong>
                  {Math.min(tierMeta.nextBond, cat.affection)} / {tierMeta.nextBond}
                </strong>
              </div>
              <p className={styles.drawerTideNote}>
                每日来坐 +8 · 首篇日记 +15 · 书房投喂 +15~18
              </p>
            </div>
          </div>

          {/* 6-Step Promotion Ceremony (Fires Directly on Full-Size 3D Card!) */}
          <div className={styles.drawerPromoBox}>
            <StepTrackBar
              total={CAT_PROMOTION_TIERS.length}
              completed={tierIdx + 1}
              currentIdx={tierIdx}
              labels={ladderLabels}
              ariaLabel="六阶装裱晋升进度"
              tone="gold"
            />

            {nextPromo ? (
              <div className={styles.drawerPromoFooter}>
                <div>
                  <div className={styles.drawerPromoTitle}>
                    {nextPromo.current.label} → {nextPromo.next.label}
                  </div>
                  <div className={styles.drawerPromoDesc}>{nextPromo.current.nextDesc}</div>
                </div>
                <button
                  type="button"
                  className={styles.drawerPromoBtn}
                  disabled={!readyToPromote || promoteBusy || flippingPromo}
                  onClick={onRunPromotion}
                >
                  <NookIcon name="sparkle" size={13} />
                  <span>
                    {promoteBusy || flippingPromo
                      ? "升阶中…"
                      : !bondReady
                        ? `差 ${nextPromo.current.nextBond - cat.affection} 好感`
                        : fish < nextPromo.current.nextFish
                          ? `需 ${nextPromo.current.nextFish} 鱼干`
                          : `装裱 (-${nextPromo.current.nextFish})`}
                  </span>
                </button>
              </div>
            ) : (
              <div>
                <div className={styles.drawerPromoTitle}>
                  {cleanCopy(wbCopy.binder.bondMaxed)} · 朱砂金边知己火漆章
                </div>
                <div className={styles.drawerPromoDesc}>
                  已完成全部六阶蜕变，永久享有 2.2× 最高吧台小费倍率。
                </div>
              </div>
            )}
          </div>

          {/* Calligraphy Nickname Form (R+) */}
          <form className={styles.drawerRenameForm} onSubmit={onSaveRename}>
            <span className={styles.drawerRenameLabel}>
              {renameUnlocked ? "专属署名" : "晋升 R 解锁"}
            </span>
            <input
              type="text"
              className={styles.drawerRenameInput}
              maxLength={10}
              disabled={!renameUnlocked || renameBusy}
              value={effectiveName}
              onChange={(e) => onChangeRenameDraft(e.target.value)}
              aria-label="小猫专属署名"
            />
            <button
              type="submit"
              className={styles.drawerRenameBtn}
              disabled={
                !renameUnlocked ||
                renameBusy ||
                !effectiveName.trim() ||
                effectiveName.trim() === cat.name
              }
            >
              {renameBusy ? "保存中" : "题名"}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
