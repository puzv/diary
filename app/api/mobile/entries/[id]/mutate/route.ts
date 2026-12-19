import { revalidatePath } from "next/cache";

import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";
import { isNotebookId } from "@/lib/notebook-data";
import { runNotebookMutationForUser } from "@/lib/notebook-mutations";
import type { NotebookOperation } from "@/lib/notebook-types";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const ALLOWED_ENTRY_OPERATIONS = new Set<NotebookOperation>([
  "favorite",
  "unfavorite",
  "trash",
  "restore",
  "purge",
]);

const ALLOWED_DRAFT_OPERATIONS = new Set<NotebookOperation>([
  "restore",
  "purge",
]);

function isAllowedOperation(
  kind: "entry" | "draft",
  value: unknown,
): value is NotebookOperation {
  if (typeof value !== "string") return false;
  return kind === "draft"
    ? ALLOWED_DRAFT_OPERATIONS.has(value as NotebookOperation)
    : ALLOWED_ENTRY_OPERATIONS.has(value as NotebookOperation);
}

export async function POST(request: Request, context: RouteContext) {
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

  const rawKind = parsedBody.data.kind;
  const kind = rawKind === undefined || rawKind === null ? "entry" : rawKind;
  if (kind !== "entry" && kind !== "draft") {
    return mobileJson({ ok: false, message: "无法识别的记录类型。" }, 400);
  }

  const operation = parsedBody.data.operation;
  if (!isAllowedOperation(kind, operation)) {
    return mobileJson({ ok: false, message: "无法执行这个操作。" }, 400);
  }

  const result = await runNotebookMutationForUser(auth.user.id, {
    id,
    kind,
    operation,
  });
  if (!result.ok) {
    const status =
      result.status === "invalid" ? 400 : result.status === "stale" ? 409 : 500;
    return mobileJson({ ok: false, message: result.message }, status);
  }

  revalidatePath("/timeline");
  revalidatePath("/entries/new");
  revalidatePath("/revisit");
  revalidatePath("/account");
  revalidatePath(`/entries/${id}`);
  revalidatePath(`/entries/${id}/edit`);

  return mobileJson({ ok: true, message: result.message }, 200);
}
