"use client";

import { AutosizeTextarea } from "@/components/ui/autosize-textarea";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";

import styles from "@/app/(app)/entries/new/writing-desk.module.css";
import {
  EditorPhotoAttachmentList,
  EditorPhotoCaptureControl,
  usePhotoAttachmentState,
} from "@/components/entry-media";
import { PaperPlaneSubmitButton } from "@/components/moments/action-feedback";
import { DiaryDatePicker } from "@/components/moments/date-picker";
import { PaperFoldLoader } from "@/components/moments/paper-fold-loader";
import {
  composeBodyWithChecklist,
  splitBodyAndChecklist,
  StrokeChecklist,
} from "@/components/moments/stroke-checklist";
import momentsStyles from "@/components/moments/stroke-checklist.module.css";
import { TagComposer } from "@/components/moments/tag-composer";
import { saveDraftAction } from "@/lib/actions/drafts";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";
import type { EntryAction, EntryState } from "@/lib/entry-state";
import { initialEntryState } from "@/lib/entry-state";
import type { EntryView } from "@/lib/entry-view";
import type { DraftView, PhotoMeta } from "@/lib/notebook-types";
import { currentSolarTerm } from "@/lib/solar-terms";
import { MAX_TAGS, normalizeTag, parseTagsInput, serializeTags } from "@/lib/tags";
import { EditorDraft } from "./editor-draft";
import { MoodPicker } from "./mood-picker";
import { useDesktopWidth } from "./use-desktop-width";
import { EditorLeaveDialog, useEditorLeaveGuard } from "./use-editor-leave-guard";

const draftLabels: Partial<Record<ReturnType<EditorDraft["snapshot"]>["status"], string>> = {
  loading: "正在打开草稿…",
  pending: "未保存的修改",
  saving: "正在保存草稿…",
  saved: "草稿已自动保存",
};

