"use client";

import { useEffect, useRef, useState } from "react";

import {
  type CafeState,
  type OwnedCompanionCat,
  type StudyFeedState,
  computeCafeTipJar,
  getStudyFeedAvailability,
} from "@/lib/nook-catalog";
import { formatCooldownShort } from "@/lib/nook/clean-copy";

export { formatCooldownShort };

/**
 * Shared 30-second visibility-aware background ticker for Study feeding cooldowns
 * and Cat Cafe tip-jar accrual. Skips React state updates whenever no visible
 * counter changed.
 */
export function useHachimiClock({
  initialNowMs,
  today,
  studyFeedState,
  cafeState,
  cats,
}: {
  initialNowMs: number;
  today: string;
  studyFeedState: StudyFeedState;
  cafeState: CafeState;
  cats: readonly OwnedCompanionCat[];
}) {
  const [nowMs, setNowMs] = useState<number>(initialNowMs);

  const clockWatchRef = useRef({
    today,
    studyFeedState,
    cafeState,
    cats,
  });

  useEffect(() => {
    clockWatchRef.current = {
      today,
      studyFeedState,
      cafeState,
      cats,
    };
  }, [cafeState, cats, studyFeedState, today]);

  useEffect(() => {
    const tickIfVisibleMetricChanged = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const nextNow = Date.now();
      setNowMs((prevNow) => {
        const w = clockWatchRef.current;
        const prevJar = computeCafeTipJar(w.cafeState, w.cats, prevNow);
        const nextJar = computeCafeTipJar(w.cafeState, w.cats, nextNow);
        if (prevJar.totalFish !== nextJar.totalFish || prevJar.fillPct !== nextJar.fillPct) {
          return nextNow;
        }
        const prevFeed = getStudyFeedAvailability(w.studyFeedState, w.today, prevNow);
        const nextFeed = getStudyFeedAvailability(w.studyFeedState, w.today, nextNow);
        if (prevFeed.canFeed !== nextFeed.canFeed || prevFeed.reason !== nextFeed.reason) {
          return nextNow;
        }
        if (
          prevFeed.reason === "cooldown" &&
          formatCooldownShort(prevFeed.cooldownRemainingMs) !==
            formatCooldownShort(nextFeed.cooldownRemainingMs)
        ) {
          return nextNow;
        }
        return prevNow;
      });
    };

    const timer = window.setInterval(tickIfVisibleMetricChanged, 30_000);
    document.addEventListener("visibilitychange", tickIfVisibleMetricChanged);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tickIfVisibleMetricChanged);
    };
  }, []);

  return { nowMs, setNowMs };
}
