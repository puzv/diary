"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { changePasswordForUser, type ChangePasswordFieldErrors } from "@/lib/account-password";
import { requireUser, SESSION_COOKIE_NAME } from "@/lib/auth";

export type ChangePasswordState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: ChangePasswordFieldErrors;
};

export async function changePasswordAction(
  _previousState: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const { user } = await requireUser();
  const currentToken = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const result = await changePasswordForUser(user.id, currentToken, {
    currentPassword: String(formData.get("currentPassword") ?? ""),
    newPassword: String(formData.get("newPassword") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });

  if (!result.ok) {
    if (result.fieldErrors) {
      return { status: "error", fieldErrors: result.fieldErrors };
    }
    return { status: "error", message: result.message };
  }

  revalidatePath("/account");
  return { status: "success", message: result.message };
}
