import { Prisma } from "@prisma/client";

import {
  createAccountWithSessionAndUser,
  hashPassword,
  normalizeUsername,
  passwordValidationMessage,
  REMEMBERED_SESSION_MAX_AGE,
} from "@/lib/auth";
import { confirmPasswordValidationMessage, USERNAME_FORMAT_MESSAGE } from "@/lib/auth-rules";
import type { AuthFieldErrors } from "@/lib/auth-state";
import { getHachimiBootstrap } from "@/lib/companion-data";
import { mobileJson, parseJsonBody } from "@/lib/mobile-api";

const REGISTER_UNAVAILABLE_MESSAGE = "注册暂时没有完成，请稍后再试。";
const USERNAME_TAKEN_MESSAGE = "这个用户名已被使用，请换一个。";
const DUPLICATE_KEY_CODE = "P2002";

function isUsernameDuplicate(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }

  if (error.code === DUPLICATE_KEY_CODE) {
    const target = error.meta?.target;
    if (Array.isArray(target)) {
      return target.includes("username");
    }
    return typeof target === "string" && target.includes("username");
  }

  if (error.code === "P2010") {
    const meta = error.meta as { code?: unknown; message?: unknown } | undefined;
    if (meta?.code !== "23505") {
      return false;
    }
    return typeof meta.message === "string" && meta.message.includes("users_username_key");
  }

  return false;
}

export async function POST(request: Request) {
  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }

  const rawUsername = typeof parsedBody.data.username === "string" ? parsedBody.data.username : "";
  const password = typeof parsedBody.data.password === "string" ? parsedBody.data.password : "";
  const confirmPassword =
    typeof parsedBody.data.confirmPassword === "string" ? parsedBody.data.confirmPassword : "";
  const username = normalizeUsername(rawUsername);
  const fieldErrors: AuthFieldErrors = {};

  if (!username) {
    fieldErrors.username = USERNAME_FORMAT_MESSAGE;
  }

  const passwordError = passwordValidationMessage(password);
  if (passwordError) {
    fieldErrors.password = passwordError;
  }

  const confirmPasswordError = confirmPasswordValidationMessage(password, confirmPassword);
  if (confirmPasswordError) {
    fieldErrors.confirmPassword = confirmPasswordError;
  }

  if (!username || Object.keys(fieldErrors).length > 0) {
    return mobileJson(
      {
        ok: false,
        message:
          fieldErrors.username ??
          fieldErrors.password ??
          fieldErrors.confirmPassword ??
          "请检查注册信息。",
        fieldErrors,
      },
      400,
    );
  }

  let session: Awaited<ReturnType<typeof createAccountWithSessionAndUser>>;

  try {
    const passwordHash = await hashPassword(password);
    session = await createAccountWithSessionAndUser(
      username,
      passwordHash,
      REMEMBERED_SESSION_MAX_AGE,
    );
  } catch (error) {
    if (isUsernameDuplicate(error)) {
      return mobileJson(
        {
          ok: false,
          message: USERNAME_TAKEN_MESSAGE,
          fieldErrors: { username: USERNAME_TAKEN_MESSAGE },
        },
        409,
      );
    }

    return mobileJson({ ok: false, message: REGISTER_UNAVAILABLE_MESSAGE }, 500);
  }

  // Best-effort initialization so the starter companion pack row exists immediately.
  try {
    await getHachimiBootstrap(session.user.id);
  } catch {
    // Companion bootstrap will retry automatically on first companion visit.
  }

  return mobileJson({ ok: true, token: session.token, user: session.user }, 201);
}
