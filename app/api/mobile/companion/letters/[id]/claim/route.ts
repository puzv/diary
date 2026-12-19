import { runClaimCompanionLetterGift } from "@/lib/actions/companion/letters";
import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireMobileUser();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{ requestId?: unknown }>(request);
  if (!body.ok) return body.response;

  const { requestId } = body.data;
  if (typeof requestId !== "string") {
    return mobileJson({ ok: false, message: "请求参数无效，请重试。" }, 400);
  }

  try {
    const { id } = await context.params;
    const result = await runClaimCompanionLetterGift(requestId, id);
    return mobileJson(result, result.ok ? 200 : 400);
  } catch {
    return mobileJson({ ok: false, message: "服务暂时不可用，请稍后重试。" }, 500);
  }
}
