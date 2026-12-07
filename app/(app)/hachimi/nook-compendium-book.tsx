"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  playCardFlipChime,
  readGachaMuted,
  unlockGachaAudio,
  writeGachaMuted,
} from "@/components/companion/gacha-sound";
import type { PromoCeremonyKind } from "@/components/companion/holo-cat-card";
import { isMotionEnabled } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_CARD_POOL,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
  canPromoteCat,
  canRenameCat,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookCompendiumIndexPage } from "./nook-compendium-index";
import { NookCompendiumSpecimenPage } from "./nook-compendium-specimen";
import { NookIcon, cleanCopy } from "./nook-moments";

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

  function handleSelectTemplate(code: string) {
    if (flippingPromo || closingRef.current) return;
    const nextIdx = CAT_CARD_POOL.findIndex((t) => t.templateCode === code);
    const dir: "next" | "prev" = nextIdx >= selectedIdx ? "next" : "prev";
    if (code !== selectedCode || mobilePage === "index") {
      trigger3dPageTurn(dir);
      setSpecimenDir(dir);
    }
    clearPromoTimers();
    setSelectedCode(code);
    setRenameDraft(null);
    setPromoFace("front");
    setPromoFlash(false);
    setPromoCeremony("none");
    setMobilePage("specimen");
    backdropRef.current?.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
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

            <NookCompendiumIndexPage
              catsCount={cats.length}
              studyCount={studyCatIds.length}
              barCount={barSet.size}
              stamps={stamps}
              fish={fish}
              unopenedPacks={unopenedPacks}
              pullingPack={pullingPack}
              selectedIdx={selectedIdx}
              mobilePage={mobilePage}
              ownedByTemplate={ownedByTemplate}
              studySet={studySet}
              barSet={barSet}
              onPullPack={onPullPack}
              onSelectTemplate={handleSelectTemplate}
            />

            <div className={styles.bookSpineGutter} aria-hidden="true" />

            <NookCompendiumSpecimenPage
              selectedIdx={selectedIdx}
              selectedTemplate={selectedTemplate}
              selectedCat={selectedCat}
              inStudy={selectedCat ? studySet.has(selectedCat.id) : false}
              inCafe={selectedCat ? barSet.has(selectedCat.id) : false}
              fish={fish}
              muted={muted}
              specimenDir={specimenDir}
              promoFace={promoFace}
              promoFlash={promoFlash}
              flippingPromo={flippingPromo}
              promoCeremony={promoCeremony}
              promoteBusy={promoteBusy}
              renameBusy={renameBusy}
              renameDraft={renameDraft}
              dispatchingCatId={dispatchingCatId}
              canPullFree={canPullFree}
              canPullStamps={canPullStamps}
              onStepSpecimen={stepSpecimen}
              onToggleMuted={toggleMuted}
              onRequestClose={requestClose}
              onDispatchCat={onDispatchCat}
              onRunPromotion={() => {
                void handleRunPromotion();
              }}
              onChangeRenameDraft={setRenameDraft}
              onSaveRename={(e) => {
                void handleSaveRename(e);
              }}
              onPullFromLocked={() => {
                if (canPullFree) onPullPack("pack");
                else if (canPullStamps) onPullPack("stamps");
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
