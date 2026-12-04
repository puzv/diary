"use client";

import { useEffect } from "react";

import { StatusStage } from "@/components/moments/status-stage";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusStage
      standalone
      tone="error"
      badge="暂时中断"
      title="这一页暂时停住了"
      description="可能是网络波动或远端连接稍慢。你的日记与草稿仍然安全，可以再试一次，或先回到目录。"
      digest={error.digest}
      onRetry={reset}
    />
  );
}
