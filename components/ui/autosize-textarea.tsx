"use client";

import type React from "react";
import { useCallback, useLayoutEffect, useRef } from "react";

type AutosizeTextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  minRows?: number;
  maxRows?: number;
};

export function AutosizeTextarea({
  minRows = 8,
  maxRows,
  value,
  style,
  ...rest
}: AutosizeTextareaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  const syncHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;

    const computed = window.getComputedStyle(el);
    const fontSize = Number.parseFloat(computed.fontSize) || 16;
    const lineHeight = Number.parseFloat(computed.lineHeight) || fontSize * 1.9;
    const verticalPadding =
      (Number.parseFloat(computed.paddingTop) || 0) +
      (Number.parseFloat(computed.paddingBottom) || 0);
    const verticalBorder =
      (Number.parseFloat(computed.borderTopWidth) || 0) +
      (Number.parseFloat(computed.borderBottomWidth) || 0);
    const boxExtra = computed.boxSizing === "border-box" ? verticalPadding + verticalBorder : 0;

    const minHeight = minRows * lineHeight + boxExtra;
    const maxHeight = typeof maxRows === "number" ? maxRows * lineHeight + boxExtra : null;

    el.style.height = "auto";
    const measured = el.scrollHeight + (computed.boxSizing === "border-box" ? verticalBorder : 0);
    const clamped = maxHeight !== null ? Math.min(Math.max(measured, minHeight), maxHeight) : Math.max(measured, minHeight);

    el.style.height = `${Math.ceil(clamped)}px`;
    el.style.overflowY = maxHeight !== null && measured > maxHeight ? "auto" : "hidden";
  }, [minRows, maxRows]);

  useLayoutEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth;
        syncHeight();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncHeight]);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      style={style}
      {...rest}
    />
  );
}
