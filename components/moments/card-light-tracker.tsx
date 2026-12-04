"use client";

import { useEffect } from "react";

const CARD_SELECTOR = [
  "[data-lit-card]",
  "[data-journal-directory] [data-entry]",
  "[data-minimal-resume]",
  "[data-journal-reader] .journal-paper",
  "[data-minimal-page-turns] > a",
  "[data-revisit-memory-preview]",
  "[data-revisit-entry]",
  "[data-revisit-leaf]",
].join(", ");

const PROXIMITY_PX = 140;

export function CardLightTracker() {
  useEffect(() => {
    const media = matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)");
    const litCards = new Set<HTMLElement>();
    let raf = 0;
    let lastClientX = -9999;
    let lastClientY = -9999;
    let lastTarget: EventTarget | null = null;
    let hasPointer = false;

    function clearLit() {
      for (const card of litCards) {
        card.removeAttribute("data-card-lit");
      }
      litCards.clear();
    }

    function updateLight() {
      raf = 0;
      if (!hasPointer || !media.matches) {
        clearLit();
        return;
      }

      const direct =
        lastTarget instanceof Element ? lastTarget.closest<HTMLElement>(CARD_SELECTOR) : null;
      const resolvedDirect =
        direct &&
        !(
          direct.closest("[data-minimal-writing] [data-minimal-paper]") &&
          !direct.hasAttribute("data-lit-card")
        )
          ? direct
          : null;

      const nextLit = new Set<HTMLElement>();
      const candidates = document.querySelectorAll<HTMLElement>(CARD_SELECTOR);

      for (const candidate of candidates) {
        if (candidate.offsetWidth === 0 && candidate.offsetHeight === 0) continue;
        if (
          candidate.closest("[data-minimal-writing] [data-minimal-paper]") &&
          !candidate.hasAttribute("data-lit-card")
        ) {
          continue;
        }
        // When pointing at an inner card (like page-turns inside reader paper), keep focus on the inner card.
        if (resolvedDirect && candidate !== resolvedDirect && candidate.contains(resolvedDirect)) {
          continue;
        }

        const rect = candidate.getBoundingClientRect();
        const withinProximity =
          lastClientX >= rect.left - PROXIMITY_PX &&
          lastClientX <= rect.right + PROXIMITY_PX &&
          lastClientY >= rect.top - PROXIMITY_PX &&
          lastClientY <= rect.bottom + PROXIMITY_PX;

        if (!withinProximity) continue;

        candidate.style.setProperty("--light-x", `${(lastClientX - rect.left).toFixed(1)}px`);
        candidate.style.setProperty("--light-y", `${(lastClientY - rect.top).toFixed(1)}px`);
        candidate.setAttribute("data-card-lit", candidate === resolvedDirect ? "inside" : "near");
        nextLit.add(candidate);
      }

      for (const prev of litCards) {
        if (!nextLit.has(prev)) {
          prev.removeAttribute("data-card-lit");
        }
      }
      litCards.clear();
      for (const next of nextLit) {
        litCards.add(next);
      }
    }

    function queueUpdate() {
      if (!raf) raf = requestAnimationFrame(updateLight);
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerType === "touch") {
        hasPointer = false;
        clearLit();
        return;
      }
      hasPointer = true;
      lastClientX = event.clientX;
      lastClientY = event.clientY;
      lastTarget = event.target;
      queueUpdate();
    }

    function onPointerLeave() {
      hasPointer = false;
      cancelAnimationFrame(raf);
      raf = 0;
      clearLit();
    }

    function onScroll() {
      if (!hasPointer) return;
      lastTarget = document.elementFromPoint(lastClientX, lastClientY);
      queueUpdate();
    }

    function onMotionChange() {
      if (!media.matches) {
        hasPointer = false;
        clearLit();
      }
    }

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    media.addEventListener("change", onMotionChange);

    return () => {
      cancelAnimationFrame(raf);
      clearLit();
      document.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", onScroll, { capture: true });
      media.removeEventListener("change", onMotionChange);
    };
  }, []);

  return null;
}
