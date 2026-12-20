import { headers } from "next/headers";

import {
  issueSession,
  normalizeUsername,
  passwordValidationMessage,
  REMEMBERED_SESSION_MAX_AGE,
  verifyDummyPassword,
  verifyPassword,
} from "@/lib/auth";
import { beginLoginAttempt, readClientIp } from "@/lib/login-rate-limit";
import { mobileJson, parseJsonBody } from "@/lib/mobile-api";
import { getPrisma, withTransientDbRetry } from "@/lib/prisma";

const INVALID_LOGIN_MESSAGE = "用户名或密码不正确。";
const LOGIN_UNAVAILABLE_MESSAGE = "登录暂时没有完成，请稍后再试。";

export async function POST(request: Request) {
  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }

  const rawUsername = typeof parsedBody.data.username === "string" ? parsedBody.data.username : "";
  const password = typeof parsedBody.data.password === "string" ? parsedBody.data.password : "";
  const username = normalizeUsername(rawUsername);
  const attempt = beginLoginAttempt(username, readClientIp(await headers()));

  if ("retryAfterMinutes" in attempt) {
    return mobileJson(
      { ok: false, message: `尝试次数过多，请 ${attempt.retryAfterMinutes} 分钟后再试。` },
      429,
    );
  }

  let outcome: "failure" | "success" | "ignored" = "ignored";

  try {
    if (!username || passwordValidationMessage(password)) {
      outcome = "failure";
      return mobileJson({ ok: false, message: INVALID_LOGIN_MESSAGE }, 401);
    }

    const account = await withTransientDbRetry(() =>
      getPrisma().user.findUnique({
        where: { username },
        select: { id: true, displayName: true, username: true, passwordHash: true },
      }),
    );

    if (!account?.passwordHash) {
      // Legacy accounts have no login credentials; match scrypt cost to avoid account enumeration.
      await verifyDummyPassword(password);
      outcome = "failure";
      return mobileJson({ ok: false, message: INVALID_LOGIN_MESSAGE }, 401);
    }

    if (!(await verifyPassword(password, account.passwordHash))) {
      outcome = "failure";
      return mobileJson({ ok: false, message: INVALID_LOGIN_MESSAGE }, 401);
    }

    const user = {
      id: account.id,
      displayName: account.displayName,
      username: account.username,
    };
    const token = await withTransientDbRetry(() =>
      issueSession(account.id, REMEMBERED_SESSION_MAX_AGE, user),
    );
    outcome = "success";
    return mobileJson({ ok: true, token, user }, 200);
  } catch {
    return mobileJson({ ok: false, message: LOGIN_UNAVAILABLE_MESSAGE }, 500);
  } finally {
    attempt.finish(outcome);
  }
}
