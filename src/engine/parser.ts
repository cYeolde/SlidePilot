import { OutlineResponseSchema, sanitizeSlide, type OutlineResponse, type Slide } from "./schema";

export function stripMarkdownFences(text: string) {
  return text.replace(/^[ \t]*```(?:json|ndjson)?[ \t]*$/gim, "").trim();
}

function scanner() {
  let buffer = "";
  let depth = 0;
  let quoted = false;
  let escaped = false;
  return (chunk: string): Record<string, unknown>[] => {
    const objects: Record<string, unknown>[] = [];
    for (const char of chunk) {
      if (!depth && char !== "{") continue;
      // 前一行缺少右括号时，新的顶层对象可以重新同步。
      if (!quoted && depth && char === "{" && /[^:,\[\s]\s*\n[ \t]*$/.test(buffer)) {
        depth = 0;
        buffer = "";
      }
      buffer += char;
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') quoted = false;
        else if (char === "\n") {
          // JSON 字符串不能包含裸换行，下一行可以重新同步。
          buffer = "";
          depth = 0;
          quoted = false;
        }
      } else if (char === '"') quoted = true;
      else if (char === "{") depth++;
      else if (char === "}" && --depth === 0) {
        try {
          objects.push(JSON.parse(buffer));
        } catch {
          // 跳过损坏的对象。
        }
        buffer = "";
      }
    }
    return objects;
  };
}

export function parseOutlineResponse(rawText: string): OutlineResponse {
  for (const value of scanner()(stripMarkdownFences(rawText))) {
    if (!Array.isArray(value.outline)) continue;
    const ids = new Set<string>();
    const outline = value.outline.map((item, i) => {
      let id = typeof item?.id === "string" ? item.id.trim() : "";
      if (!id || ids.has(id)) id = `outline-${i + 1}`;
      while (ids.has(id)) id += "-";
      ids.add(id);
      return { ...item, id };
    });
    return OutlineResponseSchema.parse({ ...value, outline });
  }
  throw new Error("未找到有效大纲");
}

function page(value: Record<string, unknown>, fallbackId: string) {
  const slide = sanitizeSlide(value, fallbackId);
  if (slide.bullets) slide.bullets = slide.bullets.slice(0, 5);
  if (slide.code) slide.code.snippet = slide.code.snippet.split("\n").slice(0, 18).join("\n");
  return slide;
}

function unwrapSlide(value: Record<string, unknown>): Record<string, unknown> | undefined {
  if ("title" in value || "layout" in value) return value;
  const nested = value.slide;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const record = nested as Record<string, unknown>;
    if ("title" in record || "layout" in record) return record;
  }
  return undefined;
}

export function createNdjsonSlideParser() {
  let scan = scanner();
  let count = 0;
  return {
    push(chunk: string): Slide[] {
      return scan(chunk)
        .map(unwrapSlide)
        .filter((value): value is Record<string, unknown> => Boolean(value))
        .map(value => page(value, `slide-${++count}`));
    },
    flush(): Slide[] {
      // 完整对象已即时交付，丢弃未闭合尾部。
      scan = scanner();
      return [];
    }
  };
}

export function parseSingleSlide(rawText: string, fallbackId: string): Slide {
  const value = scanner()(stripMarkdownFences(rawText))
    .map(unwrapSlide)
    .find((v): v is Record<string, unknown> => Boolean(v));
  if (!value) throw new Error("未找到有效幻灯片");
  return page(value, fallbackId);
}
