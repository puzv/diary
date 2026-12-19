import { runFeedMobileCat } from "@/lib/actions/companion/mobile-ops";
import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";

export async function POST(request: Request) {
  const auth = await requireMobileUser();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{ requestId?: unknown; catId?: unknown }>(request);
  if (!body.ok) return body.response;

  const { requestId, catId } = body.data;
  if (typeof requestId !== "string") {
    return mobileJson({ ok: false, message: "请求凭据格式无效，请重试。" }, 400);
  }

  let optionalCatId: string | undefined;
  if (catId !== undefined && catId !== null) {
    if (typeof catId !== "string") {
      return mobileJson({ ok: false, message: "未找到对应的小猫档案。" }, 400);
    }
    optionalCatId = catId;
  }

  try {
    const result = await runFeedMobileCat(auth.user.id, requestId, optionalCatId);
    return mobileJson(result, result.ok ? 200 : 400);
  } catch {
    return mobileJson({ ok: false, message: "服务暂时不可用，请稍后重试。" }, 500);
  }
}
