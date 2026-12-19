"use client";

import React from "react";

import { GachaCardMiniThumb } from "@/components/companion/gacha-card-art";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_CARD_POOL,
  CAT_STYLE_META,
  type CatCardTemplate,
  type OwnedCompanionCat,
  canPromoteCat,
} from "@/lib/nook-catalog";
import styles from "./nook-compendium.module.css";
import { NookIcon, cleanCopy } from "./nook-moments";

export type BinderFilterKey =
  | "all"
  | "owned"
  | "promotable"
  | "journal"
  | "pixel"
  | "UR"
  | "SSR"
  | "SR"
  | "R"
  | "N";

const FILTER_OPTIONS: ReadonlyArray<{ id: BinderFilterKey; label: string }> = [
  { id: "all", label: "全部" },
  { id: "owned", label: "已收录" },
  { id: "promotable", label: "可装裱" },
  { id: "journal", label: "手账淡彩" },
  { id: "pixel", label: "复古像素" },
  { id: "UR", label: "UR" },
  { id: "SSR", label: "SSR" },
  { id: "SR", label: "SR" },
  { id: "R", label: "R" },
  { id: "N", label: "N" },
];

export type NookCompendiumBinderProps = {
  filteredEntries: ReadonlyArray<{ tpl: CatCardTemplate; poolIdx: number }>;
  ownedByTemplate: ReadonlyMap<string, OwnedCompanionCat>;
  studySet: ReadonlySet<string>;
  barSet: ReadonlySet<string>;
  fish: number;
  filter: BinderFilterKey;
  pageIdx: number;
  totalPages: number;
  perPage: number;
  slideDir: "none" | "next" | "prev";
  slideKey: number;
  receivingCode: string | null;
  landedCode: string | null;
  registerPocketRef: (templateCode: string, el: HTMLDivElement | null) => void;
  onChangeFilter: (next: BinderFilterKey) => void;
  onStepPage: (delta: -1 | 1) => void;
  onOpenCat: (templateCode: string) => void;
  onGoAltar: () => void;
};

