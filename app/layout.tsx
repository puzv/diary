import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { EditionProvider } from "@/components/edition/edition";
import { editionCookie, readEdition, readThemeMode, themeCookie } from "@/lib/edition";

import "./globals.css";
import "./editions/minimal.css";

export const metadata: Metadata = {
  title: {
    default: "今日哈基米 · 私人日记",
    template: "%s · 今日哈基米",
  },
  description: "把不必与人说的日子，安静地留在这里。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf8f4",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const store = await cookies();
  const mode = readEdition(store.get(editionCookie)?.value);
  const theme = readThemeMode(store.get(themeCookie)?.value);
  return (
    <html
      lang="zh-CN"
      data-edition="minimal"
      data-mode={mode}
      data-theme={theme}
      suppressHydrationWarning
    >
      <body>
        <EditionProvider initialEdition={mode} initialTheme={theme}>
          {children}
        </EditionProvider>
      </body>
    </html>
  );
}