function DraftSavedTime({ savedAt }: { savedAt: number }) {
  const [recent, setRecent] = useState(true);
  useEffect(() => {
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
  suggestedTags?: readonly string[];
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
    const samePaper = routeId !== null && slot.editor.snapshot().id === routeId;
    setSlot(samePaper
      ? { ...slot, routeId }
      : { routeId, editor: openEditor(props), key: slot.key + 1 });
  }
  return <PaperEditor key={slot.key} {...props} editor={slot.editor} />;
}

function PaperEditor({ mode, action, entry, ownerId, initialPhotos = [], suggestedTags = [], editor }: EntryFormProps & { editor: EditorDraft }) {
  const router = useRouter();
  const isDesktop = useDesktopWidth();
  const isEdit = mode === "edit";
  const current = useSyncExternalStore(editor.subscribe, editor.snapshot, editor.snapshot);
  const { date, body, title, mood, tags } = current.fields;
  const { prose, items: checklistItems } = splitBodyAndChecklist(body);
  const [checklistDrawerOpen, setChecklistDrawerOpen] = useState(() => splitBodyAndChecklist(body).items.length > 0);
  const showChecklist = checklistDrawerOpen || checklistItems.length > 0;
  const parsedTags = parseTagsInput(tags);
  const season = !isEdit ? currentSolarTerm(date) : null;
  const seasonPrompt = season && season.date === date ? season.prompt : undefined;
  const seasonNote = season && season.date !== date
    ? `时令 · ${season.name}后第 ${(Date.parse(date) - Date.parse(season.date)) / 86_400_000} 天`
    : null;
  const [tagDraft, setTagDraft] = useState("");
  const tagDraftRef = useRef("");
  const { photos, setPhotos, uploading, error: photoError, uploadFiles } = usePhotoAttachmentState(initialPhotos);
  const submitting = useRef(false);
  const { leaveDialog, leavePhase, closeLeaveDialog, confirmLeave } = useEditorLeaveGuard({
    editor,
    router,
    isDesktop,
  });

  const [state, formAction, pending] = useActionState<EntryState, FormData>(
    async (previous, data) => {
      try {
        const pendingTag = normalizeTag(tagDraftRef.current);
        if (pendingTag) {
          const currentTags = parseTagsInput(editor.snapshot().fields.tags);
          if (!currentTags.includes(pendingTag) && currentTags.length < MAX_TAGS) {
            editor.change("tags", serializeTags([...currentTags, pendingTag]));
          }
          tagDraftRef.current = "";
          setTagDraft("");
        }
        if (!await editor.flush()) {
          return { status: "error", message: editor.snapshot().message };
        }
        const { id, revision, baseVersion, fields } = editor.snapshot();
        data.set("editor_owner_id", ownerId);
        data.set("date", fields.date);
        data.set("title", fields.title);
        data.set("body", fields.body);
        data.set("mood", fields.mood);
        data.set("tags", fields.tags);
        if (id) {
          data.set("draft_id", id);
          data.set("draft_revision", String(revision));
        }
        if (baseVersion !== null) data.set("version", String(baseVersion));
        data.set("photos_json", JSON.stringify(photos.map(photo => ({ id: photo.id, caption: photo.caption }))));
        clearClientPrefetchCache();
        return await action(previous, data);
      } finally {
        submitting.current = false;
      }
    }, initialEntryState,
  );

  const unavailable = current.status === "loading" || current.status === "missing";
  const disabled = pending || unavailable;
  const readOnly = isDesktop && pending;
  const textDisabled = unavailable || (pending && !readOnly);
  const fieldErrors = state.fieldErrors ?? {};
  const dateHintId = fieldErrors.date ? "entry-date-error" : "entry-date-hint";
  const draftStatus = draftLabels[current.status] ?? current.message;
  const submitLabel = pending
    ? "正在保存…"
    : isEdit
      ? "保存修改"
      : "保存";
  const cancelHref = isEdit && entry ? `/entries/${entry.id}` : "/timeline";
  const characterCount = (
    <span className="character-count" aria-hidden="true">
      {body.length} / 50000
    </span>
  );
  const savedTime = current.status === "saved" && current.savedAt !== null && (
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
          <label className="sr-only" htmlFor="entry-date">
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
            <p className="sr-only" id="entry-date-hint">
              默认是此刻北京时间的今天。
            </p>
          )}
        </div>
        {seasonNote && <p data-minimal-season id="entry-season-hint">{seasonNote}</p>}

        <MoodPicker value={mood} disabled={disabled} error={fieldErrors.mood}
          onChange={value => editor.change("mood", value)} />
      </div>

      <TagComposer
        ownerId={ownerId}
        tags={parsedTags}
        suggestedTags={suggestedTags}
        disabled={disabled}
        maxTags={MAX_TAGS}
        draftValue={tagDraft}
        onDraftChange={next => {
          tagDraftRef.current = next;
          setTagDraft(next);
        }}
        onChange={nextTags => editor.change("tags", serializeTags(nextTags))}
        leadingAction={
          <>
            <EditorPhotoCaptureControl
              disabled={disabled}
              uploading={uploading}
              photoCount={photos.length}
              onFilesSelected={(files) => {
                void uploadFiles(files, () => editor.ensureId());
              }}
            />
            <button
              type="button"
              data-moment-control=""
              className={momentsStyles.checklistTrigger}
              aria-expanded={showChecklist}
              disabled={disabled}
              onClick={() => setChecklistDrawerOpen(open => !open)}
            >
              ✓ 今日清单
            </button>
          </>
        }
      />

      {showChecklist && (
        <StrokeChecklist
          items={checklistItems}
          disabled={textDisabled}
          onChange={nextItems =>
            editor.change("body", composeBodyWithChecklist(prose, nextItems))
          }
        />
      )}

      <EditorPhotoAttachmentList
        photos={photos}
        error={photoError}
        disabled={disabled}
        setPhotos={setPhotos}
      />

      <div className="field">
        <label className="sr-only" htmlFor="entry-title">
          标题 <span aria-hidden="true">（可选）</span>
        </label>
        <Input
          id="entry-title"
          name="title"
          type="text"
          placeholder="无题"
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
          <p className="sr-only" id="entry-title-hint">
            标题留空时，以正文第一行为题。
          </p>
        )}
      </div>

      <div className="field">
        <label className="sr-only" htmlFor="entry-body">正文</label>
        <AutosizeTextarea
          minRows={8}
          maxRows={isDesktop ? undefined : 24}
          id="entry-body"
          name="body"
          value={prose}
          disabled={textDisabled}
          readOnly={readOnly}
          onChange={(event) =>
            editor.change(
              "body",
              composeBodyWithChecklist(event.target.value, checklistItems),
            )
          }
          maxLength={50_000}
          placeholder={seasonPrompt ?? "今天发生了什么？哪怕只写一句。"}
          className="field-control"
          aria-invalid={Boolean(fieldErrors.body)}
          aria-describedby={fieldErrors.body ? "entry-body-error" : undefined}
          required={checklistItems.length === 0}
        />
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

      <div className={styles.saveBar} data-minimal-save-bar="">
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
        <div className="form-actions">
          <Link
            href={cancelHref}
            prefetch={true}
            transitionTypes={cancelHref === "/timeline" ? ["return-journal"] : undefined}
            className="text-link entry-cancel-link"
          >
            取消
          </Link>
          <PaperPlaneSubmitButton
            pending={pending}
            disabled={disabled}
            label={submitLabel}
          />
        </div>
      </div>

      <EditorLeaveDialog
        dialogRef={leaveDialog}
        leavePhase={leavePhase}
        onClose={closeLeaveDialog}
        onConfirm={() => {
          void confirmLeave();
        }}
      />
    </form>
  );
}
