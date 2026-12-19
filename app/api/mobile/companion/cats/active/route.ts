import { runSetMobileFeaturedCat } from "@/lib/actions/companion/mobile-ops";
import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";

export async function POST(request: Request) {
  const auth = await requireMobileUser();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{ catId?: unknown }>(request);
  if (!body.ok) return body.response;

  const { catId } = body.data;
  if (typeof catId !== "string") {
    return mobileJson({ ok: false, message: "未找到对应的小猫档案。" }, 400);
  }

  try {
    const result = await runSetMobileFeaturedCat(auth.user.id, catId);
    return mobileJson(result, result.ok ? 200 : 400);
  } catch {
    return mobileJson({ ok: false, message: "服务暂时不可用，请稍后重试。" }, 500);
  }
}
