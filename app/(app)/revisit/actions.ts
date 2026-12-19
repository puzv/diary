"use server";

import { requireUser } from "@/lib/auth";
import { isMood, isValidEntryDate, todayInDiaryZone } from "@/lib/entries";
import { isNotebookId } from "@/lib/notebook-data";
import { queryMemoryMatch, runSearchQuery } from "@/lib/revisit-queries";
import { normalizeTag } from "@/lib/tags";
import { emptySearch, recallOptions, type MinimalMemoryState, type SearchState } from "./revisit-types";

export async function searchJournal(
  expectedOwner: string, _previous: SearchState, form: FormData,
): Promise<SearchState> {
  const { prisma, user } = await requireUser();
  const error = (message: string): SearchState => ({ ...emptySearch, phase: "error", message });
  if (expectedOwner !== user.id) return error("登录账号已切换，请刷新页面。");
  const turn = form.get("turn");
  if (turn === "clear") return emptySearch;
  const value = form.get("phrase");
  const mood = form.get("mood");
  const rawTag = form.get("tag");
  if (typeof value !== "string" || value.length > 120 || value.includes("\u0000") ||
      typeof mood !== "string" || (mood !== "" && (!/^[1-5]$/.test(mood) || !isMood(Number(mood)))) ||
      (rawTag !== null && typeof rawTag !== "string")) {
    return error("请检查关键词、心情与标签后重试。");
  }
  const phrase = value.trim();
  const tag = typeof rawTag === "string" ? (normalizeTag(rawTag) ?? "") : "";
  if (!phrase && !mood && !tag) return error("请输入关键词，或选一种心情或标签。");

  const newer = turn === "newer";
  const older = turn === "older";
  let cursorDate: string | undefined;
  let cursorId: string | undefined;
  if (newer || older) {
    const date = form.get("cursorDate");
    const id = form.get("cursorId");
    if (typeof date !== "string" || !isValidEntryDate(date) || !isNotebookId(id)) {
      return error("翻页位置无效，请重新查找。");
    }
    cursorDate = date;
    cursorId = id;
  }

  try {
    return await runSearchQuery(prisma, {
      ownerId: user.id,
      phrase,
      mood,
      tag,
      turn: newer ? "newer" : older ? "older" : null,
      cursorDate,
      cursorId,
    });
  } catch {
    return error("日记暂时没有取回，请稍后重试。");
  }
}

export async function recallMinimalJournal(
  expectedOwner: string, _previous: MinimalMemoryState, form: FormData,
): Promise<MinimalMemoryState> {
  const { prisma, user } = await requireUser();
  if (expectedOwner !== user.id) return { message: "登录账号已切换，请刷新页面。" };
  const localDate = form.get("today");
  const today = typeof localDate === "string" && isValidEntryDate(localDate)
    ? localDate : todayInDiaryZone();
  const choice = recallOptions.find(option => option.value === form.get("recall"))?.value ?? "auto";

  try {
    return await queryMemoryMatch(prisma, user.id, today, choice);
  } catch {
    return { message: "旧日记暂时没有取回，请稍后重试。" };
  }
}
