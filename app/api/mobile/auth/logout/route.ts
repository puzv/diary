import { getCurrentRequestToken, revokeSession } from "@/lib/auth";
import { mobileJson } from "@/lib/mobile-api";

const LOGOUT_UNAVAILABLE_MESSAGE = "退出登录暂时没有完成，请稍后再试。";

export async function POST() {
  const token = await getCurrentRequestToken();

  try {
    await revokeSession(token ?? undefined);
  } catch {
    return mobileJson({ ok: false, message: LOGOUT_UNAVAILABLE_MESSAGE }, 500);
  }

  return mobileJson({ ok: true }, 200);
}
