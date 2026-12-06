"use client";

import type { ReactNode } from "react";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";

import { MAX_TAGS, normalizeTag } from "@/lib/tags";
import moments from "./tag-composer.module.css";

const RECENT_TAGS_EVENT = "hachimi-recent-tags-change";
const MAX_STORED_TAGS = 12;

function storageKey(ownerId: string) {
  return `hachimi:recent-tags:${ownerId}`;
}

function readStoredTagsRaw(ownerId: string): string {
  try {
    return localStorage.getItem(storageKey(ownerId)) ?? "[]";
  } catch {
    return "[]";
  }
}

function parseStoredTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const next: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const tag = normalizeTag(item);
      if (!tag || seen.has(tag)) continue;
      seen.add(tag);
      next.push(tag);
      if (next.length >= MAX_STORED_TAGS) break;
    }
    return next;
  } catch {
    return [];
  }
}

function writeStoredTags(ownerId: string, additions: readonly string[]) {
  if (!additions.length) return;
  try {
    const existing = parseStoredTags(readStoredTagsRaw(ownerId));
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const raw of [...additions, ...existing]) {
      const tag = normalizeTag(raw);
      if (!tag || seen.has(tag)) continue;
      seen.add(tag);
      merged.push(tag);
      if (merged.length >= MAX_STORED_TAGS) break;
    }
    localStorage.setItem(storageKey(ownerId), JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent(RECENT_TAGS_EVENT, { detail: ownerId }));
  } catch {
    // Ignore storage errors (private mode / quota).
  }
}

function subscribeRecentTags(ownerId: string, listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === storageKey(ownerId)) {
      listener();
    }
  };
  const onCustom = (event: Event) => {
    if (!(event instanceof CustomEvent) || event.detail === ownerId) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(RECENT_TAGS_EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(RECENT_TAGS_EVENT, onCustom);
  };
}

type TagComposerProps = {
  ownerId: string;
  tags: readonly string[];
  suggestedTags?: readonly string[];
  disabled?: boolean;
  maxTags?: number;
  draftValue: string;
  onDraftChange: (next: string) => void;
  onChange: (nextTags: string[]) => void;
  leadingAction?: ReactNode;
};

export function TagComposer({
  ownerId,
  tags,
  suggestedTags = [],
  disabled = false,
  maxTags = MAX_TAGS,
  draftValue,
  onDraftChange,
  onChange,
  leadingAction,
}: TagComposerProps) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const storedRaw = useSyncExternalStore(
    listener => subscribeRecentTags(ownerId, listener),
    () => readStoredTagsRaw(ownerId),
    () => "[]",
  );

  const availableSuggestions = useMemo(() => {
    const activeSet = new Set(tags);
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of [...suggestedTags, ...parseStoredTags(storedRaw)]) {
      const tag = normalizeTag(raw);
      if (!tag || activeSet.has(tag) || seen.has(tag)) continue;
      seen.add(tag);
      list.push(tag);
      if (list.length >= 6) break;
    }
    return list;
  }, [storedRaw, suggestedTags, tags]);

  const atLimit = tags.length >= maxTags;
  const candidateTag = normalizeTag(draftValue);
  const canCommitDraft = Boolean(candidateTag && !tags.includes(candidateTag) && !atLimit);

  function openComposer() {
    if (disabled || atLimit) return;
    setOpen(true);
    queueMicrotask(() => inputRef.current?.focus());
  }

  function closeComposer() {
    setOpen(false);
    onDraftChange("");
  }

  function addTag(raw: string): boolean {
    if (disabled || atLimit) return false;
    const next = normalizeTag(raw);
    if (!next) return false;
    writeStoredTags(ownerId, [next]);
    if (!tags.includes(next)) {
      const updated = [...tags, next];
      onChange(updated);
      if (updated.length >= maxTags) {
        setOpen(false);
      }
    }
    return true;
  }

  function removeTag(target: string) {
    if (disabled) return;
    onChange(tags.filter(item => item !== target));
  }

  function handleCommitDraft(closeAfterIfEmpty = false) {
    const added = addTag(draftValue);
    onDraftChange("");
    if (!added && closeAfterIfEmpty) {
      setOpen(false);
    }
  }

  return (
    <div className={moments.tagComposerBlock} data-minimal-capture="">
      <div className={moments.tagComposerRow}>
        {leadingAction}

        {tags.map(tag => (
          <span key={tag} className={moments.tagPill}>
            <span className={moments.tagPillHash} aria-hidden="true">#</span>
            <span className={moments.tagPillLabel}>{tag}</span>
            <button
              type="button"
              className={moments.tagPillRemove}
              aria-label={`移除标签 ${tag}`}
              disabled={disabled}
              onClick={() => removeTag(tag)}
            >
              ×
            </button>
          </span>
        ))}

        {!atLimit && (
          open ? (
            <div className={moments.tagCapsule}>
              <span className={moments.tagCapsuleHash} aria-hidden="true">#</span>
              <input
                ref={inputRef}
                type="text"
                className={moments.tagCapsuleInput}
                placeholder="输入标签…"
                enterKeyHint="done"
                maxLength={28}
                value={draftValue}
                disabled={disabled}
                aria-label="输入标签"
                onChange={event => onDraftChange(event.target.value)}
                onKeyDown={event => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === "Enter" || event.key === "," || event.key === "，" || event.key === "、") {
                    event.preventDefault();
                    handleCommitDraft(event.key === "Enter");
                    return;
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    closeComposer();
                    return;
                  }
                  if (event.key === "Backspace" && !draftValue && tags.length > 0) {
                    event.preventDefault();
                    removeTag(tags[tags.length - 1]);
                  }
                }}
                onBlur={() => {
                  addTag(draftValue);
                  closeComposer();
                }}
              />
              {canCommitDraft ? (
                <button
                  type="button"
                  data-moment-control=""
                  className={moments.tagConfirmBtn}
                  onPointerDown={event => event.preventDefault()}
                  onClick={() => handleCommitDraft(false)}
                >
                  添加
                </button>
              ) : (
                <button
                  type="button"
                  data-moment-control=""
                  className={moments.tagDismissBtn}
                  aria-label="收起标签输入"
                  onPointerDown={event => event.preventDefault()}
                  onClick={closeComposer}
                >
                  ×
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              data-moment-control=""
              className={moments.tagAddTrigger}
              disabled={disabled}
              onClick={openComposer}
            >
              # 添加标签
            </button>
          )
        )}
      </div>

      {open && !atLimit && availableSuggestions.length > 0 && (
        <div className={moments.tagSuggestions} role="group" aria-label="常用标签">
          <span className={moments.tagSuggestionsLabel}>常用：</span>
          {availableSuggestions.map(tag => (
            <button
              key={tag}
              type="button"
              data-moment-control=""
              className={moments.tagSuggestionChip}
              disabled={disabled}
              onPointerDown={event => event.preventDefault()}
              onClick={() => addTag(tag)}
            >
              + #{tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
