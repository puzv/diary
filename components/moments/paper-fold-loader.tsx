import type { CSSProperties } from "react";
import moments from "./paper-fold-loader.module.css";

export function PaperFoldLoader({
  size = 16,
  className,
}: {
  size?: number;
  tone?: "light" | "onDark";
  className?: string;
}) {
  const classes = className ? `${moments.paperFold} ${className}` : moments.paperFold;

  return (
    <span
      className={classes}
      style={{ "--fold-size": `${size}px`, width: size, height: size } as CSSProperties}
      aria-hidden="true"
    >
      <span className={`${moments.paperLeaf} ${moments.paperLeafBack}`} />
      <span className={`${moments.paperLeaf} ${moments.paperLeafMid}`} />
      <span className={`${moments.paperLeaf} ${moments.paperLeafFront}`} />
    </span>
  );
}
