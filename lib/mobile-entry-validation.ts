import { UUID_RE } from "./actions/companion/idempotency-guard.ts";
import { isMood, isValidEntryDate, todayInDiaryZone, type Mood } from "./entries.ts";
import { parsePhotosJson, type PhotoRef } from "./entry-form-validation.ts";
import type { EntryField } from "./entry-state.ts";
import { parseTagsInput } from "./tags.ts";

export type EntryPublishInput = {
  date: string;
  title: string | null;
  body: string;
  mood: Mood | null;
  tags: string[];
  photos: PhotoRef[] | null;
};

export type ParsedMobileEntry =
  | {
      ok: true;
      input: EntryPublishInput;
      version: number;
    }
  | {
      ok: false;
      message: string;
      fieldErrors?: Partial<Record<EntryField, string>>;
    };

export function parseEntryJsonPayload(
  raw: Record<string, unknown>,
  editing: boolean,
): ParsedMobileEntry {
  const fieldErrors: Partial<Record<EntryField, string>> = {};

  let date = "";
  if (raw.date === undefined || raw.date === null) {
    if (editing) {
      fieldErrors.date = "请选择这一篇的日期。";
    } else {
      date = todayInDiaryZone();
    }
  } else if (typeof raw.date !== "string") {
    fieldErrors.date = "日期格式不正确。";
  } else {
    const trimmedDate = raw.date.trim();
    if (!trimmedDate) {
      if (editing) {
        fieldErrors.date = "请选择这一篇的日期。";
      } else {
        date = todayInDiaryZone();
      }
    } else if (!isValidEntryDate(trimmedDate)) {
      fieldErrors.date = "日期格式不正确。";
    } else {
      date = trimmedDate;
    }
  }

  let title: string | null = null;
  if (raw.title !== undefined && raw.title !== null) {
    if (typeof raw.title !== "string") {
      fieldErrors.title = "标题格式不正确。";
    } else {
      title = raw.title.trim() || null;
      if (title && title.length > 200) {
        fieldErrors.title = "标题最多 200 个字。";
      }
    }
  }

  let body = "";
  if (typeof raw.body !== "string") {
    fieldErrors.body = "正文不能为空，写一句也可以。";
  } else {
    // Match FormData normalization so LF length limits stay identical across Web and mobile.
    body = raw.body.replace(/\r\n/g, "\n");
    if (!body.trim()) {
      fieldErrors.body = "正文不能为空，写一句也可以。";
    } else if (body.length > 50_000) {
      fieldErrors.body = "正文最多 50,000 个字。";
    }
  }

  let mood: Mood | null = null;
  if (raw.mood !== undefined && raw.mood !== null && raw.mood !== "") {
    if (typeof raw.mood === "number") {
      if (!isMood(raw.mood)) {
        fieldErrors.mood = "请选择有效的情绪标记。";
      } else {
        mood = raw.mood;
      }
    } else if (typeof raw.mood === "string") {
      const trimmedMood = raw.mood.trim();
      if (trimmedMood) {
        const parsedMood = Number(trimmedMood);
        if (!isMood(parsedMood)) {
          fieldErrors.mood = "请选择有效的情绪标记。";
        } else {
          mood = parsedMood;
        }
      }
    } else {
      fieldErrors.mood = "请选择有效的情绪标记。";
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      message: "还有几处需要调整。",
      fieldErrors,
    };
  }

  let tags: string[] = [];
  if (raw.tags !== undefined && raw.tags !== null) {
    if (typeof raw.tags === "string") {
      tags = parseTagsInput(raw.tags);
    } else if (Array.isArray(raw.tags)) {
      if (!raw.tags.every((item): item is string => typeof item === "string")) {
        return { ok: false, message: "标签格式不正确。" };
      }
      tags = parseTagsInput(raw.tags.join("\n"));
    } else {
      return { ok: false, message: "标签格式不正确。" };
    }
  }

  let photos: PhotoRef[] | null = null;
  if (raw.photos !== undefined && raw.photos !== null) {
    if (!Array.isArray(raw.photos)) {
      return { ok: false, message: "照片列表格式不正确。" };
    }
    if (raw.photos.length > 3) {
      return { ok: false, message: "每篇日记最多附带 3 张照片。" };
    }
    for (const item of raw.photos) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return { ok: false, message: "照片列表格式不正确。" };
      }
      const record = item as Record<string, unknown>;
      if (typeof record.id !== "string" || !UUID_RE.test(record.id)) {
        return { ok: false, message: "照片标识无效。" };
      }
      if (
        record.caption !== undefined &&
        record.caption !== null &&
        typeof record.caption !== "string"
      ) {
        return { ok: false, message: "照片说明格式不正确。" };
      }
    }
    photos = parsePhotosJson(JSON.stringify(raw.photos));
  }

  let version = 0;
  if (editing) {
    if (
      typeof raw.version !== "number" ||
      !Number.isSafeInteger(raw.version) ||
      raw.version < 1
    ) {
      return { ok: false, message: "缺少有效的日记版本号，请重新打开日记。" };
    }
    version = raw.version;
  }

  return {
    ok: true,
    input: {
      date,
      title,
      body,
      mood,
      tags,
      photos,
    },
    version,
  };
}
