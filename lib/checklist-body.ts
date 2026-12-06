export type ChecklistItem = {
  text: string;
  done: boolean;
};

export const CHECKLIST_LINE_RE = /^- \[([ xX])\] (.+)$/;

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
