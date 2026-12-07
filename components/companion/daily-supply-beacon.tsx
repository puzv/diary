"use client";

import { useEffect } from "react";

import { claimDailySupplyAction } from "@/lib/actions/companion";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";

const CHECKIN_CLAIMED_EVENT = "hachimi:checkin-claimed";

function localDiaryDate(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
}

export function DailySupplyBeacon({ userId }: { userId: string }) {
  useEffect(() => {
    const today = localDiaryDate();
    const seenKey = `hachimi:checkin:${userId}`;
    const unseenKey = `hachimi:checkin-unseen:${userId}`;

    try {
      if (localStorage.getItem(seenKey) === today) {
        return;
      }
    } catch {
      return;
    }

    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      void claimDailySupplyAction()
        .then((res) => {
          if (cancelled || !res.ok) return;
          try {
            localStorage.setItem(seenKey, res.today);
            if (res.justClaimed) {
              clearClientPrefetchCache();
              localStorage.setItem(unseenKey, res.today);
              window.dispatchEvent(new CustomEvent(CHECKIN_CLAIMED_EVENT, { detail: res.today }));
            }
          } catch {
            // Ignore private storage failures.
          }
        })
        .catch(() => {
          // Silently retry on next page load.
        });
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(run, { timeout: 2500 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(idleId);
      };
    }

    const timer = window.setTimeout(run, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [userId]);

  return null;
}

export { CHECKIN_CLAIMED_EVENT };
