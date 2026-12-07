"use client";

import { ViewTransition, type ReactNode } from "react";

export function NotebookReaderMotion({ children }: { children: ReactNode }) {
  return (
    <ViewTransition name="minimal-reader" update={{ "minimal-read": "auto", default: "none" }} default="none">
      {children}
    </ViewTransition>
  );
}
