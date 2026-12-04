import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { EditionAuth } from "@/components/edition/edition-auth";
import { loginAction, registerAction } from "@/lib/actions/auth";
import { getCurrentSessionUser } from "@/lib/auth";
import { safeAuthNext } from "@/lib/auth-next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "注册今日哈基米",
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  if (await getCurrentSessionUser()) {
    redirect("/timeline");
  }

  const next = safeAuthNext((await searchParams).next);

  return (
    <EditionAuth initialMode="register" loginAction={loginAction} registerAction={registerAction} next={next} />
  );
}
