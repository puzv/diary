import type { Metadata } from "next";

import { requireUser } from "@/lib/auth";
import { getHachimiBootstrap } from "@/lib/companion-data";
import { HachimiShell } from "./hachimi-shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "哈基米 · 伴读小窝",
};

export default async function HachimiPage() {
  const { user } = await requireUser();
  const initial = await getHachimiBootstrap(user.id);

  return <HachimiShell userId={user.id} initial={initial} />;
}
