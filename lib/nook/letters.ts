import { LETTER_TEMPLATES_COPY } from "../copy/hachimi.ts";
import type { OwnedCompanionCat } from "./cat-pool.ts";

export type CompanionLetterKind = "welcome" | "reunion" | "promotion" | "wax_seal" | "cafe_guest";

export type CompanionLetter = {
  id: string;
  kind: CompanionLetterKind;
  tag: string;
  title: string;
  body: string;
  fromCatId: string;
  fromCatName: string;
  date: string;
  unread: boolean;
  giftFish: number;
  giftClaimed: boolean;
};

export const MAX_COMPANION_LETTERS = 30;

function isValidLetterKind(val: unknown): val is CompanionLetterKind {
  return (
    val === "welcome" ||
    val === "reunion" ||
    val === "promotion" ||
    val === "wax_seal" ||
    val === "cafe_guest"
  );
}

export function normalizeCompanionLetters(raw: unknown): CompanionLetter[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CompanionLetter[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim().slice(0, 80) : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const title =
      typeof obj.title === "string" && obj.title.trim()
        ? obj.title.trim().slice(0, 80)
        : LETTER_TEMPLATES_COPY.fallbacks.title;
    const body = typeof obj.body === "string" ? obj.body.slice(0, 1200) : "";
    const tag =
      typeof obj.tag === "string" && obj.tag.trim()
        ? obj.tag.trim().slice(0, 24)
        : LETTER_TEMPLATES_COPY.fallbacks.tag;
    const fromCatId = typeof obj.fromCatId === "string" ? obj.fromCatId : "";
    const fromCatName =
      typeof obj.fromCatName === "string" && obj.fromCatName.trim()
        ? obj.fromCatName.trim().slice(0, 32)
        : LETTER_TEMPLATES_COPY.fallbacks.sender;
    const date = typeof obj.date === "string" && obj.date.trim() ? obj.date.trim().slice(0, 40) : "";
    const giftNum = Math.floor(Number(obj.giftFish));
    const giftFish = Number.isFinite(giftNum) && giftNum > 0 ? Math.min(100, giftNum) : 0;

    out.push({
      id,
      kind: isValidLetterKind(obj.kind) ? obj.kind : "welcome",
      tag,
      title,
      body,
      fromCatId,
      fromCatName,
      date,
      unread: Boolean(obj.unread),
      giftFish,
      giftClaimed: Boolean(obj.giftClaimed) || giftFish === 0,
    });

    if (out.length >= MAX_COMPANION_LETTERS) break;
  }

  return out;
}

export function buildWelcomeLetter(
  cat: Pick<OwnedCompanionCat, "id" | "templateCode" | "name">,
  today: string,
): CompanionLetter {
  return {
    id: `welcome_${cat.templateCode}`,
    kind: "welcome",
    tag: LETTER_TEMPLATES_COPY.welcome.tag,
    title: LETTER_TEMPLATES_COPY.welcome.title,
    body: LETTER_TEMPLATES_COPY.welcome.body,
    fromCatId: cat.id,
    fromCatName: cat.name,
    date: `${today} · ${LETTER_TEMPLATES_COPY.welcome.locationSuffix}`,
    unread: true,
    giftFish: 10,
    giftClaimed: false,
  };
}

export function buildReunionLetter(
  cat: Pick<OwnedCompanionCat, "id" | "name">,
  today: string,
  daysAway: number,
): CompanionLetter {
  return {
    id: `reunion_${today}`,
    kind: "reunion",
    tag: LETTER_TEMPLATES_COPY.reunion.tag,
    title: LETTER_TEMPLATES_COPY.reunion.title,
    body: LETTER_TEMPLATES_COPY.reunion.formatBody(daysAway),
    fromCatId: cat.id,
    fromCatName: cat.name,
    date: `${today} · ${LETTER_TEMPLATES_COPY.reunion.locationSuffix}`,
    unread: true,
    giftFish: 15,
    giftClaimed: false,
  };
}

export function buildPromotionLetter(
  cat: Pick<OwnedCompanionCat, "id" | "name">,
  nextTierLabel: string,
  isWaxSeal: boolean,
  today: string,
): CompanionLetter {
  if (isWaxSeal) {
    return {
      id: `wax_seal_${cat.id}`,
      kind: "wax_seal",
      tag: LETTER_TEMPLATES_COPY.waxSeal.tag,
      title: LETTER_TEMPLATES_COPY.waxSeal.title,
      body: LETTER_TEMPLATES_COPY.waxSeal.body,
      fromCatId: cat.id,
      fromCatName: cat.name,
      date: `${today} · ${LETTER_TEMPLATES_COPY.waxSeal.locationSuffix}`,
      unread: true,
      giftFish: 25,
      giftClaimed: false,
    };
  }

  return {
    id: `promo_${cat.id}_${nextTierLabel.replace(/\s+/g, "")}`,
    kind: "promotion",
    tag: LETTER_TEMPLATES_COPY.promotion.tag,
    title: LETTER_TEMPLATES_COPY.promotion.formatTitle(nextTierLabel),
    body: LETTER_TEMPLATES_COPY.promotion.body,
    fromCatId: cat.id,
    fromCatName: cat.name,
    date: `${today} · ${LETTER_TEMPLATES_COPY.promotion.locationSuffix}`,
    unread: true,
    giftFish: 10,
    giftClaimed: false,
  };
}

export function buildCafeMilestoneLetter(catName: string, today: string): CompanionLetter {
  return {
    id: "cafe_guest_milestone_3",
    kind: "cafe_guest",
    tag: LETTER_TEMPLATES_COPY.cafeMilestone.tag,
    title: LETTER_TEMPLATES_COPY.cafeMilestone.title,
    body: LETTER_TEMPLATES_COPY.cafeMilestone.formatBody(catName),
    fromCatId: "",
    fromCatName: catName,
    date: `${today} · ${LETTER_TEMPLATES_COPY.cafeMilestone.locationSuffix}`,
    unread: true,
    giftFish: 12,
    giftClaimed: false,
  };
}

export function calendarDaysBetween(earlierDate: string | null, laterDate: string): number {
  if (!earlierDate || !/^\d{4}-\d{2}-\d{2}$/.test(earlierDate) || !/^\d{4}-\d{2}-\d{2}$/.test(laterDate)) {
    return 0;
  }
  const a = Date.parse(`${earlierDate}T00:00:00Z`);
  const b = Date.parse(`${laterDate}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.floor((b - a) / 86_400_000);
}
