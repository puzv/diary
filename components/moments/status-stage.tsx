"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { BrandIcon } from "@/components/brand-icon";
import { EditionPicker, ThemeInkSwitch } from "@/components/edition/edition";
import { PaperFoldLoader } from "@/components/moments/paper-fold-loader";
import moments from "./status-stage.module.css";

type StatusStageProps = {
  standalone?: boolean;
  tone?: "error" | "empty";
  badge: string;
  title: string;
  description: string;
  digest?: string;
  onRetry?: () => void;
  retryHref?: string;
  retryLabel?: string;
  homeHref?: string;
  homeLabel?: string;
};

export function StatusStage({
  standalone = false,
  tone = "error",
  badge,
  title,
  description,
  digest,
  onRetry,
  retryHref,
  retryLabel = "再试一次",
  homeHref = "/timeline",
  homeLabel = "回到日记",
}: StatusStageProps) {
  const router = useRouter();
  const [retrying, startRetry] = useTransition();

  function handleRetry() {
    if (!onRetry || retrying) return;
    startRetry(() => {
      router.refresh();
      onRetry();
    });
  }

  const card = (
    <section
      className={moments.statusCard}
      data-lit-card=""
      data-tone={tone}
      role={tone === "error" ? "alert" : undefined}
    >
      <div className={moments.statusEmblem} aria-hidden="true">
        {retrying ? (
          <PaperFoldLoader size={24} />
        ) : (
          <div className={moments.statusSheetStack}>
            <span className={moments.statusSheetBack} />
            <span className={moments.statusSheetFront}>
              <span className={moments.statusRibbon} />
              <span className={moments.statusLineShort} />
              <span className={moments.statusLineLong} />
            </span>
          </div>
        )}
      </div>

      <span className={moments.statusBadge} data-tone={tone}>
        <i aria-hidden="true" />
        <span>{badge}</span>
      </span>

      <h1 className={moments.statusTitle}>{title}</h1>
      <p className={moments.statusDesc}>{description}</p>

      {digest && (
        <p className={moments.statusDigest}>
          参考标识 · <code>{digest}</code>
        </p>
      )}

      <div className={moments.statusActions}>
        {onRetry ? (
          <button
            type="button"
            data-moment-control=""
            className={moments.statusPrimaryBtn}
            disabled={retrying}
            onClick={handleRetry}
          >
            {retrying ? (
              <>
                <PaperFoldLoader size={13} tone="onDark" />
                <span>正在重试…</span>
              </>
            ) : (
              retryLabel
            )}
          </button>
        ) : retryHref ? (
          <Link
            href={retryHref}
            data-moment-control=""
            className={moments.statusPrimaryBtn}
          >
            {retryLabel}
          </Link>
        ) : null}

        {homeHref !== retryHref && (
          <Link
            href={homeHref}
            data-moment-control=""
            className={
              onRetry || retryHref
                ? moments.statusSecondaryBtn
                : moments.statusPrimaryBtn
            }
          >
            {homeLabel}
          </Link>
        )}
      </div>
    </section>
  );

  if (!standalone) {
    return <main className={moments.statusInline}>{card}</main>;
  }

  return (
    <div className={moments.statusStandalone}>
      <header className={moments.statusHeader}>
        <div className={moments.statusHeaderInner}>
          <Link href="/timeline" className={moments.statusBrand} aria-label="今日哈基米">
            <BrandIcon size={24} />
            <span className={moments.statusBrandLabel}>今日哈基米</span>
          </Link>
          <div className={moments.statusControls}>
            <EditionPicker />
            <ThemeInkSwitch />
          </div>
        </div>
      </header>
      <main className={moments.statusMain}>{card}</main>
    </div>
  );
}
