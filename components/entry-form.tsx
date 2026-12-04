"use client";

import { HeadlessMantineProvider, Textarea } from "@mantine/core";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";

import styles from "@/app/(app)/entries/new/writing-desk.module.css";
import mediaStyles from "@/components/entry-media.module.css";
import { compressImageFile, usePhotoAttachmentState } from "@/components/entry-media";
import { DiaryDatePicker } from "@/components/moments/date-picker";
import { PaperFoldLoader } from "@/components/moments/paper-fold-loader";
import type { EntryAction, EntryState } from "@/lib/entry-state";
import { initialEntryState } from "@/lib/entry-state";
import type { EntryView } from "@/lib/entry-view";

import type { DraftView, PhotoMeta } from "@/lib/notebook-types";
import { saveDraftAction } from "@/lib/actions/drafts";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";
import { currentSolarTerm } from "@/lib/solar-terms";
import { MAX_TAGS, normalizeTag, parseTagsInput, serializeTags } from "@/lib/tags";
import { EditorDraft } from "./editor-draft";
import { MoodPicker } from "./mood-picker";
import { isDesktopWidth, useDesktopWidth } from "./use-desktop-width";

const draftLabels: Partial<Record<ReturnType<EditorDraft["snapshot"]>["status"], string>> = {
  loading: "正在打开草稿…",
  pending: "未保存的修改",
  saving: "正在保存草稿…",
  saved: "草稿已自动保存",
};

function DraftSavedTime({ savedAt }: { savedAt: number }) {
  const [recent, setRecent] = useState(true);
  useEffect(() => {
    // After the first minute use the actual clock time; no polling or live announcement.
    const timer = setTimeout(() => setRecent(false), Math.max(0, savedAt + 60_000 - Date.now()));
    return () => clearTimeout(timer);
  }, [savedAt]);
  const time = new Date(savedAt);
  const label = time.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  return <>{" · "}<time dateTime={time.toISOString()} title={label}>{recent ? "刚刚" : label}</time></>;
}

type EntryFormProps = {
  ownerId: string;
  scope: string;
  requestedId?: string | null;
  draft: DraftView | null;
  initialPhotos?: PhotoMeta[];
  mode: "create" | "edit";
  action: EntryAction;
  entry?: EntryView;
};

function openEditor({ entry, ownerId, scope, requestedId = null, draft }: EntryFormProps) {
  return new EditorDraft({
    ownerId, scope, requestedId, draft,
    entryId: entry?.id ?? null,
    baseVersion: entry?.version ?? null,
    initial: {
      date: entry?.entry_date ?? "",
      body: entry?.body ?? "",
      title: entry?.title ?? "",
      mood: String(entry?.mood ?? ""),
      tags: serializeTags(entry?.tags ?? []),
    },
  }, async input => {
    const result = await saveDraftAction(input);
    if (result.ok) clearClientPrefetchCache();
    return result;
  });
}

export function EntryForm(props: EntryFormProps) {
  const routeId = props.requestedId ?? props.entry?.id ?? null;
  const [slot, setSlot] = useState(() => ({ routeId, editor: openEditor(props), key: 0 }));
  if (routeId !== slot.routeId) {
    // The first autosave reserves our own URL. A server refresh of that URL
    // must retain the active form, its caret, pending publish and write queue.
    const samePaper = routeId !== null && slot.editor.snapshot().id === routeId;
    setSlot(samePaper
      ? { ...slot, routeId }
      : { routeId, editor: openEditor(props), key: slot.key + 1 });
  }
  return <PaperEditor key={slot.key} {...props} editor={slot.editor} />;
}

