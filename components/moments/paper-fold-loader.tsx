import moments from "./moments.module.css";

export function PaperFoldLoader({
  size = 15,
  tone = "light",
  className,
}: {
  size?: number;
  tone?: "light" | "onDark";
  className?: string;
}) {
  const classes = [
    moments.paperFold,
    tone === "onDark" ? moments.paperFoldOnDark : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} style={{ width: size, height: size }} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}
