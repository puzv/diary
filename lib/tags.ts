export const MAX_TAGS = 8;
export const MAX_TAG_LENGTH = 24;

export function normalizeTag(raw: string): string | null {
  const cleaned = raw
    .replace(/\u0000/g, "")
    .replace(/^#+/, "")
    .trim()
    .replace(/\s+/g, " ");
  if (!cleaned) return null;
  const chars = [...cleaned];
  if (chars.length > MAX_TAG_LENGTH) {
    return chars.slice(0, MAX_TAG_LENGTH).join("");
  }
  return cleaned;
}

export function parseTagsInput(raw: string): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[\r\n,，#]+/)) {
    const tag = normalizeTag(part);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    result.push(tag);
    if (result.length >= MAX_TAGS) break;
  }
  return result;
}

export function serializeTags(tags: readonly string[]): string {
  return parseTagsInput(tags.join("\n")).join("\n");
}