function PaperEditor({ mode, action, entry, ownerId, initialPhotos = [], editor }: EntryFormProps & { editor: EditorDraft }) {
  const router = useRouter();
  const desktopWidth = useDesktopWidth();
  const minimal = true;
  const shanjianDesktop = false;
  const isDesktop = desktopWidth;
  const isEdit = mode === "edit";
  const current = useSyncExternalStore(editor.subscribe, editor.snapshot, editor.snapshot);
  const { date, body, title, mood, tags } = current.fields;
  const parsedTags = parseTagsInput(tags);
  const season = (isDesktop || minimal) && !isEdit ? currentSolarTerm(date) : null;
  const seasonPrompt = season && season.date === date ? season.prompt : undefined;
  // Compare calendar dates at UTC midnight, not local instants that can straddle DST.
  const seasonNote = season && season.date !== date
    ? `${shanjianDesktop ? "· " : "时令 · "}${season.name}后第 ${(Date.parse(date) - Date.parse(season.date)) / 86_400_000} 天`
    : null;
  const photoInput = useRef<HTMLInputElement>(null);
  const tagInput = useRef<HTMLInputElement>(null);
  const [tagDraft, setTagDraft] = useState("");
  const [tagInputOpen, setTagInputOpen] = useState(false);
  const { photos, setPhotos, uploading, setUploading, error: photoError, setError: setPhotoError } = usePhotoAttachmentState(initialPhotos);
  const submitting = useRef(false);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const destination = useRef<{ href: string; path: string } | null>(null);
  const [leavePhase, setLeavePhase] = useState<"ready" | "saving" | "blocked">("ready");
  const [state, formAction, pending] = useActionState<EntryState, FormData>(
    async (previous, data) => {
      try {
        if (!await editor.flush()) {
          return { status: "error", message: editor.snapshot().message };
        }
        const { id, revision, baseVersion } = editor.snapshot();
        data.set("editor_owner_id", ownerId);
        if (id) {
          data.set("draft_id", id);
          data.set("draft_revision", String(revision));
        }
        if (baseVersion !== null) data.set("version", String(baseVersion));
        data.set("tags", tags);
        data.set("photos_json", JSON.stringify(photos.map(photo => ({ id: photo.id, caption: photo.caption }))));
        clearClientPrefetchCache();
        return await action(previous, data);
      } finally {
        submitting.current = false;
      }
    }, initialEntryState,
  );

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
    // The cover, header and footer all leave this same paper editor.
    const leaveWithDraft = (event: MouseEvent) => {
      if (!editor.needsRecovery() || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin ||
        link.pathname.startsWith("//") || link.hasAttribute("download")) return;
      const activeEdition = document.documentElement.dataset.edition;
      const desktop = isDesktopWidth() && (activeEdition === "shanjian" || activeEdition === "minimal");
      if (desktop) {
        if ((link.target && link.target.toLowerCase() !== "_self") ||
          (link.pathname === location.pathname && link.search === location.search)) return;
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
      void editor.flush().then(saved => {
        if (saved) router.push(href, {
          transitionTypes: link.pathname === "/timeline" ? ["return-journal"] : undefined,
        });
      });
    };
    const retryOnline = () => { if (editor.canFlush()) void editor.flush(); };
    let releaseLogout = false;
    let loggingOut = false;
    const flushBeforeLogout = (event: SubmitEvent) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.matches(".logout-form") ||
        releaseLogout || !editor.needsRecovery()) return;
      event.preventDefault();
      event.stopPropagation();
      if (loggingOut) return;
      loggingOut = true;
      void editor.flush().then(saved => {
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
    // Escape, "继续写" or a theme/viewport change can cancel while syncing.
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

  const unavailable = current.status === "loading" || current.status === "missing";
  const disabled = pending || unavailable;
  const readOnly = isDesktop && pending;
  const textDisabled = unavailable || (pending && !readOnly);
  const fieldErrors = state.fieldErrors ?? {};
  const dateHintId = fieldErrors.date ? "entry-date-error" : "entry-date-hint";
  const cleanIdleStatus = shanjianDesktop && current.status === "saved" && current.savedAt === null
    ? (isEdit && entry ? `第 ${entry.version} 版` : "")
    : undefined;
  const draftStatus = cleanIdleStatus ?? (isDesktop || minimal ? draftLabels[current.status] : undefined) ?? current.message;
  const submitLabel = pending
    ? "正在保存…"
    : isEdit
      ? "保存修改"
      : minimal ? "保存" : "保存这篇";
  const cancelHref = (minimal || shanjianDesktop) && isEdit && entry ? `/entries/${entry.id}` : "/timeline";
  const characterCount = (
    <span className="character-count" aria-hidden="true">
      {body.length} / 50000
    </span>
  );
  const savedTime = (isDesktop || minimal) && current.status === "saved" && current.savedAt !== null && (
    <DraftSavedTime key={current.savedAt} savedAt={current.savedAt} />
  );
  const draftActions = (
    <>
      {current.status === "error" && (
        <>　<button type="button" className="text-link" onClick={() => { void editor.flush(); }}>重试</button></>
      )}
      {current.status === "conflict" && (
        <>　<button type="button" className="text-link" onClick={() => {
          const id = editor.saveAsNew();
          if (id) router.push(`/entries/new?draft=${id}`);
        }}>另存为新草稿</button></>
      )}
      {current.status === "missing" && <>　<Link href="/entries/new" className="text-link">另写一篇</Link></>}
    </>
  );

  return (
    <form action={formAction} className="entry-form"
      onSubmit={event => {
        if (!isDesktop) return;
        if (disabled || submitting.current) {
          event.preventDefault();
        } else {
          submitting.current = true;
        }
      }}>
      {isEdit && entry ? (
        <>
          <input type="hidden" name="entry_id" value={entry.id} />
          <input type="hidden" name="version" value={current.baseVersion ?? entry.version} />
        </>
      ) : null}

      <input type="hidden" name="editor_owner_id" value={ownerId} />
      {current.id && (
        <>
          <input type="hidden" name="draft_id" value={current.id} />
          <input type="hidden" name="draft_revision" value={current.revision} />
        </>
      )}
      <input type="hidden" name="tags" value={tags} />
      <input type="hidden" name="photos_json" value={JSON.stringify(photos.map(photo => ({ id: photo.id, caption: photo.caption })))} />

      <div className="form-row">
        <div className="field">
          <label className={minimal ? "sr-only" : "field-label"} htmlFor="entry-date">
            日期
          </label>
          <DiaryDatePicker
            id="entry-date"
            name="date"
            value={date}
            disabled={disabled}
            onChange={next => editor.change("date", next)}
            ariaInvalid={Boolean(fieldErrors.date)}
            ariaDescribedBy={seasonNote ? `${dateHintId} entry-season-hint` : dateHintId}
          />
          {fieldErrors.date ? (
            <p className="field-error" id="entry-date-error">
              {fieldErrors.date}
            </p>
          ) : (
            <p className={minimal ? "sr-only" : "field-hint"} id="entry-date-hint">
              默认是此刻设备上的今天。
            </p>
          )}
          {!minimal && seasonNote && <p className={styles.seasonHint} id="entry-season-hint">{seasonNote}</p>}
        </div>
        {minimal && seasonNote && <p data-minimal-season id="entry-season-hint">{seasonNote}</p>}

        <MoodPicker value={mood} disabled={disabled} error={fieldErrors.mood}
          onChange={value => editor.change("mood", value)} />
      </div>

      <div className={mediaStyles.captureStrip} data-minimal-capture="">
        <input
          ref={photoInput}
          type="file"
          hidden
          multiple
          accept="image/*"
          onChange={async event => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (!files.length) return;
            setPhotoError("");
            setUploading(true);
            try {
              const itemId = editor.ensureId();
              let nextList = photos;
              for (const file of files) {
                if (nextList.length >= 3) break;
                const compressed = await compressImageFile(file);
                const payload = new FormData();
                payload.set("itemId", itemId);
                payload.set("file", compressed.blob, compressed.mimeType === "image/jpeg" ? "photo.jpg" : "photo.webp");
                payload.set("width", String(compressed.width));
                payload.set("height", String(compressed.height));
                const response = await fetch("/api/photos", { method: "POST", body: payload });
                const result = await response.json().catch(() => ({ ok: false, message: "附图上传失败。" }));
                if (!response.ok || !result.ok || !result.photo) {
                  throw new Error(result.message || "附图上传失败。");
                }
                nextList = [...nextList, result.photo];
              }
              setPhotos(nextList);
            } catch (uploadError) {
              setPhotoError(uploadError instanceof Error ? uploadError.message : "附图上传失败，请稍后重试。");
            } finally {
              setUploading(false);
            }
          }}
        />
        <button
          type="button"
          data-moment-control=""
          className={mediaStyles.captureButton}
          disabled={disabled || uploading || photos.length >= 3}
          onClick={() => photoInput.current?.click()}
        >
          {uploading ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <PaperFoldLoader size={12} />
              <span>上传中…</span>
            </span>
          ) : photos.length >= 3 ? "附图已达上限 (3/3)" : "+ 附图"}
        </button>
        <button
          type="button"
          data-moment-control=""
          className={mediaStyles.captureButton}
          disabled={disabled || parsedTags.length >= MAX_TAGS}
          onClick={() => {
            setTagInputOpen(true);
            queueMicrotask(() => tagInput.current?.focus());
          }}
        >
          # 添加标签
        </button>
      </div>

      {(parsedTags.length > 0 || tagInputOpen) && (
        <div className={mediaStyles.tagEditor} data-minimal-tag-editor="">
          {parsedTags.map(tag => (
            <span key={tag} className={mediaStyles.editableTag}>
              #{tag}
              <button
                type="button"
                aria-label={`移除标签 ${tag}`}
                disabled={disabled}
                onClick={() => editor.change("tags", serializeTags(parsedTags.filter(item => item !== tag)))}
              >
                ×
              </button>
            </span>
          ))}
          {tagInputOpen && parsedTags.length < MAX_TAGS && (
            <span className={mediaStyles.tagInputForm}>
              <input
                ref={tagInput}
                type="text"
                className={mediaStyles.tagInput}
                placeholder="输入标签后回车"
                maxLength={28}
                value={tagDraft}
                disabled={disabled}
                onChange={event => setTagDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key !== "Enter" && event.key !== "," && event.key !== "，") return;
                  if (event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  const nextTag = normalizeTag(tagDraft);
                  if (nextTag && !parsedTags.includes(nextTag)) {
                    editor.change("tags", serializeTags([...parsedTags, nextTag]));
                  }
                  setTagDraft("");
                }}
                onBlur={() => {
                  const nextTag = normalizeTag(tagDraft);
                  if (nextTag && !parsedTags.includes(nextTag)) {
                    editor.change("tags", serializeTags([...parsedTags, nextTag]));
                  }
                  setTagDraft("");
                  setTagInputOpen(false);
                }}
              />
            </span>
          )}
        </div>
      )}

      {photoError && <p className={mediaStyles.captureStatus} role="alert">{photoError}</p>}

      {photos.length > 0 && (
        <div className={mediaStyles.photoList} data-minimal-photo-editor="">
          {photos.map(photo => (
            <div key={photo.id} className={mediaStyles.photoEditorCard}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/photos/${photo.id}`} alt={photo.caption || "附图预览"} width={photo.width} height={photo.height}
                className={mediaStyles.photoThumb} />
              <input
                type="text"
                className={mediaStyles.captionInput}
                maxLength={200}
                value={photo.caption}
                placeholder="添加图注（如：窗外初晴 · 16:20）"
                disabled={disabled}
                onChange={event => {
                  const value = event.target.value;
                  setPhotos(prev => prev.map(item => item.id === photo.id ? { ...item, caption: value } : item));
                }}
              />
              <button
                type="button"
                className={mediaStyles.removePhotoButton}
                disabled={disabled}
                onClick={() => setPhotos(prev => prev.filter(item => item.id !== photo.id))}
              >
                移除
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="field">
        <label className={minimal ? "sr-only" : "field-label"} htmlFor="entry-title">
          标题 <span aria-hidden="true">（可选）</span>
        </label>
        <Input
          id="entry-title"
          name="title"
          type="text"
          placeholder={minimal ? "无题" : isEdit ? undefined : "为今天题名"}
          maxLength={200}
          value={title}
          disabled={textDisabled}
          readOnly={readOnly}
          onChange={(event) => editor.change("title", event.target.value)}
          aria-invalid={Boolean(fieldErrors.title)}
          aria-describedby={
            fieldErrors.title ? "entry-title-error" : "entry-title-hint"
          }
        />
        {fieldErrors.title ? (
          <p className="field-error" id="entry-title-error">
            {fieldErrors.title}
          </p>
        ) : (
          <p className={minimal ? "sr-only" : "field-hint"} id="entry-title-hint">
            标题留空时，以正文第一行为题。
          </p>
        )}
      </div>

      <div className="field">
        {minimal || (shanjianDesktop && body.length < 45_000) ? (
          <label className="sr-only" htmlFor="entry-body">正文</label>
        ) : (
          <div className="field-meta">
            <label className={shanjianDesktop ? "sr-only" : "field-label"} htmlFor="entry-body">
              正文
            </label>
            {characterCount}
          </div>
        )}
        <HeadlessMantineProvider>
          <Textarea
            autosize
            minRows={8}
            maxRows={isDesktop ? undefined : 24}
            id="entry-body"
            name="body"
            value={body}
            disabled={textDisabled}
            readOnly={readOnly}
            onChange={(event) => editor.change("body", event.target.value)}
            maxLength={50_000}
            placeholder={seasonPrompt ?? "今天发生了什么？哪怕只写一句。"}
            classNames={{ input: "field-control" }}
            aria-invalid={Boolean(fieldErrors.body)}
            aria-describedby={fieldErrors.body ? "entry-body-error" : undefined}
            required
          />
        </HeadlessMantineProvider>
        {fieldErrors.body ? (
          <p className="field-error" id="entry-body-error">
            {fieldErrors.body}
          </p>
        ) : null}
      </div>

      {state.status === "error" && state.message ? (
        <p className="form-alert" role="alert">
          {state.message}
        </p>
      ) : null}

      <div className={styles.saveBar} data-minimal-save-bar={minimal ? "" : undefined}>
        {minimal && (
          <div data-minimal-save-meta>
            <div data-minimal-draft-slip>
              <span role="status" aria-live="polite" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {(current.status === "saving" || current.status === "loading" || uploading) && <PaperFoldLoader size={12} />}
                <span key={draftStatus} data-minimal-draft-label>{draftStatus}{savedTime}</span>
              </span>
              {draftActions}
            </div>
            {characterCount}
          </div>
        )}
        <div className="form-actions">
          {minimal ? (
            <>
              <Link
                href={cancelHref}
                prefetch={true}
                transitionTypes={cancelHref === "/timeline" ? ["return-journal"] : undefined}
                className="text-link entry-cancel-link"
              >
                取消
              </Link>
              <button type="submit" className="button-primary" disabled={disabled}>
                {pending ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <PaperFoldLoader size={13} tone="onDark" />
                    <span>{submitLabel}</span>
                  </span>
                ) : submitLabel}
              </button>
            </>
          ) : (
            <>
              <button type="submit" className="button-primary" disabled={disabled}>
                {pending ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <PaperFoldLoader size={13} tone="onDark" />
                    <span>{submitLabel}</span>
                  </span>
                ) : submitLabel}
              </button>
              <Link
                href={cancelHref}
                prefetch={true}
                transitionTypes={cancelHref === "/timeline" ? ["return-journal"] : undefined}
                className="text-link entry-cancel-link"
              >
                {shanjianDesktop && isEdit ? "取消" : "返回目录"}
              </Link>
            </>
          )}
        </div>

        {!minimal && (
          <>
            <div className={`field-hint ${styles.draftSlip}`}
              role={isDesktop ? undefined : "status"} aria-live={isDesktop ? undefined : "polite"}>
              {isDesktop ? <span role="status" aria-live="polite">{draftStatus}</span> : draftStatus}
              {savedTime}
              {draftActions}
            </div>
            <p className="form-footnote">
              手动保存后，这些文字会收进日记。
              {isEdit && entry ? ` 当前为第 ${entry.version} 版。` : ""}
            </p>
          </>
        )}
      </div>

      <dialog ref={leaveDialog} className={styles.leaveDialog} data-minimal-leave-dialog={minimal ? "" : undefined}
        aria-labelledby="entry-leave-title" aria-describedby="entry-leave-description"
        onCancel={event => { event.preventDefault(); closeLeaveDialog(); }}>
        <h2 id="entry-leave-title">要离开吗？</h2>
        <p id="entry-leave-description">未保存的修改会保留为草稿。如果暂时无法同步，可以在此标签页重新打开续写。</p>
        <p className={styles.leaveFeedback} role="status" aria-live="polite">
          {leavePhase === "saving" ? "正在保存草稿…" : leavePhase === "blocked"
            ? "草稿还没能保存，且这个标签页没有可用的暂存。请重试或继续写。" : ""}
        </p>
        <div className={styles.leaveActions}>
          <button type="button" className="button-secondary" onClick={closeLeaveDialog}>继续写</button>
          <button type="button" className="button-primary" aria-disabled={leavePhase === "saving"}
            onClick={() => { void confirmLeave(); }}>
            {leavePhase === "blocked" ? "重试并离开" : "保留草稿并离开"}
          </button>
        </div>
      </dialog>
    </form>
  );
}
