"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  playCardFlipChime,
  readGachaMuted,
  unlockGachaAudio,
  writeGachaMuted,
} from "@/components/companion/gacha-sound";
import type { PromoCeremonyKind } from "@/components/companion/holo-cat-card";
import { isMotionEnabled } from "@/components/moments/spring";
import { type OwnedCompanionCat, canPromoteCat, canRenameCat } from "@/lib/nook-catalog";

export function useCompendiumLightbox({
  ownedByTemplate,
  orderedOwnedCats,
  fish,
  promoteBusy,
  renameBusy,
  closingRef,
  onPromoteCat,
  onRenameCat,
}: {
  ownedByTemplate: ReadonlyMap<string, OwnedCompanionCat>;
  orderedOwnedCats: readonly OwnedCompanionCat[];
  fish: number;
  promoteBusy: boolean;
  renameBusy: boolean;
  closingRef: React.RefObject<boolean>;
  onPromoteCat: (catId: string) => Promise<OwnedCompanionCat | null>;
  onRenameCat: (catId: string, nextName: string) => Promise<boolean>;
}) {
  const [lightboxCode, setLightboxCode] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => readGachaMuted());
  const [promoFace, setPromoFace] = useState<"front" | "back">("front");
  const [promoFlash, setPromoFlash] = useState(false);
  const [promoCeremony, setPromoCeremony] = useState<PromoCeremonyKind>("none");
  const [flippingPromo, setFlippingPromo] = useState(false);
  const [renameDraft, setRenameDraft] = useState<string | null>(null);

  const mutedRef = useRef(muted);
  const lightboxOpenRef = useRef(false);
  const promoFlashTimerRef = useRef<number | null>(null);
  const ceremonyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    lightboxOpenRef.current = Boolean(lightboxCode);
  }, [lightboxCode]);

  useEffect(() => {
    return () => {
      if (promoFlashTimerRef.current) window.clearTimeout(promoFlashTimerRef.current);
      if (ceremonyTimerRef.current) window.clearTimeout(ceremonyTimerRef.current);
    };
  }, []);

  const clearPromoTimers = useCallback(() => {
    if (promoFlashTimerRef.current) {
      window.clearTimeout(promoFlashTimerRef.current);
      promoFlashTimerRef.current = null;
    }
    if (ceremonyTimerRef.current) {
      window.clearTimeout(ceremonyTimerRef.current);
      ceremonyTimerRef.current = null;
    }
  }, []);

  const openLightboxForCat = useCallback(
    (templateCode: string) => {
      if (closingRef.current) return;
      clearPromoTimers();
      setLightboxCode(templateCode);
      setRenameDraft(null);
      setPromoFace("front");
      setPromoFlash(false);
      setPromoCeremony("none");
    },
    [clearPromoTimers, closingRef],
  );

  const closeLightbox = useCallback(() => {
    clearPromoTimers();
    setLightboxCode(null);
    setRenameDraft(null);
    setPromoFace("front");
    setPromoFlash(false);
    setPromoCeremony("none");
  }, [clearPromoTimers]);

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
    [clearPromoTimers, flippingPromo, lightboxCat, lightboxOwnedIdx, orderedOwnedCats],
  );

  const toggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      writeGachaMuted(next);
      return next;
    });
  }, []);

  const togglePromoFace = useCallback(() => {
    if (!flippingPromo) setPromoFace((f) => (f === "front" ? "back" : "front"));
  }, [flippingPromo]);

  const handleRunPromotion = useCallback(async () => {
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
  }, [clearPromoTimers, closingRef, fish, flippingPromo, lightboxCat, muted, onPromoteCat, promoteBusy]);

  const handleSaveRename = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!lightboxCat || !canRenameCat(lightboxCat) || renameBusy) return;
      const effective = (renameDraft ?? lightboxCat.name).trim();
      if (!effective || effective === lightboxCat.name) return;
      const ok = await onRenameCat(lightboxCat.id, effective);
      if (ok) {
        setRenameDraft(null);
      }
    },
    [lightboxCat, onRenameCat, renameBusy, renameDraft],
  );

  return {
    lightboxCat,
    lightboxOwnedIdx,
    lightboxOpenRef,
    muted,
    mutedRef,
    promoFace,
    promoFlash,
    promoCeremony,
    flippingPromo,
    renameDraft,
    setRenameDraft,
    setLightboxCode,
    openLightboxForCat,
    closeLightbox,
    handleStepOwnedInLightbox,
    toggleMuted,
    togglePromoFace,
    handleRunPromotion,
    handleSaveRename,
  };
}
