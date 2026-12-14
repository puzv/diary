/**
 * Strips leading decorative emoji and status glyphs from centralized `lib/copy/hachimi.ts`
 * strings so UI components can reference every dictionary key while rendering monochrome SVG icons.
 */
export function cleanCopy(raw: string): string {
  const stripped = raw
    .replace(/^[\s\uFE0F\u200D✓✕✨★🔴🐾🐟🎁🃏🛋️📮🍵🏡☕🪶💡↔📥✏️🔒🧪⏳🍯🛎️🎨🪟🧶🪑📖📝]+/u, "")
    .trim();
  return stripped || raw;
}

export function formatCooldownShort(ms: number): string {
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h${m > 0 ? `${m}m` : ""}` : `${m}m`;
}
