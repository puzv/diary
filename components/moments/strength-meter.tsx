"use client";

import type { CSSProperties } from "react";
import moments from "./strength-meter.module.css";

function evaluateStrength(password: string): { score: number; label: string; color: string } {
  if (password.length < 8) {
    const missing = 8 - password.length;
    return {
      score: 1,
      label: `还差 ${missing} 位满 8 位字符`,
      color: "var(--m-mark, #c84b38)",
    };
  }
  const hasLetterAndDigit = /[a-zA-Z]/.test(password) && /\d/.test(password);
  const hasUpperAndLowerOrSymbol = /[^a-zA-Z0-9]/.test(password) || (/[A-Z]/.test(password) && /[a-z]/.test(password));
  if (password.length >= 12 && hasLetterAndDigit && hasUpperAndLowerOrSymbol) {
    return { score: 4, label: "强度极佳 · 可安心使用", color: "var(--m-sage, #3d7a5a)" };
  }
  if (hasLetterAndDigit) {
    return { score: 3, label: "强度良好 · 字母与数字组合", color: "var(--m-sage, #3d7a5a)" };
  }
  return { score: 2, label: "基础可用 · 建议混入数字或符号", color: "#c2842c" };
}

export function StrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const { score, label, color } = evaluateStrength(password);

  return (
    <div className={moments.meterWrap} style={{ "--tone": color } as CSSProperties} aria-live="polite">
      <div className={moments.meterBars} aria-hidden="true">
        {[0, 1, 2, 3].map(index => (
          <i
            key={index}
            className={moments.meterSeg}
            style={{ "--seg-i": index } as CSSProperties}
            data-on={index < score ? "" : undefined}
          />
        ))}
      </div>
      <p className={moments.meterText} style={{ color: score >= 3 ? color : undefined }}>
        {label}
      </p>
    </div>
  );
}
