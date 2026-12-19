export const PREFETCH_DEDUPE_TTL_MS = 25_000;
const PREFETCH_MAX_CACHE_KEYS = 200;

export function normalizeLocalPrefetchHref(
  href: string,
  origin: string,
  currentPathWithSearch: string,
): string | null {
  if (!href || href.startsWith("#")) {
    return null;
  }
  try {
    const url = new URL(href, origin);
    if (url.origin !== origin) {
      return null;
    }
    const key = `${url.pathname}${url.search}`;
    return key === currentPathWithSearch ? null : key;
  } catch {
    return null;
  }
}

export class PrefetchDedupeCache {
  private readonly entries = new Map<string, number>();
  private readonly ttlMs: number;
  private readonly maxKeys: number;

  constructor(ttlMs = PREFETCH_DEDUPE_TTL_MS, maxKeys = PREFETCH_MAX_CACHE_KEYS) {
    this.ttlMs = ttlMs;
    this.maxKeys = maxKeys;
  }

  get size(): number {
    return this.entries.size;
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  /**
   * Returns `true` when `key` should be prefetched (absent or TTL expired) and
   * updates the bounded LRU insertion order; returns `false` when still fresh.
   */
  shouldPrefetchAndRecord(key: string, nowMs: number): boolean {
    const last = this.entries.get(key);
    if (last !== undefined && nowMs - last < this.ttlMs) {
      return false;
    }

    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxKeys) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) {
        this.entries.delete(oldest);
      }
    }
    this.entries.set(key, nowMs);
    return true;
  }

  clear(): void {
    this.entries.clear();
  }
}
