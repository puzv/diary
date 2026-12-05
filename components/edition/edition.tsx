"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CardLightTracker } from "@/components/moments/card-light-tracker";
import moments from "@/components/moments/moments.module.css";
import { isMotionEnabled } from "@/components/moments/spring";
import { useIntentPrefetch } from "@/lib/client-prefetch";
import {
  editionCookie,
  editionNames,
  themeCookie,
  type Edition,
  type ThemeMode,
} from "@/lib/edition";

type EditionContextValue = {
  edition: Edition;
  setEdition: (next: Edition) => void;
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
};

const EditionContext = createContext<EditionContextValue | null>(null);

function syncThemeMeta(theme: ThemeMode) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = theme === "dark" ? "#111110" : "#faf8f4";
  }
}

export function EditionProvider({
  initialEdition,
  initialTheme = "light",
  children,
}: {
  initialEdition: Edition;
  initialTheme?: ThemeMode;
  children: ReactNode;
}) {
  const [edition, updateEdition] = useState<Edition>(initialEdition);
  const [theme, updateTheme] = useState<ThemeMode>(initialTheme);

  useEffect(() => {
    syncThemeMeta(theme);
  }, [theme]);

  function setEdition(next: Edition) {
    document.documentElement.dataset.mode = next;
    document.cookie =
      `${editionCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax` +
      (location.protocol === "https:" ? "; Secure" : "");
    updateEdition(next);
  }

  function setTheme(next: ThemeMode) {
    syncThemeMeta(next);
    document.cookie =
      `${themeCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax` +
      (location.protocol === "https:" ? "; Secure" : "");
    updateTheme(next);
  }

  function toggleTheme() {
    setTheme(theme === "dark" ? "light" : "dark");
  }

  return (
    <EditionContext.Provider value={{ edition, setEdition, theme, setTheme, toggleTheme }}>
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

export function useThemeMode() {
  const value = useContext(EditionContext);
  if (!value) throw new Error("EditionProvider is required.");
  return { theme: value.theme, setTheme: value.setTheme, toggleTheme: value.toggleTheme };
}

export function EditionPicker({ routeNavigation = false }: { routeNavigation?: boolean } = {}) {
  const { edition, setEdition } = useEdition();
  const pathname = usePathname();
  const { linkPrefetchProps } = useIntentPrefetch();
  const [pressSide, setPressSide] = useState<Edition | null>(null);
  const [trackedPath, setTrackedPath] = useState(pathname);
  const [lastTodayHref, setLastTodayHref] = useState("/timeline");
  const faceRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<Animation | null>(null);

  if (routeNavigation && pathname !== trackedPath) {
    setTrackedPath(pathname);
    if (pathname === "/timeline" || pathname === "/revisit" || pathname === "/account") {
      setLastTodayHref(pathname);
    } else if (pathname && !pathname.startsWith("/hachimi")) {
      setLastTodayHref("/timeline");
    }
  }

  const activeEdition: Edition = routeNavigation
    ? (pathname?.startsWith("/hachimi") ? "hachimi" : "minimal")
    : edition;

  useEffect(() => {
    if (!routeNavigation) return;
    document.documentElement.dataset.mode = pathname?.startsWith("/hachimi") ? "hachimi" : "minimal";
  }, [pathname, routeNavigation]);

  useEffect(() => {
    return () => animRef.current?.cancel();
  }, []);

  function playFlipAnimation(fromEdition: Edition, nextEdition: Edition) {
    const face = faceRef.current;
    if (!face || !isMotionEnabled() || typeof face.animate !== "function") return;
    const fromDeg = fromEdition === "hachimi" ? 13 : -13;
    const toDeg = nextEdition === "hachimi" ? 13 : -13;
    const overshootDeg = nextEdition === "hachimi" ? 16.5 : -16.5;
    animRef.current?.cancel();
    animRef.current = face.animate(
      [
        { transform: `rotateY(${fromDeg}deg)` },
        { transform: `rotateY(${overshootDeg}deg)`, offset: 0.56 },
        { transform: `rotateY(${toDeg}deg)` },
      ],
      { duration: 440, easing: "cubic-bezier(.22, 1.25, .36, 1)" },
    );
  }

  function nudgeRocker(side: Edition) {
    setPressSide(null);
    const face = faceRef.current;
    if (face && isMotionEnabled() && typeof face.animate === "function") {
      const rest = side === "hachimi" ? 13 : -13;
      const nudge = side === "hachimi" ? 16 : -16;
      animRef.current?.cancel();
      animRef.current = face.animate(
        [
          { transform: `rotateY(${rest}deg)` },
          { transform: `rotateY(${nudge}deg)` },
          { transform: `rotateY(${rest}deg)` },
        ],
        { duration: 220, easing: "cubic-bezier(.22, 1.25, .36, 1)" },
      );
    }
  }

  function selectEdition(next: Edition) {
    setPressSide(null);
    if (next === activeEdition) {
      nudgeRocker(activeEdition);
      return;
    }
    const prev = activeEdition;
    setEdition(next);
    playFlipAnimation(prev, next);
  }

  return (
    <div
      className={moments.rockerSwitch}
      data-edition-picker=""
      data-active-mode={activeEdition}
      data-pressing={pressSide ?? undefined}
      role="group"
      aria-label="切换今日或哈基米"
    >
      <div ref={faceRef} className={moments.rockerFace}>
        {(Object.keys(editionNames) as Edition[]).map(id => {
          const isCurrent = activeEdition === id;
          const inner = (
            <span className={moments.rockerText}>
              <span className={moments.rockerDot} aria-hidden="true" />
              <span>{editionNames[id]}</span>
            </span>
          );

          if (routeNavigation && !isCurrent) {
            const href = id === "hachimi" ? "/hachimi" : lastTodayHref;
            return (
              <Link
                key={id}
                href={href}
                {...linkPrefetchProps(href)}
                data-choice={id}
                data-moment-control=""
                className={moments.rockerHalf}
                aria-pressed={false}
                onPointerDown={() => setPressSide(id)}
                onPointerUp={() => setPressSide(null)}
                onPointerLeave={() => setPressSide(null)}
                onPointerCancel={() => setPressSide(null)}
                onClick={() => {
                  setPressSide(null);
                  setEdition(id);
                  playFlipAnimation(activeEdition, id);
                }}
              >
                {inner}
              </Link>
            );
          }

          return (
            <button
              type="button"
              key={id}
              data-choice={id}
              data-moment-control=""
              className={moments.rockerHalf}
              aria-pressed={isCurrent}
              onPointerDown={() => setPressSide(id)}
              onPointerUp={() => setPressSide(null)}
              onPointerLeave={() => setPressSide(null)}
              onPointerCancel={() => setPressSide(null)}
              onClick={() => selectEdition(id)}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ThemeInkSwitch() {
  const { theme, setTheme } = useThemeMode();
  const fillRef = useRef<HTMLSpanElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  const drop0Ref = useRef<HTMLElement>(null);
  const drop1Ref = useRef<HTMLElement>(null);
  const drop2Ref = useRef<HTMLElement>(null);
  const motionsRef = useRef<Animation[]>([]);

  function cancelMotions() {
    for (const anim of motionsRef.current) anim.cancel();
    motionsRef.current = [];
  }

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    media.addEventListener("change", cancelMotions);
    return () => {
      media.removeEventListener("change", cancelMotions);
      cancelMotions();
    };
  }, []);

  function handleToggle() {
    const nextDark = theme !== "dark";
    setTheme(nextDark ? "dark" : "light");
    cancelMotions();

    const fill = fillRef.current;
    const knob = knobRef.current;
    const drops = [drop0Ref.current, drop1Ref.current, drop2Ref.current];
    if (!fill || !knob || !isMotionEnabled() || typeof knob.animate !== "function") return;

    const easing = "cubic-bezier(.2, .75, .25, 1)";
    motionsRef.current.push(
      knob.animate(
        [
          { scale: "1 1" },
          { scale: "1.28 0.84", offset: 0.32 },
          { scale: "0.94 1.06", offset: 0.68 },
          { scale: "1 1" },
        ],
        { duration: 520, easing: "cubic-bezier(.3, .7, .4, 1)" },
      ),
    );

    if (nextDark) {
      motionsRef.current.push(
        fill.animate(
          [
            { clipPath: "circle(0px at 26% 50%)" },
            { clipPath: "circle(11px at 26% 50%)", offset: 0.18 },
            { clipPath: "circle(72px at 26% 50%)" },
          ],
          { duration: 620, easing },
        ),
      );

      drops.forEach((drop, index) => {
        if (!drop) return;
        const angle = ((-55 + index * 55) * Math.PI) / 180;
        const x = Math.cos(angle) * (17 + index * 3.5);
        const y = Math.sin(angle) * 10;
        motionsRef.current.push(
          drop.animate(
            [
              { opacity: 1, transform: "translate(0, 0) scale(1)" },
              { opacity: 1, transform: `translate(${x}px, ${y}px) scale(0.88)`, offset: 0.55 },
              { opacity: 0, transform: `translate(${x * 1.25}px, ${y * 1.25}px) scale(0)` },
            ],
            { duration: 460, delay: 35 + index * 28, easing: "cubic-bezier(.2, .8, .3, 1)" },
          ),
        );
      });
    } else {
      motionsRef.current.push(
        fill.animate(
          [
            { clipPath: "circle(72px at 74% 50%)" },
            { clipPath: "circle(14px at 74% 50%)", offset: 0.7 },
            { clipPath: "circle(0px at 74% 50%)" },
          ],
          { duration: 460, easing: "cubic-bezier(.5, 0, .3, 1)" },
        ),
      );
    }
  }

  const isDark = theme === "dark";
  const label = isDark ? "切换为白天模式" : "切换为黑夜模式";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={label}
      title={label}
      data-theme-switch=""
      data-moment-control=""
      className={moments.themeInk}
      onClick={handleToggle}
    >
      <span ref={fillRef} className={moments.themeInkFill} aria-hidden="true" />
      <span className={moments.themeInkSplash} aria-hidden="true">
        <i ref={drop0Ref} />
        <i ref={drop1Ref} />
        <i ref={drop2Ref} />
      </span>
      <span ref={knobRef} className={moments.themeInkKnob} aria-hidden="true">
        <svg className={moments.themeSunIcon} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="3.4" stroke="currentColor" strokeWidth="1.65" />
          <path
            d="M10 2.5V4.3M10 15.7V17.5M2.5 10H4.3M15.7 10H17.5M4.7 4.7L6 6M14 14L15.3 15.3M15.3 4.7L14 6M6 14L4.7 15.3"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
        </svg>
        <svg className={moments.themeMoonIcon} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M14.9 12.6A5.8 5.8 0 0 1 7.4 5.1a5.8 5.8 0 1 0 7.5 7.5Z"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
}
