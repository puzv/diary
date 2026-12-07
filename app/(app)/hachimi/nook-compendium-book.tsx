"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  playCardFlipChime,
  readGachaMuted,
  unlockGachaAudio,
  writeGachaMuted,
} from "@/components/companion/gacha-sound";
import { HoloCatCardView, type PromoCeremonyKind } from "@/components/companion/holo-cat-card";
import { isMotionEnabled } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_CARD_POOL,
  MAX_STUDY_CATS,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
  canPromoteCat,
  canRenameCat,
} from "@/lib/nook-catalog";
import { NookCompendiumAltar } from "./nook-compendium-altar";
import { type BinderFilterKey, NookCompendiumBinder } from "./nook-compendium-binder";
import { NookCompendiumLightbox } from "./nook-compendium-lightbox";
import styles from "./nook-compendium.module.css";
import { NookIcon, cleanCopy } from "./nook-moments";

export type CompendiumTab = "binder" | "altar";

export type ArchiveInsertPayload = {
  key: number;
  cat: OwnedCompanionCat;
};

type FlightGeometry = {
  key: number;
  cat: OwnedCompanionCat;
  fx0: number;
  fy0: number;
  fx1: number;
  fy1: number;
  fscale: number;
};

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

  // Full-Size 3D Card Lightbox & Promotion Ceremony state
  const [lightboxCode, setLightboxCode] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => readGachaMuted());
  const [promoFace, setPromoFace] = useState<"front" | "back">("front");
  const [promoFlash, setPromoFlash] = useState(false);
  const [promoCeremony, setPromoCeremony] = useState<PromoCeremonyKind>("none");
  const [flippingPromo, setFlippingPromo] = useState(false);
  const [renameDraft, setRenameDraft] = useState<string | null>(null);

  // New-Cat-to-Sleeve 3D Insertion Ceremony state
  const [prevInsertKey, setPrevInsertKey] = useState<number | null>(archiveInsert?.key ?? null);
  const [receivingCode, setReceivingCode] = useState<string | null>(
    archiveInsert ? archiveInsert.cat.templateCode : null,
  );
  const [landedCode, setLandedCode] = useState<string | null>(null);
  const [flightGeom, setFlightGeom] = useState<FlightGeometry | null>(null);

  // React 19 prop-change state adjustment (avoids synchronous setState inside useEffect)
  if (archiveInsert && archiveInsert.key !== prevInsertKey) {
    const code = archiveInsert.cat.templateCode;
    const poolIdx = Math.max(
      0,
      CAT_CARD_POOL.findIndex((t) => t.templateCode === code),
    );
    setPrevInsertKey(archiveInsert.key);
    setActiveTab("binder");
    setFilter("all");
    setLightboxCode(null);
    setSlideDir("none");
    setPageIdx(Math.floor(poolIdx / perPage));
    setReceivingCode(code);
    setLandedCode(null);
    setFlightGeom(null);
  }

  const [closing, setClosing] = useState(false);

  // Refs for stable close lifecycle (immune to parent re-renders from roaming Study cats!)
  const onCloseRef = useRef(onClose);
  const onInsertDoneRef = useRef(onArchiveInsertComplete);
  const mutedRef = useRef(muted);
  const lightboxOpenRef = useRef(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const promoFlashTimerRef = useRef<number | null>(null);
  const ceremonyTimerRef = useRef<number | null>(null);
  const flightTimerRef = useRef<number | null>(null);
  const landedTimerRef = useRef<number | null>(null);
  const handledInsertKeyRef = useRef<number | null>(null);
  const pocketRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onInsertDoneRef.current = onArchiveInsertComplete;
  }, [onArchiveInsertComplete]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    lightboxOpenRef.current = Boolean(lightboxCode);
  }, [lightboxCode]);

  // Responsive 9/page on mobile (< 880px) vs 18/spread on desktop (>= 880px)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 879px)");
    const sync = () => setPerPage(mq.matches ? 9 : 18);
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const registerPocketRef = useCallback((templateCode: string, el: HTMLDivElement | null) => {
    if (el) pocketRefs.current.set(templateCode, el);
    else pocketRefs.current.delete(templateCode);
  }, []);

  const filteredEntries = useMemo(() => {
    return CAT_CARD_POOL.map((tpl, poolIdx) => ({ tpl, poolIdx })).filter(({ tpl }) => {
      const owned = ownedByTemplate.get(tpl.templateCode);
      if (filter === "owned") return Boolean(owned);
      if (filter === "promotable") return Boolean(owned && canPromoteCat(owned, fish));
      if (filter === "journal" || filter === "pixel" || filter === "collage") {
        return tpl.artStyle === filter;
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
      if (e.key === "Escape" && !lightboxOpenRef.current) {
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestClose]);

  // Strict unmount-only timer cleanup — NEVER runs on parent re-renders!
  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      if (promoFlashTimerRef.current) window.clearTimeout(promoFlashTimerRef.current);
      if (ceremonyTimerRef.current) window.clearTimeout(ceremonyTimerRef.current);
      if (flightTimerRef.current) window.clearTimeout(flightTimerRef.current);
      if (landedTimerRef.current) window.clearTimeout(landedTimerRef.current);
    };
  }, []);

  // Schedule 3D New-Cat-to-Sleeve flight measurement strictly in rAF/timeout callbacks
  useEffect(() => {
    if (!archiveInsert || handledInsertKeyRef.current === archiveInsert.key) return;
    handledInsertKeyRef.current = archiveInsert.key;

    const code = archiveInsert.cat.templateCode;
    if (flightTimerRef.current) window.clearTimeout(flightTimerRef.current);
    if (landedTimerRef.current) window.clearTimeout(landedTimerRef.current);

    let raf1 = 0;
    let raf2 = 0;

    raf1 = window.requestAnimationFrame(() => {
      if (!isMotionEnabled()) {
        setReceivingCode(null);
        setFlightGeom(null);
        setLandedCode(code);
        landedTimerRef.current = window.setTimeout(() => {
          setLandedCode(null);
          onInsertDoneRef.current?.();
        }, 1100);
        return;
      }

      raf2 = window.requestAnimationFrame(() => {
        const el = pocketRefs.current.get(code);
        if (!el) {
          setReceivingCode(null);
          setLandedCode(code);
          onInsertDoneRef.current?.();
          return;
        }
        const rect = el.getBoundingClientRect();
        const fx0 = window.innerWidth * 0.5;
        const fy0 = window.innerHeight * 0.5;
        const fx1 = rect.left + rect.width * 0.5;
        const fy1 = rect.top + rect.height * 0.5;
        const fscale = Math.max(0.28, Math.min(0.84, rect.width / 220));

        setFlightGeom({
          key: archiveInsert.key,
          cat: archiveInsert.cat,
          fx0,
          fy0,
          fx1,
          fy1,
          fscale,
        });

        flightTimerRef.current = window.setTimeout(() => {
          setFlightGeom(null);
          setReceivingCode(null);
          setLandedCode(code);
          playCardFlipChime(archiveInsert.cat.craft, mutedRef.current);

          landedTimerRef.current = window.setTimeout(() => {
            setLandedCode(null);
            onInsertDoneRef.current?.();
          }, 920);
        }, 660);
      });
    });

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [archiveInsert]);

  function clearPromoTimers() {
    if (promoFlashTimerRef.current) {
      window.clearTimeout(promoFlashTimerRef.current);
      promoFlashTimerRef.current = null;
    }
    if (ceremonyTimerRef.current) {
      window.clearTimeout(ceremonyTimerRef.current);
      ceremonyTimerRef.current = null;
    }
  }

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

  function openLightboxForCat(templateCode: string) {
    if (closingRef.current) return;
    clearPromoTimers();
    setLightboxCode(templateCode);
    setRenameDraft(null);
    setPromoFace("front");
    setPromoFlash(false);
    setPromoCeremony("none");
  }

  const lightboxCat = lightboxCode ? (ownedByTemplate.get(lightboxCode) ?? null) : null;
  const lightboxOwnedIdx = lightboxCat
    ? Math.max(
        0,
        orderedOwnedCats.findIndex((c) => c.id === lightboxCat.id),
      )
    : 0;

  const handleStepOwnedInLightbox = useCallback(
    (delta: -1 | 1) => {
      if (flippingPromo || orderedOwnedCats.length <= 1 || !lightboxCat) return;
      const nextIdx =
        (lightboxOwnedIdx + delta + orderedOwnedCats.length) % orderedOwnedCats.length;
      const target = orderedOwnedCats[nextIdx];
      if (!target) return;
      clearPromoTimers();
      setLightboxCode(target.templateCode);
      setRenameDraft(null);
      setPromoFace("front");
      setPromoFlash(false);
      setPromoCeremony("none");
    },
    [flippingPromo, lightboxCat, lightboxOwnedIdx, orderedOwnedCats],
  );

  function toggleMuted() {
    setMuted((prev) => {
      const next = !prev;
      writeGachaMuted(next);
      return next;
    });
  }

  async function handleRunPromotion() {
    if (
      !lightboxCat ||
      promoteBusy ||
      flippingPromo ||
      closingRef.current ||
      !canPromoteCat(lightboxCat, fish)
    ) {
      return;
    }
    unlockGachaAudio(muted);
    const prevWaxSeal = lightboxCat.hasWaxSeal;
    clearPromoTimers();
    setFlippingPromo(true);
    setPromoFlash(false);
    setPromoCeremony("none");
    setPromoFace("back");

    const minDelay = new Promise<void>((resolve) => {
      window.setTimeout(resolve, isMotionEnabled() ? 360 : 0);
    });
    const [updated] = await Promise.all([onPromoteCat(lightboxCat.id), minDelay]);

    setPromoFace("front");
    if (updated) {
      playCardFlipChime(updated.craft, muted);
      if (isMotionEnabled()) {
        setPromoFlash(true);
        const ceremony: PromoCeremonyKind =
          !prevWaxSeal && updated.hasWaxSeal ? "wax-seal" : "tier-up";
        setPromoCeremony(ceremony);
        promoFlashTimerRef.current = window.setTimeout(() => setPromoFlash(false), 880);
        ceremonyTimerRef.current = window.setTimeout(() => setPromoCeremony("none"), 960);
      }
    }
    setFlippingPromo(false);
  }

  async function handleSaveRename(e: React.FormEvent) {
    e.preventDefault();
    if (!lightboxCat || !canRenameCat(lightboxCat) || renameBusy) return;
    const effective = (renameDraft ?? lightboxCat.name).trim();
    if (!effective || effective === lightboxCat.name) return;
    const ok = await onRenameCat(lightboxCat.id, effective);
    if (ok) {
      setRenameDraft(null);
    }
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
        if (e.target === e.currentTarget && !lightboxCat) requestClose();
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

              <button type="button" className={styles.chromeBtn} onClick={toggleMuted}>
                <span>{muted ? "静音" : "音效"}</span>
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
              onOpenCat={openLightboxForCat}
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
      {lightboxCat ? (
        <NookCompendiumLightbox
          cat={lightboxCat}
          ownedIndex={lightboxOwnedIdx}
          ownedTotal={orderedOwnedCats.length}
          inStudy={studySet.has(lightboxCat.id)}
          inCafe={barSet.has(lightboxCat.id)}
          fish={fish}
          muted={muted}
          promoFace={promoFace}
          promoFlash={promoFlash}
          flippingPromo={flippingPromo}
          promoCeremony={promoCeremony}
          promoteBusy={promoteBusy}
          renameBusy={renameBusy}
          renameDraft={renameDraft}
          dispatchingCatId={dispatchingCatId}
          onStepOwned={handleStepOwnedInLightbox}
          onToggleFace={() => {
            if (!flippingPromo) setPromoFace((f) => (f === "front" ? "back" : "front"));
          }}
          onToggleMuted={toggleMuted}
          onDispatchCat={onDispatchCat}
          onRunPromotion={() => {
            void handleRunPromotion();
          }}
          onChangeRenameDraft={setRenameDraft}
          onSaveRename={(e) => {
            void handleSaveRename(e);
          }}
          onClose={() => {
            clearPromoTimers();
            setLightboxCode(null);
            setRenameDraft(null);
            setPromoFace("front");
            setPromoFlash(false);
            setPromoCeremony("none");
          }}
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
