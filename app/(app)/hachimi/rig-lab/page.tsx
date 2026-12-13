import { notFound } from "next/navigation";

import { RiveCatWorkbench } from "@/components/companion/rive-cat-workbench";

export const dynamic = "force-dynamic";

export default function HachimiRigLabDevPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <RiveCatWorkbench />;
}
