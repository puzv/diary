"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { HoloCatCardView } from "@/components/companion/holo-cat-card";
import { isMotionEnabled } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_CARD_POOL,
  MAX_STUDY_CATS,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
  canPromoteCat,
} from "@/lib/nook-catalog";
import { NookCompendiumAltar } from "./nook-compendium-altar";
import { type BinderFilterKey, NookCompendiumBinder } from "./nook-compendium-binder";
import { NookCompendiumLightbox } from "./nook-compendium-lightbox";
import styles from "./nook-compendium.module.css";
import { NookIcon, cleanCopy } from "./nook-moments";
import {
  type ArchiveInsertPayload,
  useCompendiumArchiveFlight,
} from "./use-compendium-archive-flight";
import { useCompendiumLightbox } from "./use-compendium-lightbox";

export type CompendiumTab = "binder" | "altar";
export type { ArchiveInsertPayload };

export type NookCompendiumBookProps = {
  initialTab?: CompendiumTab;
  archiveInsert?: ArchiveInsertPayload | null;
  stamps: number;
  fish: number;
  unopenedPacks: number;
  cats: readonly OwnedCompanionCat[];
  studyCatIds: readonly string[];
  barSlots: readonly [string | null, string | null];
  pullingPack: boolean;
  dispatchingCatId: string | null;
  promoteBusy: boolean;
  renameBusy: boolean;
  onPullPack: (payMode: "pack" | "stamps") => void;
  onDispatchCat: (catId: string, target: "study" | "cafe_auto" | "rest") => void;
  onPromoteCat: (catId: string) => Promise<OwnedCompanionCat | null>;
  onRenameCat: (catId: string, nextName: string) => Promise<boolean>;
  onArchiveInsertComplete?: () => void;
  onClose: () => void;
};

