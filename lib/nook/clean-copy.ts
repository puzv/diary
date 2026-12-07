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
