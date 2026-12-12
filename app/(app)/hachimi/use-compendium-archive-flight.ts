"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { playCardFlipChime } from "@/components/companion/gacha-sound";
import { isMotionEnabled } from "@/components/moments/spring";
import { CAT_CARD_POOL, type OwnedCompanionCat } from "@/lib/nook-catalog";

export type ArchiveInsertPayload = {
  key: number;
  cat: OwnedCompanionCat;
};

export type FlightGeometry = {
  key: number;
  cat: OwnedCompanionCat;
  fx0: number;
  fy0: number;
  fx1: number;
  fy1: number;
  fscale: number;
};

export function useCompendiumArchiveFlight({
  archiveInsert,
  perPage,
  mutedRef,
  onArchiveInsertComplete,
  onResetForInsert,
}: {
  archiveInsert: ArchiveInsertPayload | null;
  perPage: number;
  mutedRef: React.RefObject<boolean>;
  onArchiveInsertComplete?: () => void;
  onResetForInsert: (targetPageIdx: number) => void;
}) {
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
    onResetForInsert(Math.floor(poolIdx / perPage));
    setReceivingCode(code);
    setLandedCode(null);
    setFlightGeom(null);
  }

  const onInsertDoneRef = useRef(onArchiveInsertComplete);
  const flightTimerRef = useRef<number | null>(null);
  const landedTimerRef = useRef<number | null>(null);
  const handledInsertKeyRef = useRef<number | null>(null);
  const pocketRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    onInsertDoneRef.current = onArchiveInsertComplete;
  }, [onArchiveInsertComplete]);

  useEffect(() => {
    return () => {
      if (flightTimerRef.current) window.clearTimeout(flightTimerRef.current);
      if (landedTimerRef.current) window.clearTimeout(landedTimerRef.current);
    };
  }, []);

  const registerPocketRef = useCallback((templateCode: string, el: HTMLDivElement | null) => {
    if (el) pocketRefs.current.set(templateCode, el);
    else pocketRefs.current.delete(templateCode);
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
  }, [archiveInsert, mutedRef]);

  return {
    receivingCode,
    landedCode,
    flightGeom,
    registerPocketRef,
  };
}
