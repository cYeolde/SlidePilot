import type { ReactNode } from "react";

const TAG_RE = /^\s*[[【]([^\]】]{1,14})[\]】]\s*/;
const GOOD_TAG_RE = /完成|已上线|已修复|done|shipped|fixed/i;

/** Renders "[已完成] xxx" style prefixes as quiet status chips. */
export function TaggedText({ text }: { text: string }): ReactNode {
  const m = TAG_RE.exec(text);
  if (!m) return text;
  return (
    <>
      <span className="sd-tag" data-tone={GOOD_TAG_RE.test(m[1]) ? "good" : undefined}>
        {m[1]}
      </span>
      {text.slice(m[0].length)}
    </>
  );
}

const LINE_REF_RE = /^\s*(?:第\s*([\d\s、,，~\-–]+?)\s*行|L(?:ine)?\s*([\d\s,~\-–]+?))\s*[：:]\s*/i;

/** Extracts "第 3 行：..." / "L3: ..." prefixes into a line reference chip label. */
export function splitLineRef(text: string): { ref?: string; body: string } {
  const m = LINE_REF_RE.exec(text);
  if (!m) return { body: text };
  const raw = (m[1] ?? m[2] ?? "").replace(/\s+/g, "");
  const ref = raw
    .split(/[、,，]/)
    .filter(Boolean)
    .map((part) => `L${part.replace(/[~\-]/, "–")}`)
    .join(" · ");
  return { ref, body: text.slice(m[0].length) };
}

/** Approximate rendered width (in em) of a string set in a monospace face. */
export function monoEmWidth(text: string): number {
  let w = 0;
  for (const ch of text) {
    if (/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/.test(ch)) w += 1.0;
    else if (ch === " ") w += 0.6;
    else w += 0.6;
  }
  return Math.max(w * 0.97, 1);
}
