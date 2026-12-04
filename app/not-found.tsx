import type { Metadata } from "next";

import { StatusStage } from "@/components/moments/status-stage";

export const metadata: Metadata = {
  title: "没有找到这一页",
};

export default function NotFound() {
  return (
    <StatusStage
      standalone
      tone="empty"
      badge="未找到书页"
      title="这一页不在册中"
      description="也许它已被收起，或从不属于这个账号。回到日记目录，继续翻阅吧。"
    />
  );
}
