import type { Metadata } from "next";

import { requireUser } from "@/lib/auth";
import { getRevisitBootstrap } from "@/lib/revisit-data";
import { RevisitBackLink, RevisitDesk } from "./revisit-desk";
import styles from "./revisit.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "搜索与回顾" };

type Props = {
  searchParams: Promise<{ tag?: string | string[] }>;
};

export default async function RevisitPage({ searchParams }: Props) {
  const [{ user }, query] = await Promise.all([requireUser(), searchParams]);
  const initialTag = typeof query.tag === "string" ? query.tag : "";
  const { availableTags, memoryPreview, initialSearch } = await getRevisitBootstrap(user.id, initialTag);

  return (
    <main className={styles.desk} data-revisit-desk="">
      <RevisitBackLink />
      <header className={styles.heading}><h1>搜索与回顾</h1></header>
      <RevisitDesk
        key={`${user.id}:${initialSearch.tag}`}
        owner={user.id}
        availableTags={availableTags}
        memoryPreview={memoryPreview}
        initialSearch={initialSearch}
      />
    </main>
  );
}
