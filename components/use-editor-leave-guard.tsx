"use client";

import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { useEffect, useRef, useState } from "react";

import type { EditorDraft } from "./editor-draft";
import { isDesktopWidth } from "./use-desktop-width";

export function useEditorLeaveGuard({
  editor,
  router,
  isDesktop,
}: {
  editor: EditorDraft;
  router: AppRouterInstance;
  isDesktop: boolean;
}) {
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const destination = useRef<{ href: string; path: string } | null>(null);
  const [leavePhase, setLeavePhase] = useState<"ready" | "saving" | "blocked">("ready");

  useEffect(() => {
    if (!isDesktop) {
      destination.current = null;
      leaveDialog.current?.close();
    }
  }, [isDesktop]);

  useEffect(() => {
    const resumeId = editor.attach();
    if (resumeId) {
      router.replace(`/entries/new?draft=${resumeId}`, { scroll: false });
    }
    const flushHidden = () => {
      if (document.visibilityState === "hidden" && editor.canFlush()) void editor.flush();
    };
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (editor.needsUnloadWarning()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const leaveWithDraft = (event: MouseEvent) => {
      if (
        !editor.needsRecovery() ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.origin !== location.origin ||
        link.pathname.startsWith("//") ||
        link.hasAttribute("download")
      ) {
        return;
      }
      const desktop = isDesktopWidth();
      if (desktop) {
        if (
          (link.target && link.target.toLowerCase() !== "_self") ||
          (link.pathname === location.pathname && link.search === location.search)
        ) {
          return;
        }
      } else if (link.target || link.pathname === location.pathname) {
        return;
      }
      const href = link.pathname + link.search + link.hash;
      event.preventDefault();
      event.stopPropagation();
      const dialog = leaveDialog.current;
      if (desktop && dialog) {
        destination.current = { href, path: link.pathname };
        setLeavePhase("ready");
        if (!dialog.open) dialog.showModal();
        return;
      }
      void editor.flush().then((saved) => {
        if (saved) {
          router.push(href, {
            transitionTypes: link.pathname === "/timeline" ? ["return-journal"] : undefined,
          });
        }
      });
    };
    const retryOnline = () => {
      if (editor.canFlush()) void editor.flush();
    };
    let releaseLogout = false;
    let loggingOut = false;
    const flushBeforeLogout = (event: SubmitEvent) => {
      const form = event.target;
      if (
        !(form instanceof HTMLFormElement) ||
        !form.matches(".logout-form") ||
        releaseLogout ||
        !editor.needsRecovery()
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (loggingOut) return;
      loggingOut = true;
      void editor.flush().then((saved) => {
        loggingOut = false;
        if (!form.isConnected) return;
        if (saved || window.confirm("草稿尚未同步。仍要退出并清除此标签页暂存的文字吗？")) {
          releaseLogout = true;
          form.requestSubmit();
          releaseLogout = false;
        }
      });
    };
    const verifyRestoredSession = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };

    window.addEventListener("online", retryOnline);
    window.addEventListener("pageshow", verifyRestoredSession);
    window.addEventListener("beforeunload", warnBeforeUnload);
    document.addEventListener("visibilitychange", flushHidden);
    document.addEventListener("click", leaveWithDraft, true);
    document.addEventListener("submit", flushBeforeLogout, true);
    return () => {
      window.removeEventListener("online", retryOnline);
      window.removeEventListener("pageshow", verifyRestoredSession);
      window.removeEventListener("beforeunload", warnBeforeUnload);
      document.removeEventListener("visibilitychange", flushHidden);
      document.removeEventListener("click", leaveWithDraft, true);
      document.removeEventListener("submit", flushBeforeLogout, true);
      destination.current = null;
      editor.detach();
    };
  }, [editor, router]);

  function closeLeaveDialog() {
    destination.current = null;
    leaveDialog.current?.close();
  }

  async function confirmLeave() {
    const next = destination.current;
    if (!next || leavePhase === "saving") return;
    setLeavePhase("saving");
    const synced = await editor.flush();
    if (destination.current !== next) return;
    if (!synced && !editor.hasTabRecovery()) {
      setLeavePhase("blocked");
      return;
    }
    closeLeaveDialog();
    router.push(next.href, {
      transitionTypes: next.path === "/timeline" ? ["return-journal"] : undefined,
    });
  }

  return {
    leaveDialog,
    leavePhase,
    closeLeaveDialog,
    confirmLeave,
  };
}

export function EditorLeaveDialog({
  dialogRef,
  leavePhase,
  onClose,
  onConfirm,
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  leavePhase: "ready" | "saving" | "blocked";
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <dialog
      ref={dialogRef}
      data-minimal-leave-dialog=""
      aria-labelledby="entry-leave-title"
      aria-describedby="entry-leave-description"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="entry-leave-title">要离开吗？</h2>
      <p id="entry-leave-description">
        未保存的修改会保留为草稿。如果暂时无法同步，可以在此标签页重新打开续写。
      </p>
      <p role="status" aria-live="polite">
        {leavePhase === "saving"
          ? "正在保存草稿…"
          : leavePhase === "blocked"
            ? "草稿还没能保存，且这个标签页没有可用的暂存。请重试或继续写。"
            : ""}
      </p>
      <div>
        <button type="button" className="button-secondary" onClick={onClose}>
          继续写
        </button>
        <button
          type="button"
          className="button-primary"
          aria-disabled={leavePhase === "saving"}
          onClick={onConfirm}
        >
          {leavePhase === "blocked" ? "重试并离开" : "保留草稿并离开"}
        </button>
      </div>
    </dialog>
  );
}
