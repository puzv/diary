"use client";

import { useLayoutEffect, useRef, type HTMLAttributes, type ReactNode } from "react";
import moments from "./sliding-tabs.module.css";
import { createSpring, isMotionEnabled, type SpringController } from "./spring";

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
  const springRef = useRef<SpringController | null>(null);
  const stretchAnimRef = useRef<Animation | null>(null);
  const lastDependencyRef = useRef(dependency);
  const hasMountedRef = useRef(false);

  useLayoutEffect(() => {
    const host = hostRef.current;
    const cursor = cursorRef.current;
    if (!host || !cursor) return;

    if (!springRef.current) {
      springRef.current = createSpring([0, 0], ([left, width]) => {
        const el = cursorRef.current;
        if (!el) return;
        el.style.width = `${Math.max(0, width).toFixed(1)}px`;
        el.style.transform = `translateX(${left.toFixed(1)}px)`;
      });
    }

    function place(animate: boolean) {
      const container = hostRef.current;
      const bar = cursorRef.current;
      const spring = springRef.current;
      if (!container || !bar || !spring) return;

      const active = container.querySelector<HTMLElement>(activeSelector);
      if (!active || active.offsetWidth === 0) {
        bar.style.opacity = "0";
        return;
      }

      bar.style.opacity = "1";
      const next: [number, number] = [active.offsetLeft, active.offsetWidth];

      if (animate && isMotionEnabled()) {
        spring.to(next);
        if (typeof bar.animate === "function") {
          stretchAnimRef.current?.cancel();
          stretchAnimRef.current = bar.animate(
            [{ scale: "1 1" }, { scale: "1.12 1.45", offset: 0.35 }, { scale: "1 1" }],
            { duration: 360, easing: "ease-out" },
          );
        }
      } else {
        spring.set(next);
      }
    }

    const dependencyChanged = hasMountedRef.current && lastDependencyRef.current !== dependency;
    hasMountedRef.current = true;
    lastDependencyRef.current = dependency;
    place(dependencyChanged);

    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => place(false)) : null;
    observer?.observe(host);
    const onResize = () => place(false);
    window.addEventListener("resize", onResize);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", onResize);
      springRef.current?.stop();
      stretchAnimRef.current?.cancel();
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
