import { DailySupplyBeacon } from "@/components/companion/daily-supply-beacon";
import { EditionToolbar } from "@/components/edition/toolbar";
import { PrivacyLockGate } from "@/components/privacy-lock";
import { requireDiarySession } from "@/lib/auth";
import { NotebookActionsProvider } from "./timeline/notebook-actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Protected routes must not render before the session is verified. Each page
  // and Server Action also guards itself independently before DB access.
  const user = await requireDiarySession();

  return (
    <div className="app-shell">
      <NotebookActionsProvider key={user.id} ownerId={user.id}>
        <DailySupplyBeacon userId={user.id} />
        <EditionToolbar />
        <div className="page-shell">{children}</div>
        <PrivacyLockGate userId={user.id} />
      </NotebookActionsProvider>
    </div>
  );
}
