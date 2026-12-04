"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { useEdition } from "@/components/edition/edition";

function MinimalWritingTools({ allowFocus }: { allowFocus: boolean }) {
  const searchParams = useSearchParams();
  const focused = allowFocus && searchParams.get("focus") === "1";
  const tools = useRef<HTMLDivElement>(null);

  function changeFocus(value: boolean) {
    const url = new URL(location.href);
    if (value) url.searchParams.set("focus", "1");
    else url.searchParams.delete("focus");
    window.history.replaceState(null, "", url);
  }

  useEffect(() => {
    if (!allowFocus && new URLSearchParams(location.search).get("focus") === "1") {
      changeFocus(false);
    }
  }, [allowFocus]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const row = tools.current;
    root.toggleAttribute("data-writing-focus", focused);
    if (!focused || !row) return;

    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && !event.isComposing &&
        !document.querySelector("dialog[open], [aria-expanded='true']")) changeFocus(false);
    }
    const reveal = (event: PointerEvent) => {
      // Keep the tools revealed while crossing from the top edge to either control.
      const overTools = row.hasAttribute("data-focus-reveal") &&
        event.target instanceof Node && row.contains(event.target);
      row.toggleAttribute("data-focus-reveal", event.clientY < 64 || overTools);
    };
    function move(event: PointerEvent) {
      if (event.pointerType !== "touch") reveal(event);
    }
    function tap(event: PointerEvent) {
      if (event.pointerType === "touch") reveal(event);
    }
    const hide = () => row.removeAttribute("data-focus-reveal");

    window.addEventListener("keydown", escape);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", tap);
    root.addEventListener("pointerleave", hide);
    return () => {
      root.removeAttribute("data-writing-focus");
      hide();
      window.removeEventListener("keydown", escape);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", tap);
      root.removeEventListener("pointerleave", hide);
    };
  }, [focused]);

  return (
    <div data-minimal-writing-tools ref={tools}>
      <Link href="/timeline" prefetch={true} transitionTypes={["return-journal"]}>← 目录</Link>
      {allowFocus && (
        <button data-writing-focus-control type="button" aria-pressed={focused} onClick={() => changeFocus(!focused)}>
          {focused ? "退出专注" : "专注"}
        </button>
      )}
    </div>
  );
}

export function WritingDesk({ title, children }: { title: string; children: ReactNode }) {
  const { edition } = useEdition();

  return (
    <main data-writing-desk data-minimal-writing="">
      <MinimalWritingTools allowFocus={edition === "minimal"} />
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
