import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import { isValidEntryDate, todayInDiaryZone } from "@/lib/entries";
import { publishEntryForUser } from "@/lib/entry-publish";
import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";
import { parseEntryJsonPayload } from "@/lib/mobile-entry-validation";
import { getNotebook, isNotebookId } from "@/lib/notebook-data";
import type { NotebookTab } from "@/lib/notebook-types";

function parseTabParam(rawTab: string | null): NotebookTab | null {
  if (rawTab === null || rawTab === "" || rawTab === "entries") return "all";
  if (rawTab === "favorites") return "favorites";
  if (rawTab === "trash") return "trash";
  return null;
}

export async function GET(request: Request) {
  const auth = await requireMobileUser();
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const tab = parseTabParam(searchParams.get("tab"));
  if (!tab) {
    return mobileJson({ ok: false, message: "无效的列表筛选参数。" }, 400);
  }

  const day = searchParams.get("day")?.trim() ?? "";
  if (day && !isValidEntryDate(day)) {
    return mobileJson({ ok: false, message: "日期格式不正确。" }, 400);
  }

  try {
    const data = await getNotebook(auth.user.id, tab, "", day);
    return mobileJson(
      {
        ok: true,
        today: todayInDiaryZone(),
        rows: data.rows,
        dates: data.days,
        trashTotal: data.counts.trash,
      },
      200,
    );
  } catch {
    return mobileJson({ ok: false, message: "日记目录暂时没有取回，请稍后重试。" }, 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireMobileUser();
  if (!auth.ok) {
    return auth.response;
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }

  const rawId = parsedBody.data.id;
  let id: string;
  if (rawId === undefined || rawId === null || rawId === "") {
    id = randomUUID();
  } else if (typeof rawId === "string" && isNotebookId(rawId)) {
    id = rawId;
  } else {
    return mobileJson({ ok: false, message: "无效的日记标识。" }, 400);
  }

  const parsed = parseEntryJsonPayload(parsedBody.data, false);
  if (!parsed.ok) {
    return mobileJson(
      {
        ok: false,
        message: parsed.message,
        ...(parsed.fieldErrors ? { fieldErrors: parsed.fieldErrors } : {}),
      },
      400,
    );
  }

  const result = await publishEntryForUser(auth.user.id, parsed.input, {
    editing: false,
    id,
    draftId: "",
    draftRevision: 0,
    version: 0,
  });
  if (!result.ok) {
    return mobileJson(
      { ok: false, message: result.message },
      result.status === "stale" ? 409 : 500,
    );
  }

  revalidatePath("/timeline");
  revalidatePath("/entries/new");
  revalidatePath("/revisit");
  revalidatePath("/account");
  revalidatePath("/hachimi");
  revalidatePath(`/entries/${result.id}`);
  revalidatePath(`/entries/${result.id}/edit`);

  return mobileJson(
    { ok: true, id: result.id, diaryBondAwarded: result.diaryBondAwarded },
    201,
  );
}
