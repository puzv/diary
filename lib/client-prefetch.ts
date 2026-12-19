"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

import {
  PrefetchDedupeCache,
  normalizeLocalPrefetchHref,
} from "@/lib/client-prefetch-cache";

type AppRouter = ReturnType<typeof useRouter>;
type PrefetchOptions = NonNullable<Parameters<AppRouter["prefetch"]>[1]>;
type PrefetchKind = PrefetchOptions["kind"];

const HOVER_DEBOUNCE_MS = 45;
const IDLE_INITIAL_DELAY_MS = 250;
const IDLE_STEP_DELAY_MS = 550;
const MAX_IDLE_PREFETCHES = 3;

const prefetchCache = new PrefetchDedupeCache();

export function clearClientPrefetchCache() {
  prefetchCache.clear();
}

function normalizeLocalHref(href: string): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return normalizeLocalPrefetchHref(
    href,
    window.location.origin,
    `${window.location.pathname}${window.location.search}`,
  );
}

function prefetchFull(router: AppRouter, href: string) {
  const key = normalizeLocalHref(href);
  if (!key) {
    return;
  }

  if (!prefetchCache.shouldPrefetchAndRecord(key, Date.now())) {
    return;
  }

  try {
    // Search-param routes (/timeline?entry=..., /timeline?tab=...) only cache
    // distinct segment payloads when prefetched with PrefetchKind.FULL ("full").
    router.prefetch(key, { kind: "full" as PrefetchKind });
  } catch {
    // Ignore transient prefetch failures; regular link navigation handles fallback.
  }
}

export function useIntentPrefetch() {
  const router = useRouter();
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current !== null) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  }, []);

  useEffect(() => clearHoverTimer, [clearHoverTimer]);

  const prefetchNow = useCallback(
    (href: string) => {
      clearHoverTimer();
      prefetchFull(router, href);
    },
    [clearHoverTimer, router],
  );

  const linkPrefetchProps = useCallback(
    (href: string) => ({
      onPointerEnter: () => {
        clearHoverTimer();
        hoverTimer.current = setTimeout(() => {
          hoverTimer.current = null;
          prefetchFull(router, href);
        }, HOVER_DEBOUNCE_MS);
      },
      onPointerLeave: clearHoverTimer,
      onFocus: () => prefetchNow(href),
      onTouchStart: () => prefetchNow(href),
    }),
    [clearHoverTimer, prefetchNow, router],
  );

  return { linkPrefetchProps, prefetchNow };
}

export function useIdleRoutePrefetch(hrefs: readonly (string | null | undefined)[]) {
  const router = useRouter();
  const serialized = hrefs.filter((href): href is string => Boolean(href)).join("\n");

  useEffect(() => {
    if (!serialized || typeof window === "undefined") {
      return;
    }

    const targets: string[] = [];
    const seen = new Set<string>();
    for (const raw of serialized.split("\n")) {
      const normalized = normalizeLocalHref(raw);
      if (!normalized || seen.has(normalized)) {
        continue;
      }
      seen.add(normalized);
      targets.push(normalized);
      if (targets.length >= MAX_IDLE_PREFETCHES) {
        break;
      }
    }

    if (targets.length === 0) {
      return;
    }

    let cancelled = false;
    let stepTimer: ReturnType<typeof setTimeout> | null = null;
    let idleHandle: number | null = null;

    const runStep = (index: number) => {
      if (cancelled || index >= targets.length) {
        return;
      }
      prefetchFull(router, targets[index]);
      if (index + 1 < targets.length) {
        stepTimer = setTimeout(() => runStep(index + 1), IDLE_STEP_DELAY_MS);
      }
    };

    const startQueue = () => {
      if (cancelled) {
        return;
      }
      if (typeof window.requestIdleCallback === "function") {
        idleHandle = window.requestIdleCallback(() => {
          idleHandle = null;
          runStep(0);
        }, { timeout: 600 });
      } else {
        runStep(0);
      }
    };

    stepTimer = setTimeout(startQueue, IDLE_INITIAL_DELAY_MS);

    return () => {
      cancelled = true;
      if (stepTimer !== null) {
        clearTimeout(stepTimer);
      }
      if (idleHandle !== null && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleHandle);
      }
    };
  }, [router, serialized]);
}
