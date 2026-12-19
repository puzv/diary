import { revalidatePath } from "next/cache";

import { changePasswordForUser } from "@/lib/account-password";
import { getCurrentRequestToken } from "@/lib/auth";
import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";

export async function POST(request: Request) {
  const auth = await requireMobileUser();
  if (!auth.ok) {
    return auth.response;
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }

  const currentToken = await getCurrentRequestToken();
  const result = await changePasswordForUser(auth.user.id, currentToken, {
    currentPassword: parsedBody.data.currentPassword,
    newPassword: parsedBody.data.newPassword,
    confirmPassword: parsedBody.data.confirmPassword,
  });

  if (!result.ok) {
    const status = result.status === "invalid" ? 400 : 500;
    return mobileJson(
      {
        ok: false,
        message: result.message ?? "请检查密码输入。",
        ...(result.fieldErrors ? { fieldErrors: result.fieldErrors } : {}),
      },
      status,
    );
  }

  revalidatePath("/account");
  return mobileJson({ ok: true, message: result.message }, 200);
}
