"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export function WritingDesk({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main data-writing-desk data-minimal-writing="">
      <div data-minimal-writing-tools>
        <Link href="/timeline" prefetch={true} transitionTypes={["return-journal"]}>← 目录</Link>
      </div>
      <section data-writing-sheet aria-labelledby="writing-heading">
        <div data-writing-leaf>
          <h1 id="writing-heading" className="sr-only">{title}</h1>
          <div className="appearance-spread">
            <div data-minimal-paper="">
              {children}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
