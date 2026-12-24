import type { ThemeTokens } from "../../engine/schema";

/**
 * Serialised, cached Mermaid 11 renderer.
 * - Mermaid is lazy-loaded (separate chunk) so the launcher stays light.
 * - `mermaid.initialize` is global, so renders are queued one at a time and the
 *   theme config is re-applied before each render.
 * - `securityLevel: 'strict'` + `htmlLabels: false` → pure SVG text (no
 *   foreignObject), which keeps Phase 3 SVG→PNG rasterisation canvas-safe.
 */

export type MermaidResult =
  | { ok: true; svg: string; renderId: string; width: number; height: number }
  | { ok: false; error: string };

type MermaidApi = (typeof import("mermaid"))["default"];

let mermaidLoader: Promise<MermaidApi> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let seq = 0;
const cache = new Map<string, MermaidResult>();
const CACHE_LIMIT = 80;

function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidLoader) {
    mermaidLoader = import("mermaid").then((m) => m.default);
  }
  return mermaidLoader;
}

const FONT_STACK =
  'Inter, -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

export function mermaidThemeVariables(t: ThemeTokens): Record<string, string | boolean> {
  return {
    darkMode: t.isDark,
    background: t.surface,
    fontFamily: FONT_STACK,
    fontSize: "16px",
    textColor: t.fg,
    titleColor: t.fg,
    lineColor: t.muted,
    primaryColor: t.surfaceAlt,
    primaryTextColor: t.fg,
    primaryBorderColor: t.accent,
    secondaryColor: t.surface,
    secondaryTextColor: t.fg,
    secondaryBorderColor: t.border,
    tertiaryColor: t.bg,
    tertiaryTextColor: t.fg,
    tertiaryBorderColor: t.border,
    mainBkg: t.surfaceAlt,
    nodeBorder: t.accent,
    nodeTextColor: t.fg,
    clusterBkg: t.bg,
    clusterBorder: t.border,
    edgeLabelBackground: t.surface,
    actorBkg: t.surfaceAlt,
    actorBorder: t.accent,
    actorTextColor: t.fg,
    actorLineColor: t.border,
    signalColor: t.muted,
    signalTextColor: t.fg,
    labelBoxBkgColor: t.surfaceAlt,
    labelBoxBorderColor: t.border,
    labelTextColor: t.fg,
    loopTextColor: t.muted,
    noteBkgColor: t.bg,
    noteBorderColor: t.warn,
    noteTextColor: t.fg,
    activationBkgColor: t.surface,
    activationBorderColor: t.accent,
    sequenceNumberColor: t.bg
  };
}

function parseViewBox(svg: string): { width: number; height: number } {
  const m = /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  if (m) return { width: parseFloat(m[1]) || 400, height: parseFloat(m[2]) || 300 };
  return { width: 400, height: 300 };
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err) return String((err as { message: unknown }).message);
  return "未知 Mermaid 语法错误";
}

export function getCachedMermaid(code: string, theme: ThemeTokens): MermaidResult | undefined {
  return cache.get(`${theme.id}\u0000${code}`);
}

export function renderMermaid(code: string, theme: ThemeTokens): Promise<MermaidResult> {
  const key = `${theme.id}\u0000${code}`;
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);

  const job = queue.then(async (): Promise<MermaidResult> => {
    const again = cache.get(key);
    if (again) return again;
    const renderId = `sd-mmd-${++seq}`;
    let result: MermaidResult;
    try {
      const mermaid = await loadMermaid();
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "base",
        darkMode: theme.isDark,
        fontFamily: FONT_STACK,
        htmlLabels: false,
        suppressErrorRendering: true,
        themeVariables: mermaidThemeVariables(theme),
        flowchart: { htmlLabels: false, curve: "basis", padding: 14, nodeSpacing: 42, rankSpacing: 52, useMaxWidth: false },
        sequence: { useMaxWidth: false, actorMargin: 60, messageMargin: 36, boxMargin: 10, mirrorActors: false },
        state: { useMaxWidth: false }
      });
      await mermaid.parse(code);
      const { svg } = await mermaid.render(renderId, code);
      result = { ok: true, svg, renderId, ...parseViewBox(svg) };
    } catch (err) {
      result = { ok: false, error: errorMessage(err) };
    } finally {
      // Mermaid may leave a temporary container behind on failure.
      document.getElementById(renderId)?.remove();
      document.getElementById(`d${renderId}`)?.remove();
    }
    if (cache.size >= CACHE_LIMIT) {
      const first = cache.keys().next().value;
      if (first !== undefined) cache.delete(first);
    }
    cache.set(key, result);
    return result;
  });

  queue = job.catch(() => undefined);
  return job;
}
