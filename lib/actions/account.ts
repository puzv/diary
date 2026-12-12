"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  digestSessionToken,
  evictUserCachedSessions,
  hashPassword,
  passwordValidationMessage,
  requireUser,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { confirmPasswordValidationMessage } from "@/lib/auth-rules";

export type ChangePasswordState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  };
};

export async function changePasswordAction(
  _previousState: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const { prisma, user } = await requireUser();
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const fieldErrors: NonNullable<ChangePasswordState["fieldErrors"]> = {};

  if (!currentPassword) {
    fieldErrors.currentPassword = "请输入当前登录密码。";
  }

  const newError = passwordValidationMessage(newPassword);
  if (newError) {
    fieldErrors.newPassword = newError;
  }

  const confirmError = confirmPasswordValidationMessage(newPassword, confirmPassword);
  if (confirmError) {
    fieldErrors.confirmPassword = confirmError;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", fieldErrors };
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });

  if (!account?.passwordHash || !(await verifyPassword(currentPassword, account.passwordHash))) {
    return {
      status: "error",
      fieldErrors: { currentPassword: "当前密码不正确。" },
    };
  }

  const nextHash = await hashPassword(newPassword);
  const currentToken = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentDigest = currentToken ? digestSessionToken(currentToken) : null;

  try {
    await prisma.$executeRaw`
      WITH updated_user AS (
        UPDATE "users"
        SET
          "password_hash" = ${nextHash},
          "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = ${user.id}::uuid
        RETURNING "id"
      )
      DELETE FROM "sessions" s
      USING updated_user u
      WHERE s."user_id" = u."id"
        AND (${currentDigest === null}::boolean OR s."token_digest" <> ${currentDigest ?? ""})
    `;
    evictUserCachedSessions(user.id, currentDigest);
    revalidatePath("/account");
    return { status: "success", message: "登录密码已更新。" };
  } catch {
    return { status: "error", message: "密码暂时没有更新成功，请稍后再试。" };
  }
}
