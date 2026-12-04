"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { AuthForm } from "@/components/auth-form";
import { BrandIcon } from "@/components/brand-icon";
import { EditionPicker, ThemeInkSwitch } from "@/components/edition/edition";
import type { AuthAction, AuthMode } from "@/lib/auth-state";

type EditionAuthProps = {
  initialMode: AuthMode;
  loginAction: AuthAction;
  registerAction: AuthAction;
  next: string | null;
};

type MinimalAuthProps = Omit<EditionAuthProps, "initialMode"> & {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
};

export function EditionAuth({ initialMode, loginAction, registerAction, next }: EditionAuthProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [leavingMode, setLeavingMode] = useState<AuthMode | null>(null);
  const [revision, setRevision] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const activeRef = useRef<HTMLDivElement>(null);
  const leavingRef = useRef<HTMLDivElement>(null);
  const shouldFocusHeading = useRef(false);
  const leavingAnimation = useRef<Animation | null>(null);
  const enteringAnimation = useRef<Animation | null>(null);
  const resizeAnimation = useRef<Animation | null>(null);
  const lastHeight = useRef(0);

  function cancelAnimations() {
    leavingAnimation.current?.cancel();
    leavingAnimation.current = null;
    enteringAnimation.current?.cancel();
    enteringAnimation.current = null;
    resizeAnimation.current?.cancel();
    resizeAnimation.current = null;
  }

  function switchMode() {
    const stage = stageRef.current;
    if (stage) lastHeight.current = stage.getBoundingClientRect().height;
    setLeavingMode(mode);
    setRevision(value => value + 1);
    shouldFocusHeading.current = true;
    setMode(mode === "register" ? "login" : "register");
  }

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const entering = activeRef.current;
    const leaving = leavingRef.current;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!stage || !entering || !leaving || typeof entering.animate !== "function" || reduced) {
      cancelAnimations();
      if (leaving) setLeavingMode(null);
      if (stage) stage.style.height = "";
      return;
    }

    const previousHeight = lastHeight.current || stage.getBoundingClientRect().height;
    const nextHeight = entering.getBoundingClientRect().height;
    cancelAnimations();

    if (previousHeight > 0 && Math.abs(nextHeight - previousHeight) > 0.5) {
      resizeAnimation.current = stage.animate(
        [{ height: `${previousHeight}px` }, { height: `${nextHeight}px` }],
        { duration: 240, easing: "cubic-bezier(.22, .61, .36, 1)" },
      );
      resizeAnimation.current.onfinish = () => { resizeAnimation.current = null; };
    }

    const fromOffset = mode === "register" ? 8 : -8;
    leavingAnimation.current = leaving.animate(
      [{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: `translateY(${-fromOffset}px)` }],
      { duration: 150, easing: "cubic-bezier(.22, .61, .36, 1)", fill: "both" },
    );
    leavingAnimation.current.onfinish = () => {
      leavingAnimation.current = null;
      setLeavingMode(null);
    };

    enteringAnimation.current = entering.animate(
      [{ opacity: 0, transform: `translateY(${fromOffset}px)` }, { opacity: 1, transform: "translateY(0)" }],
      { duration: 220, delay: 40, easing: "cubic-bezier(.22, .61, .36, 1)", fill: "both" },
    );
    enteringAnimation.current.onfinish = () => { enteringAnimation.current = null; };

    return cancelAnimations;
  }, [mode, revision]);

  useEffect(() => {
    if (shouldFocusHeading.current) headingRef.current?.focus({ preventScroll: true });
    shouldFocusHeading.current = false;
  }, [mode]);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const handleMotionChange = () => {
      if (motion.matches) {
        cancelAnimations();
        setLeavingMode(null);
      }
    };
    motion.addEventListener("change", handleMotionChange);
    return () => {
      motion.removeEventListener("change", handleMotionChange);
      cancelAnimations();
    };
  }, []);

  const panels = [{ mode, revision, active: true }];
  if (leavingMode) panels.unshift({ mode: leavingMode, revision: revision - 1, active: false });

  return (
    <div data-auth-edition="minimal" data-route={initialMode}>
      <header data-minimal-auth-picker="">
        <div data-minimal-switch-group="">
          <EditionPicker />
          <ThemeInkSwitch />
        </div>
      </header>
      <main data-minimal-auth-column>
        <div data-minimal-auth-brand>
          <BrandIcon size={38} />
          <p>今日哈基米</p>
          <p>把日子写下来</p>
        </div>
        <div data-minimal-auth-card="" data-lit-card="">
          <section ref={stageRef} data-minimal-auth-stage aria-labelledby={`minimal-auth-title-${mode}`}>
            {panels.map(({ mode: panelMode, revision: key, active }: { mode: AuthMode; revision: number; active: boolean }) => (
              <div
                key={key}
                ref={active ? activeRef : leavingRef}
                data-minimal-auth-leaving={!active || undefined}
                inert={!active}
                aria-hidden={!active || undefined}
              >
                <h1 id={`minimal-auth-title-${panelMode}`} ref={active ? headingRef : undefined} tabIndex={-1}>
                  {panelMode === "register" ? "创建账号" : "登录"}
                </h1>
                <AuthForm
                  mode={panelMode}
                  action={panelMode === "register" ? registerAction : loginAction}
                  next={next}
                  onSwitchMode={switchMode}
                  enhanced
                  minimal
                />
              </div>
            ))}
          </section>
        </div>
      </main>
    </div>
  );
}

export type { MinimalAuthProps };
