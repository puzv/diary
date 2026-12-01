"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

type AppRouter = ReturnType<typeof useRouter>;
type PrefetchOptions = NonNullable<Parameters<AppRouter["prefetch"]>[1]>;
type PrefetchKind = PrefetchOptions["kind"];

const DEDUPE_TTL_MS = 25_000;
const MAX_CACHE_KEYS = 200;
const HOVER_DEBOUNCE_MS = 45;
const IDLE_INITIAL_DELAY_MS = 250;
const IDLE_STEP_DELAY_MS = 550;
const MAX_IDLE_PREFETCHES = 3;

const prefetchedAt = new Map<string, number>();

export function clearClientPrefetchCache() {
  prefetchedAt.clear();
}

function normalizeLocalHref(href: string): string | null {
  if (!href || href.startsWith("#") || typeof window === "undefined") {
    return null;
  }
  try {
    const url = new URL(href, window.location.origin);
    if (url.origin !== window.location.origin) {
      return null;
    }
    const key = `${url.pathname}${url.search}`;
    const current = `${window.location.pathname}${window.location.search}`;
    return key === current ? null : key;
  } catch {
    return null;
  }
}

function prefetchFull(router: AppRouter, href: string) {
  const key = normalizeLocalHref(href);
  if (!key) {
    return;
  }

  const now = Date.now();
  const last = prefetchedAt.get(key);
  if (last !== undefined && now - last < DEDUPE_TTL_MS) {
    return;
  }

  if (prefetchedAt.has(key)) {
    prefetchedAt.delete(key);
  } else if (prefetchedAt.size >= MAX_CACHE_KEYS) {
    const oldest = prefetchedAt.keys().next().value;
    if (oldest !== undefined) {
      prefetchedAt.delete(oldest);
    }
  }
  prefetchedAt.set(key, now);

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
