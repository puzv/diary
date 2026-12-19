"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth";
import { parseEntryForm } from "@/lib/entry-form-validation";
import { publishEntryForUser, STALE_ENTRY_MESSAGE } from "@/lib/entry-publish";
import type { EntryState } from "@/lib/entry-state";
import { isNotebookId } from "@/lib/notebook-data";

const stale: EntryState = { status: "error", message: STALE_ENTRY_MESSAGE };

async function publish(formData: FormData, editing: boolean): Promise<EntryState> {
  const parsed = parseEntryForm(formData);
  if (!parsed.ok) return parsed.state;
  const draftId = String(formData.get("draft_id") ?? "");
  const revision = Number(formData.get("draft_revision") ?? 0);
  const version = Number(formData.get("version"));
  const id = editing ? String(formData.get("entry_id") ?? "") : draftId || randomUUID();
  if (!isNotebookId(id) || (draftId && draftId !== id) || !Number.isSafeInteger(revision) || revision < 0 ||
      (editing && (!Number.isSafeInteger(version) || version < 1))) return stale;

  const { user } = await requireUser();
  if (formData.has("editor_owner_id") && formData.get("editor_owner_id") !== user.id) {
    return { status: "error", message: "登录账号已切换，请重新打开日记。" };
  }

  const result = await publishEntryForUser(user.id, parsed, {
    editing,
    id,
    draftId,
    draftRevision: revision,
    version,
  });
  if (!result.ok) {
    return {
      status: "error",
      message: result.status === "draft_conflict" ? STALE_ENTRY_MESSAGE : result.message,
    };
  }
  revalidatePath("/timeline");
  revalidatePath("/entries/new");
  revalidatePath("/revisit");
  revalidatePath("/account");
  revalidatePath("/hachimi");
  revalidatePath(`/entries/${result.id}`);
  revalidatePath(`/entries/${result.id}/edit`);
  redirect(`/entries/${result.id}`);
}

export async function createEntryAction(_state: EntryState, data: FormData) {
  return publish(data, false);
}

export async function updateEntryAction(_state: EntryState, data: FormData) {
  return publish(data, true);
}
