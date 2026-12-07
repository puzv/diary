import type { Mood } from "@/lib/entries";

/**
 * Shape consumed by the existing Chinese UI and client form. PostgreSQL dates
 * are converted to YYYY-MM-DD and timestamps to ISO strings at the server
 * boundary so Server Components can pass them to Client Components.
 */
export type EntryView = {
  id: string;
  entry_date: string;
  title: string | null;
  body: string;
  mood: Mood | null;
  tags: string[];
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
