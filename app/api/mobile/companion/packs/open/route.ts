import { runPullCatBoosterPack } from "@/lib/actions/companion/gacha-and-dispatch";
import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";

export async function POST(request: Request) {
  const auth = await requireMobileUser();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{ requestId?: unknown; payMode?: unknown }>(request);
  if (!body.ok) return body.response;

  const { requestId, payMode } = body.data;
  if (typeof requestId !== "string") {
    return mobileJson({ ok: false, message: "请求凭据格式无效，请重试。" }, 400);
  }
  if (payMode !== "pack" && payMode !== "stamps") {
    return mobileJson({ ok: false, message: "无效的拆包方式。" }, 400);
  }

  try {
    const result = await runPullCatBoosterPack(requestId, payMode);
    return mobileJson(result, result.ok ? 200 : 400);
  } catch {
    return mobileJson({ ok: false, message: "服务暂时不可用，请稍后重试。" }, 500);
  }
}
