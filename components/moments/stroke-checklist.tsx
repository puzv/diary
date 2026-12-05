"use client";

import { useState } from "react";

import moments from "./moments.module.css";

export type ChecklistItem = {
  text: string;
  done: boolean;
};

const CHECKLIST_LINE_RE = /^- \[([ xX])\] (.+)$/;

export function splitBodyAndChecklist(fullBody: string): {
  prose: string;
  items: ChecklistItem[];
} {
  const normalized = fullBody.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const parsedDesc: ChecklistItem[] = [];
  let cutIndex = lines.length;

  // Walk backwards across consecutive checklist lines at the end of the body.
  for (let i = lines.length - 1; i >= 0; i--) {
    const match = CHECKLIST_LINE_RE.exec(lines[i]);
    if (!match) break;
    parsedDesc.push({
      done: match[1].toLowerCase() === "x",
      text: match[2],
    });
    cutIndex = i;
  }

  if (parsedDesc.length === 0) {
    return { prose: fullBody, items: [] };
  }

  parsedDesc.reverse();

  // Remove the single separator inserted by composeBodyWithChecklist ("\n\n" or "\n").
  const proseLines = lines.slice(0, cutIndex);
  if (proseLines.length > 0 && proseLines[proseLines.length - 1] === "") {
    proseLines.pop();
  }

  return {
    prose: proseLines.join("\n"),
    items: parsedDesc,
  };
}

export function composeBodyWithChecklist(
  prose: string,
  items: readonly ChecklistItem[],
): string {
  if (items.length === 0) {
    return prose;
  }

  const serialized = items
    .map((item) => `${item.done ? "- [x]" : "- [ ]"} ${item.text.trim()}`)
    .join("\n");

  if (!prose.trim()) {
    return serialized;
  }

  return `${prose}\n\n${serialized}`;
}

export function StrokeChecklist({
  items,
  disabled = false,
  onChange,
}: {
  items: readonly ChecklistItem[];
  disabled?: boolean;
  onChange: (next: ChecklistItem[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const doneCount = items.filter((item) => item.done).length;

  function addItem() {
    const text = draft.replace(/\r?\n/g, " ").trim().slice(0, 80);
    if (!text) return;
    onChange([...items, { text, done: false }]);
    setDraft("");
  }

  return (
    <div className={moments.checklistCard}>
      <div className={moments.checklistHead}>
        <span className={moments.checklistTitle}>
          今日清单（自动随正文以 Markdown 清单保存）
        </span>
        <span className={moments.checklistCount}>
          {doneCount} / {items.length}
        </span>
      </div>

      {items.length > 0 && (
        <div className={moments.checklistRows}>
          {items.map((item, idx) => (
            <div
              key={idx}
              className={moments.todoRow}
              data-done={item.done ? "true" : "false"}
            >
              <button
                type="button"
                className={moments.todoToggle}
                disabled={disabled}
                onClick={() => {
                  const next = items.map((entry, entryIdx) =>
                    entryIdx === idx ? { ...entry, done: !entry.done } : entry,
                  );
                  onChange(next);
                }}
              >
                <span className={moments.todoBox} aria-hidden="true">
                  <svg className={moments.todoSvg} viewBox="0 0 16 16">
                    <polyline points="3.2 8.4 6.6 11.8 12.8 4.4" />
                  </svg>
                </span>
                <span className={moments.todoLabel}>{item.text}</span>
              </button>
              {!disabled && (
                <button
                  type="button"
                  className={moments.todoRemove}
                  aria-label={`移除清单项 ${item.text}`}
                  onClick={() => onChange(items.filter((_, entryIdx) => entryIdx !== idx))}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {!disabled && (
        <div className={moments.checklistAddRow}>
          <input
            type="text"
            className={moments.checklistInput}
            maxLength={80}
            value={draft}
            placeholder="记一件顺手想做的小事，回车添加…"
            enterKeyHint="done"
            aria-label="添加今日清单项"
            onChange={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter") {
                event.preventDefault();
                addItem();
              }
            }}
          />
          <button
            type="button"
            data-moment-control=""
            className={moments.checklistAddBtn}
            disabled={!draft.trim()}
            onClick={addItem}
          >
            添加
          </button>
        </div>
      )}
    </div>
  );
}

export function RenderedProseWithChecklist({ part }: { part: string }) {
  const lines = part.split(/\r?\n/);
  const hasChecklist = lines.some((line) => CHECKLIST_LINE_RE.test(line));
  if (!hasChecklist) {
    return <p>{part}</p>;
  }

  return (
    <div className={moments.readChecklistBlock}>
      {lines.map((line, index) => {
        const match = CHECKLIST_LINE_RE.exec(line);
        if (!match) {
          return line ? <p key={index}>{line}</p> : null;
        }
        const done = match[1].toLowerCase() === "x";
        return (
          <div key={index} className={moments.readTodoRow} data-done={done ? "true" : "false"}>
            <span className={moments.todoBox} aria-hidden="true">
              <svg className={moments.todoSvg} viewBox="0 0 16 16">
                <polyline points="3.2 8.4 6.6 11.8 12.8 4.4" />
              </svg>
            </span>
            <span className={moments.todoLabel}>{match[2]}</span>
          </div>
        );
      })}
    </div>
  );
}
