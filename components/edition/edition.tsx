"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CardLightTracker } from "@/components/moments/card-light-tracker";
import moments from "@/components/moments/moments.module.css";
import { editionCookie, editionNames, type Edition } from "@/lib/edition";

const EditionContext = createContext<{ edition: Edition; setEdition: (next: Edition) => void } | null>(null);

export function EditionProvider({ initialEdition, children }: { initialEdition: Edition; children: ReactNode }) {
  const [edition, update] = useState(initialEdition);
  function setEdition(next: Edition) {
    document.documentElement.dataset.mode = next;
    document.cookie = editionCookie + "=" + next + "; Path=/; Max-Age=31536000; SameSite=Lax" +
      (location.protocol === "https:" ? "; Secure" : "");
    update(next);
  }
  return (
    <EditionContext.Provider value={{ edition, setEdition }}>
      <CardLightTracker />
      {children}
    </EditionContext.Provider>
  );
}

export function useEdition() {
  const value = useContext(EditionContext);
  if (!value) throw new Error("EditionProvider is required.");
  return value;
}

export function EditionPicker() {
  const { edition, setEdition } = useEdition();
  const [squish, setSquish] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  function selectEdition(next: Edition) {
    if (next === edition) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setSquish(true);
    setEdition(next);
    timerRef.current = window.setTimeout(() => setSquish(false), 160);
  }

  return (
    <div
      className={squish ? `${moments.inkSwitch} ${moments.inkSquish}` : moments.inkSwitch}
      data-edition-picker=""
      data-active-mode={edition}
      role="group"
      aria-label="切换模式"
    >
      <span className={moments.inkThumb} aria-hidden="true" />
      {(Object.keys(editionNames) as Edition[]).map(id => (
        <button
          type="button"
          key={id}
          data-choice={id}
          data-moment-control=""
          className={moments.inkBtn}
          aria-pressed={edition === id}
          onClick={() => selectEdition(id)}
        >
          {id === "hachimi" && <span className={moments.inkDot} aria-hidden="true" />}
          <span>{editionNames[id]}</span>
        </button>
      ))}
    </div>
  );
}
