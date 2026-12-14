"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandIcon } from "@/components/brand-icon";
import { logoutAction } from "@/lib/actions/auth";
import { clearClientPrefetchCache, useIntentPrefetch } from "@/lib/client-prefetch";
import { EditionPicker, ThemeInkSwitch } from "./edition";
import styles from "./controls.module.css";

export function EditionToolbar() {
  const pathname = usePathname();
  const { linkPrefetchProps } = useIntentPrefetch();
  return (
    <nav className={styles.toolbar} data-edition-toolbar data-minimal-nav aria-label="主导航">
      <div data-minimal-nav-inner>
        <Link href="/timeline" {...linkPrefetchProps("/timeline")} data-minimal-wordmark aria-label="今日哈基米" aria-current={pathname === "/timeline" ? "page" : undefined}>
          <BrandIcon size={20} />
          <span data-minimal-desktop-only="">今日哈基米</span>
        </Link>
        <div data-minimal-nav-links>
          <Link href="/entries/new" {...linkPrefetchProps("/entries/new")} data-minimal-desktop-link transitionTypes={["write-journal"]}
            aria-current={pathname === "/entries/new" ? "page" : undefined}>写今天</Link>
          <Link href="/revisit" {...linkPrefetchProps("/revisit")} data-minimal-desktop-link
            aria-current={pathname === "/revisit" ? "page" : undefined}>搜索与回顾</Link>
          <div data-minimal-switch-group="">
            <EditionPicker routeNavigation />
            <ThemeInkSwitch />
          </div>
          <form action={logoutAction} className="logout-form" onSubmit={() => clearClientPrefetchCache()}>
            <button type="submit">
              <span data-minimal-desktop-only="">退出登录</span>
              <span data-minimal-mobile-only="">退出</span>
            </button>
          </form>
        </div>
      </div>
    </nav>
  );
}
