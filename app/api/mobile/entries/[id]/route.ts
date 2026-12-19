import { revalidatePath } from "next/cache";

import { publishEntryForUser } from "@/lib/entry-publish";
import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";
import { parseEntryJsonPayload } from "@/lib/mobile-entry-validation";
import { getEntryDetailBundle, isNotebookId } from "@/lib/notebook-data";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireMobileUser();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isNotebookId(id)) {
    return mobileJson({ ok: false, message: "找不到这篇日记。" }, 404);
  }

  try {
    const bundle = await getEntryDetailBundle(auth.user.id, id);
    if (!bundle) {
      return mobileJson({ ok: false, message: "找不到这篇日记。" }, 404);
    }
    return mobileJson({ ok: true, ...bundle }, 200);
  } catch {
    return mobileJson({ ok: false, message: "日记暂时没有取回，请稍后重试。" }, 500);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireMobileUser();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isNotebookId(id)) {
    return mobileJson({ ok: false, message: "无效的日记标识。" }, 400);
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }

  const parsed = parseEntryJsonPayload(parsedBody.data, true);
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
    editing: true,
    id,
    draftId: "",
    draftRevision: 0,
    version: parsed.version,
    discardDraft: parsedBody.data.discardDraft === true,
  });
  if (!result.ok) {
    const code =
      result.status === "draft_conflict"
        ? "DRAFT_CONFLICT"
        : result.status === "stale"
          ? "VERSION_CONFLICT"
          : undefined;
    return mobileJson(
      {
        ok: false,
        message: result.message,
        ...(code ? { code } : {}),
      },
      result.status === "error" ? 500 : 409,
    );
  }

  revalidatePath("/timeline");
  revalidatePath("/entries/new");
  revalidatePath("/revisit");
  revalidatePath("/account");
  revalidatePath("/hachimi");
  revalidatePath(`/entries/${result.id}`);
  revalidatePath(`/entries/${result.id}/edit`);

  return mobileJson({ ok: true, id: result.id }, 200);
}