export function NookCompendiumBinder({
  filteredEntries,
  ownedByTemplate,
  studySet,
  barSet,
  fish,
  filter,
  pageIdx,
  totalPages,
  perPage,
  slideDir,
  slideKey,
  receivingCode,
  landedCode,
  registerPocketRef,
  onChangeFilter,
  onStepPage,
  onOpenCat,
  onGoAltar,
}: NookCompendiumBinderProps) {
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;
  const start = pageIdx * perPage;
  const pageSlice = filteredEntries.slice(start, start + perPage);
  const leftNine = pageSlice.slice(0, 9);
  const rightNine = perPage > 9 ? pageSlice.slice(9, 18) : [];

  const renderSleeveSlot = (
    entry: { tpl: CatCardTemplate; poolIdx: number } | undefined,
    slotKey: string,
  ) => {
    if (!entry) {
      return (
        <div key={slotKey} className={styles.sleeveSlotWrap}>
          <div className={styles.pocketEmpty} aria-hidden="true">
            预留卡膜
          </div>
        </div>
      );
    }

    const { tpl, poolIdx } = entry;
    const owned = ownedByTemplate.get(tpl.templateCode);
    const isReceiving = receivingCode === tpl.templateCode;
    const isLanded = landedCode === tpl.templateCode;
    const noStr = `No.${String(poolIdx + 1).padStart(CAT_CARD_POOL.length >= 100 ? 3 : 2, "0")}`;

    // During 3D new-cat flight, keep target pocket in glowing golden receiving state until landing!
    if (!owned || isReceiving) {
      return (
        <div
          key={tpl.templateCode}
          ref={(el) => registerPocketRef(tpl.templateCode, el)}
          className={styles.sleeveSlotWrap}
          data-receiving={isReceiving ? "true" : undefined}
        >
          <button
            type="button"
            className={styles.pocketLocked}
            onClick={onGoAltar}
            title={isReceiving ? "新猫正在入册…" : "前往伴读拆包台结缘"}
          >
            <div className={styles.pocketLockedHead}>
              <span>{noStr}</span>
              <span>{tpl.rarity}</span>
            </div>
            <div className={styles.pocketLockedBody}>
              <svg viewBox="0 0 48 48" width="32" height="32" aria-hidden="true">
                <path
                  d="M14 22 L11 11 L20 16 C22.5 15.2 25.5 15.2 28 16 L37 11 L34 22 C36 25.5 36.2 31.5 33.5 35.5 C31.2 38.5 28 39.5 24 39.5 C20 39.5 16.8 38.5 14.5 35.5 C11.8 31.5 12 25.5 14 22 Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeDasharray="2.5 2.4"
                  strokeLinejoin="round"
                />
              </svg>
              <span className={styles.pocketLockedName}>
                {isReceiving ? "正在归档入册…" : wbCopy.binder.lockedName}
              </span>
              <span className={styles.pocketLockedHint}>
                {isReceiving ? tpl.defaultName : `${tpl.natureLabel} · 去拆包`}
              </span>
            </div>
            <span className={styles.pocketLockedHint}>
              {CAT_STYLE_META[tpl.artStyle].label}
            </span>
          </button>
        </div>
      );
    }

    const inStudy = studySet.has(owned.id);
    const inCafe = barSet.has(owned.id);
    const ready = canPromoteCat(owned, fish);

    return (
      <div
        key={tpl.templateCode}
        ref={(el) => registerPocketRef(tpl.templateCode, el)}
        className={styles.sleeveSlotWrap}
        data-landed={isLanded ? "true" : undefined}
      >
        <button
          type="button"
          className={styles.pocketCard}
          data-craft={owned.craft}
          onClick={() => onOpenCat(tpl.templateCode)}
          aria-label={`放大赏玩 ${owned.name}（${owned.hasWaxSeal ? "UR+" : owned.rarity}）`}
        >
          <div className={styles.pocketTopRow}>
            <span className={styles.pocketNo}>{noStr}</span>
            <span className={styles.pocketTier} data-rarity={owned.rarity}>
              {owned.hasWaxSeal ? "UR+" : owned.rarity}
            </span>
          </div>

          <div className={styles.pocketThumbWindow}>
            <GachaCardMiniThumb template={tpl} craftOverride={owned.craft} />
            {ready ? <span className={styles.pocketPromoDot} title="好感已满，可装裱晋升" /> : null}
            {inStudy ? (
              <span className={`${styles.pocketStatusChip} ${styles.pocketStatusStudy}`}>
                {cleanCopy(wbCopy.binder.locStudy)}
              </span>
            ) : inCafe ? (
              <span className={`${styles.pocketStatusChip} ${styles.pocketStatusCafe}`}>
                {cleanCopy(wbCopy.binder.locCafe)}
              </span>
            ) : null}
          </div>

          <div className={styles.pocketBottomPlaque}>
            <span className={styles.pocketName}>{owned.name}</span>
            <span className={styles.pocketStyleTag}>
              {CAT_STYLE_META[tpl.artStyle].label.slice(0, 2)}
            </span>
          </div>

          <div className={styles.pocketGloss} aria-hidden="true" />
          <div className={styles.pocketSweep} aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <div className={styles.viewPane}>
      {/* Series, Filter Chips & Spread Pager */}
      <div className={styles.binderToolbar}>
        <div className={styles.filterGroup} role="group" aria-label="图鉴筛选">
          <span className={styles.seriesPill}>第 01 辑 · {CAT_CARD_POOL.length} 只</span>
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={styles.filterChip}
              data-active={filter === opt.id ? "true" : "false"}
              onClick={() => onChangeFilter(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className={styles.pagerGroup}>
          <button
            type="button"
            className={styles.pagerBtn}
            disabled={pageIdx <= 0}
            onClick={() => onStepPage(-1)}
            aria-label="上一跨页"
          >
            <NookIcon name="chevronLeft" size={13} />
            <span>上一页</span>
          </button>
          <span className={styles.pagerReadout}>
            第 {pageIdx + 1} / {totalPages} 页
          </span>
          <button
            type="button"
            className={styles.pagerBtn}
            disabled={pageIdx >= totalPages - 1}
            onClick={() => onStepPage(1)}
            aria-label="下一跨页"
          >
            <span>下一页</span>
            <NookIcon name="chevronRight" size={13} />
          </button>
        </div>
      </div>

      {/* Physical 3x3 + 3x3 Loose-Leaf Binder Spread with 3D Brass Rings */}
      <div
        key={`spread-${slideKey}`}
        className={styles.binderSpread}
        data-slide={slideDir !== "none" ? slideDir : undefined}
      >
        <section className={`${styles.sleevePage} ${styles.sleevePageLeft}`} aria-label="左页九宫格卡膜">
          <div className={styles.pageFolioRow}>
            <span>
              SLEEVE {String(start + 1).padStart(2, "0")}–{String(start + 9).padStart(2, "0")}
            </span>
            <span>点击猫卡全屏 3D 赏玩与装裱</span>
          </div>
          <div className={styles.sleeveGrid}>
            {Array.from({ length: 9 }, (_, i) => renderSleeveSlot(leftNine[i], `L-${pageIdx}-${i}`))}
          </div>
        </section>

        <div className={styles.binderRingsSpine} aria-hidden="true">
          <span className={styles.binderRingUnit} />
          <span className={styles.binderRingUnit} />
          <span className={styles.binderRingUnit} />
        </div>

        <section className={`${styles.sleevePage} ${styles.sleevePageRight}`} aria-label="右页九宫格卡膜">
          <div className={styles.pageFolioRow}>
            <span>
              SLEEVE {String(start + 10).padStart(2, "0")}–{String(start + 18).padStart(2, "0")}
            </span>
            <span>SERIES 01 · ARCHIVAL FOLIO</span>
          </div>
          <div className={styles.sleeveGrid}>
            {Array.from({ length: 9 }, (_, i) => renderSleeveSlot(rightNine[i], `R-${pageIdx}-${i}`))}
          </div>
        </section>
      </div>
    </div>
  );
}
