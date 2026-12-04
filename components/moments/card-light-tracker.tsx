"use client";

import { useEffect } from "react";

const CARD_SELECTOR = [
  "[data-lit-card]",
  "[data-journal-directory] [data-entry]",
  "[data-minimal-resume]",
  "[data-journal-reader] [data-minimal-reading]",
  "[data-minimal-page-turns] > a",
  "[data-revisit-memory-preview]",
  "[data-revisit-entry]",
  "[data-revisit-leaf]",
].join(", ");

export function CardLightTracker() {
  useEffect(() => {
    const media = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    let activeCard: HTMLElement | null = null;
    let raf = 0;

    function clearLit() {
      if (activeCard) {
        activeCard.removeAttribute("data-card-lit");
        activeCard = null;
      }
    }

    function updateLight(clientX: number, clientY: number, target: EventTarget | null) {
      if (!media.matches || !(target instanceof Element)) {
        clearLit();
        return;
      }
      const candidate = target.closest<HTMLElement>(CARD_SELECTOR);
      if (!candidate || (candidate.closest("[data-minimal-writing] [data-minimal-paper]") && !candidate.hasAttribute("data-lit-card"))) {
        clearLit();
        return;
      }
      if (activeCard && activeCard !== candidate) {
        activeCard.removeAttribute("data-card-lit");
      }
      const rect = candidate.getBoundingClientRect();
      candidate.style.setProperty("--light-x", `${(clientX - rect.left).toFixed(1)}px`);
      candidate.style.setProperty("--light-y", `${(clientY - rect.top).toFixed(1)}px`);
      candidate.setAttribute("data-card-lit", "");
      activeCard = candidate;
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") {
        clearLit();
        return;
      }
      const { clientX, clientY, target } = event;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => updateLight(clientX, clientY, target));
    }

    function onPointerLeave() {
      cancelAnimationFrame(raf);
      clearLit();
    }

    function onMotionChange() {
      if (!media.matches) clearLit();
    }

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    media.addEventListener("change", onMotionChange);
    return () => {
      cancelAnimationFrame(raf);
      clearLit();
      document.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      media.removeEventListener("change", onMotionChange);
    };
  }, []);

  return null;
}
