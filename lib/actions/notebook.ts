"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { runNotebookMutationForUser } from "@/lib/notebook-mutations";
import type { NotebookMutation } from "@/lib/notebook-types";

export async function mutateNotebook(input: NotebookMutation & { expectedOwnerId: string }): Promise<{ ok: boolean; message: string }> {
  const { user } = await requireUser();
  if (input?.expectedOwnerId !== user.id) return { ok: false, message: "登录账号已切换，请重新打开日记。" };
  const result = await runNotebookMutationForUser(user.id, input);
  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath("/timeline");
  revalidatePath("/entries/new");
  revalidatePath("/revisit");
  revalidatePath("/account");
  if (input.operation !== "empty") {
    revalidatePath(`/entries/${input.id}`);
    revalidatePath(`/entries/${input.id}/edit`);
  }
  return { ok: true, message: result.message };
}
