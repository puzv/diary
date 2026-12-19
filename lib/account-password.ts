import {
  digestSessionToken,
  evictUserCachedSessions,
  hashPassword,
  passwordValidationMessage,
  verifyPassword,
} from "@/lib/auth";
import { confirmPasswordValidationMessage } from "@/lib/auth-rules";
import { getPrisma } from "@/lib/prisma";

export type ChangePasswordFieldErrors = {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
};

export type ChangePasswordResult =
  | { ok: true; message: string }
  | {
      ok: false;
      status: "invalid" | "error";
      message?: string;
      fieldErrors?: ChangePasswordFieldErrors;
    };

export async function changePasswordForUser(
  userId: string,
  currentToken: string | null | undefined,
  input: {
    currentPassword?: unknown;
    newPassword?: unknown;
    confirmPassword?: unknown;
  },
): Promise<ChangePasswordResult> {
  const currentPassword = typeof input.currentPassword === "string" ? input.currentPassword : "";
  const newPassword = typeof input.newPassword === "string" ? input.newPassword : "";
  const confirmPassword = typeof input.confirmPassword === "string" ? input.confirmPassword : "";
  const fieldErrors: ChangePasswordFieldErrors = {};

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
    return {
      ok: false,
      status: "invalid",
      message:
        fieldErrors.currentPassword ??
        fieldErrors.newPassword ??
        fieldErrors.confirmPassword ??
        "请检查密码输入。",
      fieldErrors,
    };
  }

  try {
    const prisma = getPrisma();
    const account = await prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });

    if (!account?.passwordHash || !(await verifyPassword(currentPassword, account.passwordHash))) {
      return {
        ok: false,
        status: "invalid",
        message: "当前密码不正确。",
        fieldErrors: { currentPassword: "当前密码不正确。" },
      };
    }

    const nextHash = await hashPassword(newPassword);
    const currentDigest = currentToken ? digestSessionToken(currentToken) : null;

    await prisma.$executeRaw`
      WITH updated_user AS (
        UPDATE "users"
        SET
          "password_hash" = ${nextHash},
          "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = ${userId}::uuid
        RETURNING "id"
      )
      DELETE FROM "sessions" s
      USING updated_user u
      WHERE s."user_id" = u."id"
        AND (${currentDigest === null}::boolean OR s."token_digest" <> ${currentDigest ?? ""})
    `;
    evictUserCachedSessions(userId, currentDigest);
    return { ok: true, message: "登录密码已更新。" };
  } catch {
    return { ok: false, status: "error", message: "密码暂时没有更新成功，请稍后再试。" };
  }
}
