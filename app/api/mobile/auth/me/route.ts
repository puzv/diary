import { mobileJson, requireMobileUser } from "@/lib/mobile-api";

export async function GET() {
  const auth = await requireMobileUser();
  if (!auth.ok) {
    return auth.response;
  }

  return mobileJson({ ok: true, user: auth.user }, 200);
}
