import { NextResponse } from "next/server";

import { getCurrentSessionLookup, type AuthUser } from "@/lib/auth";

export const MOBILE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

export function mobileJson<T>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json(body, { status, headers: MOBILE_NO_STORE_HEADERS });
}

export async function requireMobileUser(): Promise<
  | { ok: true; user: AuthUser }
  | { ok: false; response: NextResponse<{ ok: false; message: string }> }
> {
  const result = await getCurrentSessionLookup();
  if (result.status === "unavailable") {
    return {
      ok: false,
      response: mobileJson({ ok: false, message: "服务连接波动，请稍后重试。" }, 503),
    };
  }
  if (result.status === "unauthenticated") {
    return {
      ok: false,
      response: mobileJson({ ok: false, message: "请先登录。" }, 401),
    };
  }
  return { ok: true, user: result.user };
}

export async function parseJsonBody<T = Record<string, unknown>>(
  request: Request,
): Promise<
  | { ok: true; data: T }
  | { ok: false; response: NextResponse<{ ok: false; message: string }> }
> {
  try {
    const data: unknown = await request.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return {
        ok: false,
        response: mobileJson({ ok: false, message: "请求体必须是 JSON 对象。" }, 400),
      };
    }
    return { ok: true, data: data as T };
  } catch {
    return {
      ok: false,
      response: mobileJson({ ok: false, message: "无法解析请求 JSON。" }, 400),
    };
  }
}
