import { recallOptions } from "@/app/(app)/revisit/revisit-types";
import { isMood, isValidEntryDate, todayInDiaryZone } from "@/lib/entries";
import { mobileJson, requireMobileUser } from "@/lib/mobile-api";
import { isNotebookId } from "@/lib/notebook-data";
import { getPrisma } from "@/lib/prisma";
import { queryMemoryMatch, runSearchQuery } from "@/lib/revisit-queries";
import { normalizeTag } from "@/lib/tags";

export async function GET(request: Request) {
  const auth = await requireMobileUser();
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") ?? "recall";

  if (mode === "recall") {
    const localDate = searchParams.get("today");
    const today = localDate && isValidEntryDate(localDate) ? localDate : todayInDiaryZone();
    const rawRecall = searchParams.get("recall");
    const choice = recallOptions.find((option) => option.value === rawRecall)?.value ?? "auto";

    try {
      const result = await queryMemoryMatch(getPrisma(), auth.user.id, today, choice);
      return mobileJson({ ok: true, mode: "recall", today, recall: choice, ...result }, 200);
    } catch {
      return mobileJson({ ok: false, message: "旧日记暂时没有取回，请稍后重试。" }, 500);
    }
  }

  if (mode === "search") {
    const value = searchParams.get("phrase") ?? "";
    const mood = searchParams.get("mood") ?? "";
    const rawTag = searchParams.get("tag") ?? "";
    if (
      value.length > 120 ||
      value.includes("\u0000") ||
      (mood !== "" && (!/^[1-5]$/.test(mood) || !isMood(Number(mood))))
    ) {
      return mobileJson({ ok: false, message: "请检查关键词、心情与标签后重试。" }, 400);
    }

    const phrase = value.trim();
    const tag = normalizeTag(rawTag) ?? "";
    if (!phrase && !mood && !tag) {
      return mobileJson({ ok: false, message: "请输入关键词，或选一种心情或标签。" }, 400);
    }

    const rawTurn = searchParams.get("turn");
    if (rawTurn !== null && rawTurn !== "" && rawTurn !== "newer" && rawTurn !== "older") {
      return mobileJson({ ok: false, message: "翻页位置无效，请重新查找。" }, 400);
    }
    const turn: "newer" | "older" | null =
      rawTurn === "newer" ? "newer" : rawTurn === "older" ? "older" : null;

    let cursorDate: string | undefined;
    let cursorId: string | undefined;
    if (turn) {
      const date = searchParams.get("cursorDate");
      const id = searchParams.get("cursorId");
      if (typeof date !== "string" || !isValidEntryDate(date) || !isNotebookId(id)) {
        return mobileJson({ ok: false, message: "翻页位置无效，请重新查找。" }, 400);
      }
      cursorDate = date;
      cursorId = id;
    }

    try {
      const result = await runSearchQuery(getPrisma(), {
        ownerId: auth.user.id,
        phrase,
        mood,
        tag,
        turn,
        cursorDate,
        cursorId,
      });
      return mobileJson({ ok: true, mode: "search", ...result }, 200);
    } catch {
      return mobileJson({ ok: false, message: "日记暂时没有取回，请稍后重试。" }, 500);
    }
  }

  return mobileJson({ ok: false, message: "无效的回顾查询模式。" }, 400);
}
