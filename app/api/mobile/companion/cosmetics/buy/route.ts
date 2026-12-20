import {
  type BuyMobileCosmeticKind,
  runBuyMobileCosmetic,
} from "@/lib/actions/companion/mobile-ops";
import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";

export async function POST(request: Request) {
  const auth = await requireMobileUser();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{
    requestId?: unknown;
    kind?: unknown;
    itemId?: unknown;
  }>(request);
  if (!body.ok) return body.response;

  const { requestId, kind, itemId } = body.data;
  if (typeof requestId !== "string") {
    return mobileJson({ ok: false, message: "请求凭据格式无效，请重试。" }, 400);
  }
  if (kind !== "accessory" && kind !== "scene") {
    return mobileJson({ ok: false, message: "装扮类型无效。" }, 400);
  }
  if (typeof itemId !== "string" || itemId.length === 0) {
    return mobileJson({ ok: false, message: "装扮编号无效。" }, 400);
  }

  try {
    const result = await runBuyMobileCosmetic(
      auth.user.id,
      requestId,
      kind as BuyMobileCosmeticKind,
      itemId,
    );
    return mobileJson(result, result.ok ? 200 : 400);
  } catch {
    return mobileJson({ ok: false, message: "服务暂时不可用，请稍后重试。" }, 500);
  }
}
