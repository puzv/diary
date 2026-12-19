import { UUID_RE } from "./actions/companion/idempotency-guard.ts";
import { isMood, isValidEntryDate, type Mood } from "./entries.ts";
import type { EntryState } from "./entry-state.ts";
import { parseTagsInput } from "./tags.ts";

export type PhotoRef = { id: string; caption: string };

export type ParsedEntry =
  | {
      ok: true;
      date: string;
      title: string | null;
      body: string;
      mood: Mood | null;
      tags: string[];
      photos: PhotoRef[] | null;
    }
  | {
      ok: false;
      state: EntryState;
    };

export function parsePhotosJson(raw: FormDataEntryValue | null): PhotoRef[] | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const refs: PhotoRef[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const id = String((item as Record<string, unknown>).id ?? "");
      if (!UUID_RE.test(id) || seen.has(id)) continue;
      seen.add(id);
      const caption = String((item as Record<string, unknown>).caption ?? "")
        .replace(/\u0000/g, "")
        .trim()
        .slice(0, 200);
      refs.push({ id, caption });
      if (refs.length >= 3) break;
    }
    return refs;
  } catch {
    return null;
  }
}

export function parseEntryForm(formData: FormData): ParsedEntry {
  const rawDate = String(formData.get("date") ?? "").trim();
  const rawTitle = String(formData.get("title") ?? "");
  // HTML form submissions can encode textarea newlines as CRLF. Drafts and the
  // editor count LF, including for the 50,000-character body limit.
  const body = String(formData.get("body") ?? "").replace(/\r\n/g, "\n");
  const rawMood = String(formData.get("mood") ?? "").trim();
  const tags = parseTagsInput(String(formData.get("tags") ?? ""));
  const photos = parsePhotosJson(formData.get("photos_json"));
  const fieldErrors: NonNullable<EntryState["fieldErrors"]> = {};

  if (!rawDate) {
    fieldErrors.date = "请选择这一篇的日期。";
  } else if (!isValidEntryDate(rawDate)) {
    fieldErrors.date = "日期格式不正确。";
  }

  const title = rawTitle.trim() || null;
  if (title && title.length > 200) {
    fieldErrors.title = "标题最多 200 个字。";
  }

  if (!body.trim()) {
    fieldErrors.body = "正文不能为空，写一句也可以。";
  } else if (body.length > 50_000) {
    fieldErrors.body = "正文最多 50,000 个字。";
  }

  let mood: Mood | null = null;
  if (rawMood) {
    const parsedMood = Number(rawMood);
    if (!isMood(parsedMood)) {
      fieldErrors.mood = "请选择有效的情绪标记。";
    } else {
      mood = parsedMood;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      state: {
        status: "error",
        message: "还有几处需要调整。",
        fieldErrors,
      },
    };
  }

  return {
    ok: true,
    date: rawDate,
    title,
    body,
    mood,
    tags,
    photos,
  };
}
