"use client";

import { useCallback, useEffect, useRef } from "react";

import { isMotionEnabled } from "@/components/moments/spring";
import { NookCatalog, type NookPlacedItem } from "@/lib/nook-catalog";
import type { DragUiState } from "./use-nook-drag";

/**
 * Manages imperative tactile furniture pulses (`drop`, `flip`, `reject`) and
 * lamp ignition halos on the Study Nook stage without causing React re-renders.
 */
export function useStageItemPulses({
  placed,
  dragUi,
}: {
  placed: readonly NookPlacedItem[];
  dragUi: DragUiState | null;
}) {
  const itemMotionRefs = useRef<Map<string, SVGGElement>>(new Map());
  const lampIgniteRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pulseParityRef = useRef<Map<string, "a" | "b">>(new Map());
  const pulseTimersRef = useRef<Map<string, number>>(new Map());
  const prevPlacedMetaRef = useRef<Map<string, { flipX: boolean; lit: boolean }> | null>(null);
  const activeDragRef = useRef<{ id: string; lastPreviewOk: boolean | null } | null>(null);

  const registerItemMotionRef = useCallback((itemId: string, node: SVGGElement | null) => {
    if (node) {
      itemMotionRefs.current.set(itemId, node);
    } else {
      itemMotionRefs.current.delete(itemId);
    }
  }, []);

  const registerLampIgniteRef = useCallback((itemId: string, node: HTMLDivElement | null) => {
    if (node) {
      lampIgniteRefs.current.set(itemId, node);
    } else {
      lampIgniteRefs.current.delete(itemId);
    }
  }, []);

  const triggerItemPulse = useCallback((itemId: string, kind: "drop" | "flip" | "reject", durationMs: number) => {
    if (!isMotionEnabled()) return;
    const el = itemMotionRefs.current.get(itemId);
    if (!el) return;
    const key = `item:${itemId}`;
    const nextParity: "a" | "b" = pulseParityRef.current.get(key) === "a" ? "b" : "a";
    pulseParityRef.current.set(key, nextParity);
    const pulseVal = `${kind}-${nextParity}`;
    el.dataset.pulse = pulseVal;

    const existing = pulseTimersRef.current.get(key);
    if (existing) window.clearTimeout(existing);
    const timerId = window.setTimeout(() => {
      pulseTimersRef.current.delete(key);
      if (el.dataset.pulse === pulseVal) {
        delete el.dataset.pulse;
      }
    }, durationMs + 40);
    pulseTimersRef.current.set(key, timerId);
  }, []);

  const triggerLampIgnite = useCallback((itemId: string) => {
    if (!isMotionEnabled()) return;
    const el = lampIgniteRefs.current.get(itemId);
    if (!el) return;
    const key = `lamp:${itemId}`;
    const nextParity: "a" | "b" = pulseParityRef.current.get(key) === "a" ? "b" : "a";
    pulseParityRef.current.set(key, nextParity);
    el.dataset.ignite = nextParity;

    const existing = pulseTimersRef.current.get(key);
    if (existing) window.clearTimeout(existing);
    const timerId = window.setTimeout(() => {
      pulseTimersRef.current.delete(key);
      if (el.dataset.ignite === nextParity) {
        delete el.dataset.ignite;
      }
    }, 460);
    pulseTimersRef.current.set(key, timerId);
  }, []);

  useEffect(() => {
    const prevMeta = prevPlacedMetaRef.current;
    const nextMeta = new Map<string, { flipX: boolean; lit: boolean }>();
    for (const item of placed) {
      nextMeta.set(item.id, {
        flipX: Boolean(item.flipX),
        lit: item.lit !== false,
      });
    }

    if (prevMeta === null) {
      prevPlacedMetaRef.current = nextMeta;
      return;
    }

    const justPulsedIds = new Set<string>();
    for (const item of placed) {
      const prev = prevMeta.get(item.id);
      const currFlip = Boolean(item.flipX);
      const currLit = item.lit !== false;
      const spec = NookCatalog[item.kind];

      if (!prev) {
        triggerItemPulse(item.id, "drop", 360);
        justPulsedIds.add(item.id);
      } else {
        if (prev.flipX !== currFlip) {
          triggerItemPulse(item.id, "flip", 260);
          justPulsedIds.add(item.id);
        }
        if (spec.isLamp && !prev.lit && currLit) {
          triggerLampIgnite(item.id);
        }
      }
    }

    if (dragUi?.draggingId) {
      activeDragRef.current = {
        id: dragUi.draggingId,
        lastPreviewOk: dragUi.preview
          ? dragUi.preview.ok
          : activeDragRef.current?.id === dragUi.draggingId
            ? activeDragRef.current.lastPreviewOk
            : null,
      };
    } else if (!dragUi && activeDragRef.current) {
      const { id, lastPreviewOk } = activeDragRef.current;
      activeDragRef.current = null;
      if (!justPulsedIds.has(id)) {
        if (lastPreviewOk === true) {
          triggerItemPulse(id, "drop", 360);
        } else if (lastPreviewOk === false) {
          triggerItemPulse(id, "reject", 240);
        }
      }
    }

    prevPlacedMetaRef.current = nextMeta;
  }, [dragUi, placed, triggerItemPulse, triggerLampIgnite]);

  useEffect(() => {
    const timers = pulseTimersRef.current;
    return () => {
      for (const timerId of timers.values()) {
        window.clearTimeout(timerId);
      }
      timers.clear();
    };
  }, []);

  return {
    registerItemMotionRef,
    registerLampIgniteRef,
  };
}
