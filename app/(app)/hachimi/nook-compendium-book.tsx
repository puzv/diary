"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { GachaCardMiniThumb } from "@/components/companion/gacha-card-art";
import {
  playCardFlipChime,
  readGachaMuted,
  unlockGachaAudio,
  writeGachaMuted,
} from "@/components/companion/gacha-sound";
import { HoloCatCardView, type PromoCeremonyKind } from "@/components/companion/holo-cat-card";
import { NookBoosterPackSvg } from "@/components/companion/nook-cat-art";
import { isMotionEnabled } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_CARD_POOL,
  CAT_PROMOTION_TIERS,
  CAT_STYLE_META,
  MAX_STUDY_CATS,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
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

export type NookCompendiumBookProps = {
  initialTemplateCode?: string;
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
  onClose: () => void;
};

export function NookCompendiumBook({
  initialTemplateCode,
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

  const defaultTemplateCode = useMemo(() => {
    if (initialTemplateCode && CAT_CARD_POOL.some((t) => t.templateCode === initialTemplateCode)) {
      return initialTemplateCode;
    }
    const leadStudy = studyCatIds
      .map((id) => cats.find((c) => c.id === id))
      .find((c): c is OwnedCompanionCat => Boolean(c));
    if (leadStudy) return leadStudy.templateCode;
    if (cats[0]) return cats[0].templateCode;
    return CAT_CARD_POOL[0].templateCode;
  }, [cats, initialTemplateCode, studyCatIds]);

  const [selectedCode, setSelectedCode] = useState<string>(defaultTemplateCode);
  // Mobile single-page handheld book mode ("index" first so packs + all 10 slots are immediately visible)
  const [mobilePage, setMobilePage] = useState<"index" | "specimen">("index");
  const [muted, setMuted] = useState<boolean>(() => readGachaMuted());
  const [promoFace, setPromoFace] = useState<"front" | "back">("front");
  const [promoFlash, setPromoFlash] = useState(false);
  const [promoCeremony, setPromoCeremony] = useState<PromoCeremonyKind>("none");
  const [flippingPromo, setFlippingPromo] = useState(false);
  const [renameDraft, setRenameDraft] = useState<string | null>(null);
  const [pageTurn, setPageTurn] = useState<{ key: number; dir: "next" | "prev" } | null>(null);
  const [specimenDir, setSpecimenDir] = useState<"none" | "next" | "prev">("none");
  const [closing, setClosing] = useState(false);

  const backdropRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const turnSeqRef = useRef(0);
  const turnTimerRef = useRef<number | null>(null);
  const promoFlashTimerRef = useRef<number | null>(null);
  const ceremonyTimerRef = useRef<number | null>(null);
  const slotRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const ringRef = useRef<HTMLSpanElement | null>(null);

  const selectedIdx = Math.max(
    0,
    CAT_CARD_POOL.findIndex((t) => t.templateCode === selectedCode),
  );
  const selectedTemplate = CAT_CARD_POOL[selectedIdx] ?? CAT_CARD_POOL[0];
  const selectedCat = ownedByTemplate.get(selectedTemplate.templateCode) ?? null;

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    if (!isMotionEnabled()) {
      closingRef.current = true;
      onClose();
      return;
    }
    closingRef.current = true;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 160);
  }, [onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      if (promoFlashTimerRef.current) window.clearTimeout(promoFlashTimerRef.current);
      if (ceremonyTimerRef.current) window.clearTimeout(ceremonyTimerRef.current);
    };
  }, [requestClose]);

  // Sync Plan Picker sliding ring to active specimen plate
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
  }, [selectedIdx, cats.length, mobilePage]);

  const stampProgress = Math.min(STAMP_PACK_COST, stamps);
  const canPullFree = unopenedPacks > 0 && !pullingPack;
  const canPullStamps = stamps >= STAMP_PACK_COST && !pullingPack;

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

  function trigger3dPageTurn(dir: "next" | "prev") {
    if (!isMotionEnabled()) return;
    if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
    const key = ++turnSeqRef.current;
    setPageTurn({ key, dir });
    turnTimerRef.current = window.setTimeout(() => {
      setPageTurn((cur) => (cur?.key === key ? null : cur));
    }, 460);
  }

  function handleSelectTemplate(code: string, switchMobileToSpecimen = true) {
    if (flippingPromo || closingRef.current) return;
    const nextIdx = CAT_CARD_POOL.findIndex((t) => t.templateCode === code);
    const dir: "next" | "prev" = nextIdx >= selectedIdx ? "next" : "prev";
    if (code !== selectedCode || (switchMobileToSpecimen && mobilePage === "index")) {
      trigger3dPageTurn(dir);
      setSpecimenDir(dir);
    }
    clearPromoTimers();
    setSelectedCode(code);
    setRenameDraft(null);
    setPromoFace("front");
    setPromoFlash(false);
    setPromoCeremony("none");
    if (switchMobileToSpecimen) {
      setMobilePage("specimen");
      backdropRef.current?.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }

  function stepSpecimen(delta: -1 | 1) {
    if (flippingPromo || closingRef.current) return;
    const total = CAT_CARD_POOL.length;
    const nextIdx = (selectedIdx + delta + total) % total;
    const target = CAT_CARD_POOL[nextIdx];
    if (!target) return;
    const dir: "next" | "prev" = delta > 0 ? "next" : "prev";
    trigger3dPageTurn(dir);
    setSpecimenDir(dir);
    clearPromoTimers();
    setSelectedCode(target.templateCode);
    setRenameDraft(null);
    setPromoFace("front");
    setPromoFlash(false);
    setPromoCeremony("none");
  }

  function toggleMuted() {
    setMuted((prev) => {
      const next = !prev;
      writeGachaMuted(next);
      return next;
    });
  }

  async function handleRunPromotion() {
    if (
      !selectedCat ||
      promoteBusy ||
      flippingPromo ||
      closingRef.current ||
      !canPromoteCat(selectedCat, fish)
    ) {
      return;
    }
    unlockGachaAudio(muted);
    const prevWaxSeal = selectedCat.hasWaxSeal;
    clearPromoTimers();
    setFlippingPromo(true);
    setPromoFlash(false);
    setPromoCeremony("none");
    setPromoFace("back");

    const minDelay = new Promise<void>((resolve) => {
      window.setTimeout(resolve, isMotionEnabled() ? 360 : 0);
    });
    const [updated] = await Promise.all([onPromoteCat(selectedCat.id), minDelay]);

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
    if (!selectedCat || !canRenameCat(selectedCat) || renameBusy) return;
    const effective = (renameDraft ?? selectedCat.name).trim();
    if (!effective || effective === selectedCat.name) return;
    const ok = await onRenameCat(selectedCat.id, effective);
    if (ok) {
      setRenameDraft(null);
    }
  }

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

  return (
    <div
      ref={backdropRef}
      className={styles.bookBackdrop}
      data-closing={closing ? "true" : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={cleanCopy(wbCopy.tabPacks)}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className={styles.bookStage3d}>
        <div
          className={styles.bookHardcover}
          data-turning={pageTurn ? pageTurn.dir : undefined}
        >
          <span
            key={pageTurn ? `rib-${pageTurn.key}` : "rib-rest"}
            className={styles.bookRibbon}
            data-sway={pageTurn ? pageTurn.dir : undefined}
            aria-hidden="true"
          />

          {/* Mobile Single-Page Handheld Sticky Bar (Hidden on >= 880px Desktop) */}
          <div className={styles.bookMobileNav}>
            {mobilePage === "specimen" ? (
              <>
                <button
                  type="button"
                  className={styles.bookMobileBackBtn}
                  onClick={() => {
                    trigger3dPageTurn("prev");
                    setMobilePage("index");
                  }}
                >
                  <NookIcon name="chevronLeft" size={15} />
                  <span>目录</span>
                </button>

                <div className={styles.bookMobilePager}>
                  <button
                    type="button"
                    className={styles.bookPagerArrow}
                    aria-label="上一页小猫"
                    onClick={() => stepSpecimen(-1)}
                  >
                    <NookIcon name="chevronLeft" size={14} />
                  </button>
                  <span className={styles.bookPagerNo}>
                    No.{String(selectedIdx + 1).padStart(2, "0")} / {CAT_CARD_POOL.length}
                  </span>
                  <button
                    type="button"
                    className={styles.bookPagerArrow}
                    aria-label="下一页小猫"
                    onClick={() => stepSpecimen(1)}
                  >
                    <NookIcon name="chevronRight" size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  className={styles.bookMobileCloseBtn}
                  onClick={requestClose}
                  aria-label="合上图鉴书"
                >
                  <NookIcon name="close" size={15} />
                </button>
              </>
            ) : (
              <>
                <span className={styles.bookMobileTitle}>
                  图鉴目录 · {cats.length}/{CAT_CARD_POOL.length}
                </span>
                <div className={styles.bookMobileRight}>
                  {selectedCat ? (
                    <button
                      type="button"
                      className={styles.bookMobileJumpBtn}
                      onClick={() => {
                        trigger3dPageTurn("next");
                        setMobilePage("specimen");
                      }}
                    >
                      <span>{selectedCat.name}</span>
                      <NookIcon name="chevronRight" size={13} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={styles.bookMobileCloseBtn}
                    onClick={requestClose}
                    aria-label="合上图鉴书"
                  >
                    <NookIcon name="close" size={15} />
                  </button>
                </div>
              </>
            )}
          </div>

          <div className={styles.bookSpread} data-mobile-page={mobilePage}>
            {/* Physical 3D 180° Turning Paper Sheet Across the Spine */}
            {pageTurn ? (
              <div
                key={pageTurn.key}
                className={styles.bookTurningOverlay}
                data-dir={pageTurn.dir}
                aria-hidden="true"
              >
                <div className={styles.bookTurnCastShadow} />
                <div className={styles.bookTurningLeaf}>
                  <div className={styles.bookLeafFront} />
                  <div className={styles.bookLeafBack} />
                </div>
              </div>
            ) : null}

            {/* ==================== LEFT PAGE: FLYLEAF PACK & 10-SPECIMEN INDEX ==================== */}
            <section className={`${styles.bookPage} ${styles.bookPageLeft}`} data-lit-card="">
              <header className={`${styles.bookPageHeader} ${styles.hideBookHeaderSm}`}>
                <div>
                  <div className={styles.bookRunningKicker}>SERIES 01 · FIELD COMPENDIUM</div>
                  <h2 className={styles.bookPageTitle}>{cleanCopy(wbCopy.binder.title)}</h2>
                </div>
                <div className={styles.bookPageFolio}>
                  <span>已收录 {cats.length}/{CAT_CARD_POOL.length}</span>
                  <span>·</span>
                  <span>书房 {studyCatIds.length}/{MAX_STUDY_CATS}</span>
                  <span>·</span>
                  <span>吧台 {barSet.size}/2</span>
                </div>
              </header>

              {/* Vellum Glassine Foil Booster Pack Flyleaf Pocket */}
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

              {/* No.01 - No.10 Specimen Index with ui-moments Plan Picker Sliding Ring */}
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
                      onClick={() => handleSelectTemplate(tpl.templateCode, true)}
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

            {/* CENTRAL BOOK SPINE CREASE */}
            <div className={styles.bookSpineGutter} aria-hidden="true" />

            {/* ==================== RIGHT PAGE: 3D SPECIMEN & PROMOTION FOLIO ==================== */}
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
                    onClick={() => stepSpecimen(-1)}
                    aria-label="上一页小猫"
                    title="上一页"
                  >
                    <NookIcon name="chevronLeft" size={13} />
                  </button>
                  <button
                    type="button"
                    className={styles.bookIconTool}
                    onClick={() => stepSpecimen(1)}
                    aria-label="下一页小猫"
                    title="下一页"
                  >
                    <NookIcon name="chevronRight" size={13} />
                  </button>
                  <button
                    type="button"
                    className={styles.bookIconTool}
                    onClick={toggleMuted}
                    title={muted ? "开启翻卡音效" : "静音"}
                  >
                    <span>{muted ? "静音" : "音效"}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.bookCloseBtn}
                    onClick={requestClose}
                    aria-label="合上图鉴书"
                  >
                    <NookIcon name="close" size={14} />
                    <span>合上</span>
                  </button>
                </div>
              </header>

              {selectedCat ? (
                (() => {
                  const inStudy = studySet.has(selectedCat.id);
                  const inCafe = barSet.has(selectedCat.id);
                  const curLoc: "study" | "cafe" | "rest" = inStudy
                    ? "study"
                    : inCafe
                      ? "cafe"
                      : "rest";
                  const tierIdx = getCatTierIndex(selectedCat.rarity, selectedCat.hasWaxSeal);
                  const tierMeta = getCatTierMeta(selectedCat);
                  const nextPromo = getNextPromotionSpec(selectedCat);
                  const readyToPromote = canPromoteCat(selectedCat, fish);
                  const bondReady = nextPromo
                    ? selectedCat.affection >= nextPromo.current.nextBond
                    : false;
                  const renameUnlocked = canRenameCat(selectedCat);
                  const effectiveName = renameDraft ?? selectedCat.name;
                  const isDispatching = dispatchingCatId === selectedCat.id;
                  const craftDisplay = getCatCraftDisplayLabel(
                    selectedCat.rarity,
                    selectedCat.craft,
                    selectedCat.hasWaxSeal,
                  );

                  return (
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
                              onClick={() => {
                                void handleRunPromotion();
                              }}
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
                      <form className={styles.bookRenameRow} onSubmit={(e) => void handleSaveRename(e)}>
                        <span className={styles.bookRenameLabel}>
                          {renameUnlocked ? "专属署名" : "晋升至 R · 压纹解锁署名"}
                        </span>
                        <input
                          type="text"
                          className={styles.bookRenameInput}
                          maxLength={10}
                          disabled={!renameUnlocked || renameBusy}
                          value={effectiveName}
                          onChange={(e) => setRenameDraft(e.target.value)}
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
                  );
                })()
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
                        onClick={() => {
                          if (canPullFree) onPullPack("pack");
                          else if (canPullStamps) onPullPack("stamps");
                        }}
                      >
                        <NookIcon name="pack" size={14} />
                        <span>现在拆开盲袋结缘</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
