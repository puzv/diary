"use client";

import { useLayoutEffect, useRef, type HTMLAttributes, type ReactNode } from "react";
import moments from "./moments.module.css";

type SlidingTabsProps = HTMLAttributes<HTMLElement> & {
  as?: "nav" | "div";
  activeSelector: string;
  dependency: string;
  children: ReactNode;
};

export function SlidingTabs({
  as = "div",
  activeSelector,
  dependency,
  className,
  children,
  ...props
}: SlidingTabsProps) {
  const hostRef = useRef<HTMLDivElement & HTMLElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    const cursor = cursorRef.current;
    if (!host || !cursor) return;

    function sync() {
      if (!host || !cursor) return;
      const active = host.querySelector<HTMLElement>(activeSelector);
      if (!active || active.offsetWidth === 0) {
        cursor.style.opacity = "0";
        return;
      }
      cursor.style.opacity = "1";
      cursor.style.width = `${active.offsetWidth}px`;
      cursor.style.transform = `translateX(${active.offsetLeft}px)`;
    }

    sync();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(sync) : null;
    observer?.observe(host);
    window.addEventListener("resize", sync);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, [activeSelector, dependency]);

  const combinedClass = className ? `${className} ${moments.slidingHost}` : moments.slidingHost;
  const Tag = as;

  return (
    <Tag ref={hostRef} className={combinedClass} {...props}>
      {children}
      <span ref={cursorRef} aria-hidden="true" className={moments.slidingCursor} />
    </Tag>
  );
}