export function NookCompendiumBook({
  initialTab = "binder",
  archiveInsert = null,
  stamps,
  fish,
  unopenedPacks,
  cats,
  studyCatIds,
  barSlots,
  pullingPack,
  dispatchingCatId,
  promoteBusy,
  renameBusy,
  onPullPack,
  onDispatchCat,
  onPromoteCat,
  onRenameCat,
  onArchiveInsertComplete,
  onClose,
}: NookCompendiumBookProps) {
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;

  const ownedByTemplate = useMemo(
    () => new Map(cats.map((cat) => [cat.templateCode, cat])),
    [cats],
  );
  const studySet = useMemo(() => new Set(studyCatIds), [studyCatIds]);
  const barSet = useMemo(
    () => new Set(barSlots.filter((id): id is string => Boolean(id))),
    [barSlots],
  );

  // Ordered owned list matching catalog order for Prev/Next stepping in Full-Size Lightbox
  const orderedOwnedCats = useMemo(
    () =>
      CAT_CARD_POOL.map((tpl) => ownedByTemplate.get(tpl.templateCode)).filter(
        (c): c is OwnedCompanionCat => Boolean(c),
      ),
    [ownedByTemplate],
  );

  const initialInsertPage = useMemo(() => {
    if (!archiveInsert) return 0;
    const poolIdx = Math.max(
      0,
      CAT_CARD_POOL.findIndex((t) => t.templateCode === archiveInsert.cat.templateCode),
    );
    const initialPer =
      typeof window !== "undefined" && window.matchMedia("(max-width: 879px)").matches ? 9 : 18;
    return Math.floor(poolIdx / initialPer);
  }, [archiveInsert]);

  const [activeTab, setActiveTab] = useState<CompendiumTab>(
    archiveInsert ? "binder" : initialTab,
  );
  const [filter, setFilter] = useState<BinderFilterKey>("all");
  const [perPage, setPerPage] = useState<number>(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 879px)").matches ? 9 : 18,
  );
  const [pageIdx, setPageIdx] = useState<number>(initialInsertPage);
  const [slideDir, setSlideDir] = useState<"none" | "next" | "prev">("none");
  const [slideKey, setSlideKey] = useState<number>(0);
  const [closing, setClosing] = useState(false);

  const onCloseRef = useRef(onClose);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const lightbox = useCompendiumLightbox({
    ownedByTemplate,
    orderedOwnedCats,
    fish,
    promoteBusy,
    renameBusy,
    closingRef,
    onPromoteCat,
    onRenameCat,
  });

  const { receivingCode, landedCode, flightGeom, registerPocketRef } =
    useCompendiumArchiveFlight({
      archiveInsert,
      perPage,
      mutedRef: lightbox.mutedRef,
      onArchiveInsertComplete,
      onResetForInsert: (targetPageIdx) => {
        setActiveTab("binder");
        setFilter("all");
        lightbox.setLightboxCode(null);
        setSlideDir("none");
        setPageIdx(targetPageIdx);
      },
    });

  // Responsive 9/page on mobile (< 880px) vs 18/spread on desktop (>= 880px)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 879px)");
    const sync = () => setPerPage(mq.matches ? 9 : 18);
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const filteredEntries = useMemo(() => {
    return CAT_CARD_POOL.map((tpl, poolIdx) => ({ tpl, poolIdx })).filter(({ tpl }) => {
      const owned = ownedByTemplate.get(tpl.templateCode);
      if (filter === "owned") return Boolean(owned);
      if (filter === "promotable") return Boolean(owned && canPromoteCat(owned, fish));
      if (filter === "journal" || filter === "pixel") {
        return tpl.artStyle === filter;
      }
      if (filter === "UR" || filter === "SSR" || filter === "SR" || filter === "R" || filter === "N") {
        return (owned?.rarity ?? tpl.rarity) === filter;
      }
      return true;
    });
  }, [filter, fish, ownedByTemplate]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / perPage));
  const safePageIdx = Math.min(pageIdx, totalPages - 1);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (!isMotionEnabled()) {
      onCloseRef.current();
      return;
    }
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, 160);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !lightbox.lightboxOpenRef.current) {
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox.lightboxOpenRef, requestClose]);

  function handleChangeFilter(next: BinderFilterKey) {
    setFilter(next);
    setPageIdx(0);
    setSlideDir("none");
  }

  function handleStepPage(delta: -1 | 1) {
    const next = Math.max(0, Math.min(totalPages - 1, safePageIdx + delta));
    if (next === safePageIdx) return;
    setSlideDir(delta > 0 ? "next" : "prev");
    setSlideKey((k) => k + 1);
    setPageIdx(next);
  }

  const stampReady = stamps >= STAMP_PACK_COST;

  return (
    <div
      className={styles.bookBackdrop}
      data-closing={closing ? "true" : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={cleanCopy(wbCopy.tabPacks)}
      onClick={(e) => {
        if (e.target === e.currentTarget && !lightbox.lightboxCat) requestClose();
      }}
    >
      <div className={styles.binderStage3d}>
        <div className={styles.binderHardcover}>
          <span className={styles.binderRibbon} aria-hidden="true" />

          {/* Top Leather Chrome Bar: Split C+D Mode Switch + Folio Counters + Close */}
          <header className={styles.topChrome}>
            <div className={styles.modeSegment} role="tablist" aria-label="猫册与拆包台切换">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "binder"}
                className={styles.modeTabBtn}
                data-active={activeTab === "binder" ? "true" : "false"}
                onClick={() => setActiveTab("binder")}
              >
                <NookIcon name="book" size={14} />
                <span>九宫格活页册</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "altar"}
                className={styles.modeTabBtn}
                data-active={activeTab === "altar" ? "true" : "false"}
                onClick={() => setActiveTab("altar")}
              >
                <NookIcon name="pack" size={14} />
                <span>伴读拆包台</span>
                {unopenedPacks > 0 ? (
                  <span className={styles.tabBadgeGreen}>×{unopenedPacks}</span>
                ) : stampReady ? (
                  <span className={styles.tabBadgeGold}>可兑</span>
                ) : null}
              </button>
            </div>

            <div className={styles.chromeMeta}>
              <div className={styles.folioStats}>
                <span>
                  已收录 {cats.length}/{CAT_CARD_POOL.length}
                </span>
                <span>·</span>
                <span>
                  书房 {studyCatIds.length}/{MAX_STUDY_CATS}
                </span>
                <span>·</span>
                <span>吧台 {barSet.size}/2</span>
              </div>

              <button type="button" className={styles.chromeBtn} onClick={lightbox.toggleMuted}>
                <span>{lightbox.muted ? "静音" : "音效"}</span>
              </button>

              <button
                type="button"
                className={styles.chromeCloseBtn}
                onClick={requestClose}
                aria-label="合上活页猫册"
              >
                <NookIcon name="close" size={13} />
                <span>合上</span>
              </button>
            </div>
          </header>

          {/* Active Workspace: 3x3 Loose-Leaf TCG Binder OR 3D Pack Altar */}
          {activeTab === "binder" ? (
            <NookCompendiumBinder
              filteredEntries={filteredEntries}
              ownedByTemplate={ownedByTemplate}
              studySet={studySet}
              barSet={barSet}
              fish={fish}
              filter={filter}
              pageIdx={safePageIdx}
              totalPages={totalPages}
              perPage={perPage}
              slideDir={slideDir}
              slideKey={slideKey}
              receivingCode={receivingCode}
              landedCode={landedCode}
              registerPocketRef={registerPocketRef}
              onChangeFilter={handleChangeFilter}
              onStepPage={handleStepPage}
              onOpenCat={lightbox.openLightboxForCat}
              onGoAltar={() => setActiveTab("altar")}
            />
          ) : (
            <NookCompendiumAltar
              stamps={stamps}
              unopenedPacks={unopenedPacks}
              pullingPack={pullingPack}
              onPullPack={onPullPack}
            />
          )}
        </div>
      </div>

      {/* Full-Size 3D Card Lightbox (Pack-Reveal Scale + Collapsible Control Drawer) */}
      {lightbox.lightboxCat ? (
        <NookCompendiumLightbox
          cat={lightbox.lightboxCat}
          ownedIndex={lightbox.lightboxOwnedIdx}
          ownedTotal={orderedOwnedCats.length}
          inStudy={studySet.has(lightbox.lightboxCat.id)}
          inCafe={barSet.has(lightbox.lightboxCat.id)}
          fish={fish}
          muted={lightbox.muted}
          promoFace={lightbox.promoFace}
          promoFlash={lightbox.promoFlash}
          flippingPromo={lightbox.flippingPromo}
          promoCeremony={lightbox.promoCeremony}
          promoteBusy={promoteBusy}
          renameBusy={renameBusy}
          renameDraft={lightbox.renameDraft}
          dispatchingCatId={dispatchingCatId}
          onStepOwned={lightbox.handleStepOwnedInLightbox}
          onToggleFace={lightbox.togglePromoFace}
          onToggleMuted={lightbox.toggleMuted}
          onDispatchCat={onDispatchCat}
          onRunPromotion={() => {
            void lightbox.handleRunPromotion();
          }}
          onChangeRenameDraft={lightbox.setRenameDraft}
          onSaveRename={(e) => {
            void lightbox.handleSaveRename(e);
          }}
          onClose={lightbox.closeLightbox}
        />
      ) : null}

      {/* 3D Flying New-Cat Card Gliding into Exact Target 3x3 Sleeve Pocket */}
      {flightGeom ? (
        <div className={styles.archiveFlightLayer} aria-hidden="true">
          <div
            key={flightGeom.key}
            className={styles.archiveFlightCard}
            style={
              {
                "--fx0": `${flightGeom.fx0.toFixed(1)}px`,
                "--fy0": `${flightGeom.fy0.toFixed(1)}px`,
                "--fx1": `${flightGeom.fx1.toFixed(1)}px`,
                "--fy1": `${flightGeom.fy1.toFixed(1)}px`,
                "--fscale": flightGeom.fscale.toFixed(3),
              } as React.CSSProperties
            }
          >
            <HoloCatCardView
              cat={flightGeom.cat}
              size="book"
              cardFace="front"
              animateRise={false}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
