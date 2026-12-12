"use client";

import styles from "./hachimi.module.css";

export type NookIconName =
  | "book"
  | "atelier"
  | "letter"
  | "stamp"
  | "fish"
  | "pack"
  | "bowl"
  | "feather"
  | "lamp"
  | "flip"
  | "stash"
  | "close"
  | "flask"
  | "plus"
  | "check"
  | "bell"
  | "seal"
  | "sparkle"
  | "study"
  | "cafe"
  | "rest"
  | "chevronLeft"
  | "chevronRight"
  | "sun"
  | "moon";

export function NookIcon({
  name,
  size = 16,
  className,
}: {
  name: NookIconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.55}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {name === "book" ? (
        <>
          <path d="M10 4.5C8.2 3.6 5.6 3.5 3.2 4.2V15.6C5.6 14.9 8.2 15 10 16M10 4.5C11.8 3.6 14.4 3.5 16.8 4.2V15.6C14.4 14.9 11.8 15 10 16M10 4.5V16" />
          <path d="M5.5 7.5H7.8M12.2 7.5H14.5" opacity={0.65} />
        </>
      ) : name === "atelier" ? (
        <>
          <rect x="3.2" y="3.5" width="5.8" height="5.8" rx="1.4" />
          <rect x="11" y="3.5" width="5.8" height="5.8" rx="1.4" />
          <rect x="3.2" y="11" width="5.8" height="5.8" rx="1.4" />
          <path d="M13.9 11.2V16.6M11.2 13.9H16.6" />
        </>
      ) : name === "letter" ? (
        <>
          <rect x="2.8" y="4.5" width="14.4" height="11" rx="2" />
          <path d="M3.4 5.4L10 10.4L16.6 5.4" />
        </>
      ) : name === "stamp" ? (
        <>
          <circle cx="10" cy="11.6" r="2.7" />
          <circle cx="6.2" cy="8" r="1.25" />
          <circle cx="8.8" cy="6.2" r="1.25" />
          <circle cx="11.6" cy="6.2" r="1.25" />
          <circle cx="14" cy="8" r="1.25" />
        </>
      ) : name === "fish" ? (
        <>
          <path d="M3.2 10C5.4 6.7 9.8 6.4 13.4 10C9.8 13.6 5.4 13.3 3.2 10Z" />
          <path d="M13.4 10L16.8 7.3V12.7L13.4 10Z" />
          <circle cx="6.6" cy="9.5" r="0.7" fill="currentColor" stroke="none" />
        </>
      ) : name === "pack" ? (
        <>
          <rect x="4.5" y="3.2" width="11" height="13.6" rx="2" />
          <path d="M4.8 6.4H15.2" strokeDasharray="1.8 1.8" />
          <circle cx="10" cy="11.3" r="2.1" />
        </>
      ) : name === "bowl" ? (
        <>
          <path d="M3.5 9.8H16.5L15.1 14.5C14.8 15.3 14 15.8 13.1 15.8H6.9C6 15.8 5.2 15.3 4.9 14.5L3.5 9.8Z" />
          <path d="M6.8 7.2C7.6 5.8 9.2 5.8 10 7.2C10.8 5.8 12.4 5.8 13.2 7.2" />
        </>
      ) : name === "feather" ? (
        <>
          <path d="M15.8 4.2C11.8 4.2 7.8 7.3 6.2 12.4L4.2 15.8" />
          <path d="M15.8 4.2C15.8 8.2 12.7 12.2 7.6 13.8" />
          <path d="M9.8 8.4L12.8 8.4M7.8 11.1L10.9 11.1" />
        </>
      ) : name === "lamp" ? (
        <>
          <path d="M6.2 4.5H13.8L15.6 10.2H4.4L6.2 4.5Z" />
          <path d="M10 10.2V15.8M7.2 15.8H12.8" />
        </>
      ) : name === "flip" ? (
        <>
          <path d="M4 7.5H15.5L12.7 4.8M16 12.5H4.5L7.3 15.2" />
        </>
      ) : name === "stash" ? (
        <>
          <path d="M4 11.8V14.8C4 15.5 4.5 16 5.2 16H14.8C15.5 16 16 15.5 16 14.8V11.8" />
          <path d="M10 4V12.2M6.8 9.2L10 12.4L13.2 9.2" />
        </>
      ) : name === "close" ? (
        <path d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5" />
      ) : name === "flask" ? (
        <>
          <path d="M8 3.8H12M9 3.8V7.6L5.2 14.2C4.7 15.1 5.3 16.2 6.4 16.2H13.6C14.7 16.2 15.3 15.1 14.8 14.2L11 7.6V3.8" />
          <path d="M6.8 12.4H13.2" />
        </>
      ) : name === "plus" ? (
        <path d="M10 4.8V15.2M4.8 10H15.2" />
      ) : name === "check" ? (
        <path d="M4.5 10.4L8.2 14L15.5 6.2" />
      ) : name === "bell" ? (
        <>
          <path d="M6 8.6C6 6.2 7.8 4.4 10 4.4C12.2 4.4 14 6.2 14 8.6V12.2L15.4 13.8H4.6L6 12.2V8.6Z" />
          <path d="M8.6 15.6C9 16.3 9.5 16.6 10 16.6C10.5 16.6 11 16.3 11.4 15.6" />
        </>
      ) : name === "seal" ? (
        <>
          <circle cx="10" cy="10" r="6.4" />
          <circle cx="10" cy="10" r="3.6" strokeDasharray="2 1.6" />
        </>
      ) : name === "sparkle" ? (
        <path d="M10 3.2L11.6 8.4L16.8 10L11.6 11.6L10 16.8L8.4 11.6L3.2 10L8.4 8.4L10 3.2Z" />
      ) : name === "study" ? (
        <>
          <path d="M3.6 9.4L10 4.2L16.4 9.4" />
          <path d="M5.4 8.4V15.6H14.6V8.4" />
        </>
      ) : name === "cafe" ? (
        <>
          <path d="M4.4 7.5H13.4V11.8C13.4 14 11.6 15.6 8.9 15.6C6.2 15.6 4.4 14 4.4 11.8V7.5Z" />
          <path d="M13.4 8.5H15C16 8.5 16.7 9.2 16.7 10.2C16.7 11.2 16 11.9 15 11.9H13.4" />
          <path d="M7.2 4.4V5.6M10.6 4.4V5.6" />
        </>
      ) : name === "rest" ? (
        <path d="M13.8 13.8C10.4 13.8 7.8 11.2 7.8 7.8C7.8 6.4 8.3 5.1 9.1 4.1C6.1 4.6 3.9 7.2 3.9 10.4C3.9 13.9 6.8 16.8 10.3 16.8C13 16.8 15.3 15.1 16.2 12.7C15.5 13.4 14.7 13.8 13.8 13.8Z" />
      ) : name === "chevronLeft" ? (
        <path d="M12.5 5.5L7.5 10L12.5 14.5" />
      ) : name === "sun" ? (
        <>
          <circle cx="10" cy="10" r="3.4" />
          <path d="M10 3.2V4.7M10 15.3V16.8M3.2 10H4.7M15.3 10H16.8M5.2 5.2L6.3 6.3M13.7 13.7L14.8 14.8M14.8 5.2L13.7 6.3M6.3 13.7L5.2 14.8" />
        </>
      ) : name === "moon" ? (
        <path d="M14.8 12.6A5.6 5.6 0 0 1 7.4 5.2a5.8 5.8 0 1 0 7.4 7.4Z" />
      ) : (
        <path d="M7.5 5.5L12.5 10L7.5 14.5" />
      )}
    </svg>
  );
}

/* ============================================================================
   1. ODOMETER NUMBER (ui-moments Odometer Stepper Digit Reels)
   ============================================================================ */
export function OdometerNumber({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const safe = Math.max(0, Math.round(value));
  const chars = String(safe).split("");

  return (
    <span className={`${styles.odoWrap} ${className ?? ""}`} aria-label={String(safe)}>
      {chars.map((ch, idx) => {
        const digit = Number(ch);
        const keyFromRight = chars.length - 1 - idx;
        return (
          <span key={keyFromRight} className={styles.odoReel} aria-hidden="true">
            <span
              className={styles.odoStrip}
              style={{ transform: `translateY(${-digit * 10}%)` }}
            >
              <span>0</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
              <span>5</span>
              <span>6</span>
              <span>7</span>
              <span>8</span>
              <span>9</span>
            </span>
          </span>
        );
      })}
    </span>
  );
}
