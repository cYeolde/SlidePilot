import { OutlineResponseSchema, SlideLayoutSchema, sanitizeSlide, type OutlineItem, type OutlineResponse, type Slide, type SlideLayout } from "./schema";

export function stripMarkdownFences(text: string) {
  return text.replace(/^[ \t]*```(?:json|ndjson)?[ \t]*$/gim, "").trim();
}

const LAYOUT_ALIASES: Record<string, SlideLayout> = {
  title: "cover",
  intro: "cover",
  hero: "cover",
  list: "bullets",
  points: "bullets",
  summary: "bullets",
  diagram: "architecture",
  arch: "architecture",
  flowchart: "architecture",
  mermaid: "architecture",
  system: "architecture",
  snippet: "code",
  implementation: "code",
  demo: "code",
  kpi: "metrics",
  metric: "metrics",
  stats: "metrics",
  benchmark: "metrics",
  compare: "comparison",
  tradeoff: "comparison",
  "trade-off": "comparison",
  vs: "comparison",
  roadmap: "timeline",
  milestone: "timeline",
  milestones: "timeline",
  schedule: "timeline",
  plan: "timeline",
  canvas: "freeform"
};

function normalizeOutlineLayout(raw: unknown): SlideLayout {
  if (typeof raw !== "string") return "bullets";
  const key = raw.trim().toLowerCase();
  const parsed = SlideLayoutSchema.safeParse(key);
  if (parsed.success) return parsed.data;
  return LAYOUT_ALIASES[key] ?? "bullets";
}

function extractSummary(record: Record<string, unknown>, fallbackTitle: string): string {
  const candidates = [record.summary, record.description, record.content, record.notes];
  for (const val of candidates) {
    if (typeof val === "string" && val.trim()) return val.trim().slice(0, 200);
  }
  if (Array.isArray(record.points)) {
    const joined = record.points.filter((p): p is string => typeof p === "string" && p.trim().length > 0).join("；").trim();
    if (joined) return joined.slice(0, 200);
  }
  return fallbackTitle.slice(0, 200);
}

function sanitizeOutlineItems(rawItems: unknown[]): OutlineItem[] {
  const ids = new Set<string>();
  const result: OutlineItem[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    const rawTitle = typeof item.title === "string" ? item.title.trim() : "";
    const hasCoreField = Boolean(rawTitle || typeof item.summary === "string" || typeof item.layout === "string");
    if (!hasCoreField) continue;
    const index = result.length;
    let id = typeof item.id === "string" ? item.id.trim().slice(0, 64) : "";
    if (!id || ids.has(id)) id = `outline-${index + 1}`;
    while (ids.has(id)) id = `${id}-`.slice(0, 64);
    ids.add(id);
    const title = (rawTitle || `第 ${index + 1} 页`).slice(0, 80);
    result.push({
      id,
      title,
      layout: normalizeOutlineLayout(item.layout),
      summary: extractSummary(item, title)
    });
    if (result.length >= 15) break;
  }
  return result;
}

function buildOutline(
  rawOutline: unknown[],
  rawTitle?: unknown,
  rawSubtitle?: unknown,
  fallbackTitle?: string
): OutlineResponse | undefined {
  const outline = sanitizeOutlineItems(rawOutline);
  if (outline.length < 2) return undefined;
  const titleStr = typeof rawTitle === "string" && rawTitle.trim()
    ? rawTitle.trim()
    : (fallbackTitle?.trim() || outline[0].title);
  const subtitleStr = typeof rawSubtitle === "string" && rawSubtitle.trim()
    ? rawSubtitle.trim().slice(0, 200)
    : undefined;
  return OutlineResponseSchema.parse({
    title: titleStr.slice(0, 120),
    ...(subtitleStr ? { subtitle: subtitleStr } : {}),
    outline
  });
}

function unwrapOutlineObject(value: Record<string, unknown>): Record<string, unknown> | undefined {
  if (Array.isArray(value.outline)) return value;
  for (const key of ["data", "result", "response"]) {
    const nested = value[key];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      const record = nested as Record<string, unknown>;
      if (Array.isArray(record.outline)) return record;
    }
  }
  return undefined;
}

function extractQuotedField(raw: string, field: string): string | undefined {
  const match = new RegExp(`"${field}"\\s*:\\s*"((?:\\\\.|[^"\\\\\\n])*)"`).exec(raw);
  if (!match) return undefined;
  try {
    return JSON.parse(`"${match[1]}"`) as string;
  } catch {
    return match[1];
  }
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

export function parseOutlineResponse(rawText: string, fallbackTitle?: string): OutlineResponse {
  const cleaned = stripMarkdownFences(rawText);

  // 1. 优先尝试整段直接 JSON.parse（兼容标准格式与裸数组）
  try {
    const direct = JSON.parse(cleaned) as unknown;
    if (Array.isArray(direct)) {
      const parsed = buildOutline(direct, undefined, undefined, fallbackTitle);
      if (parsed) return parsed;
    } else if (direct && typeof direct === "object") {
      const target = unwrapOutlineObject(direct as Record<string, unknown>);
      if (target) {
        const parsed = buildOutline(target.outline as unknown[], target.title, target.subtitle, fallbackTitle);
        if (parsed) return parsed;
      }
    }
  } catch {
    // 继续使用容错扫描与截断恢复
  }

  // 2. 扫描混合文本中的完整 JSON 对象
  for (const value of scanner()(cleaned)) {
    const target = unwrapOutlineObject(value);
    if (!target) continue;
    const parsed = buildOutline(target.outline as unknown[], target.title, target.subtitle, fallbackTitle);
    if (parsed) return parsed;
  }

  // 3. 截断恢复：若因 maxTokens 在数组尾部被截断，提取已完成的大纲项
  const arrayAnchor = /"outline"\s*:\s*\[/.exec(cleaned);
  if (arrayAnchor) {
    const tail = cleaned.slice(arrayAnchor.index + arrayAnchor[0].length);
    const recoveredItems = scanner()(tail);
    const parsed = buildOutline(
      recoveredItems,
      extractQuotedField(cleaned, "title"),
      extractQuotedField(cleaned, "subtitle"),
      fallbackTitle
    );
    if (parsed) return parsed;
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
