import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import type { ThemeTokens } from "../../engine/schema";
import { getCachedMermaid, renderMermaid, type MermaidResult } from "./mermaidRenderer";

export const OnFixMermaid = createContext<(() => void) | undefined>(undefined);

interface MermaidDiagramProps {
  code: string;
  theme: ThemeTokens;
  /** Never upscale beyond this factor (tiny diagrams would look cartoonish). */
  maxUpscale?: number;
  /** Debounce for live editing in the Inspector. */
  debounceMs?: number;
}

/**
 * Theme-aware Mermaid renderer with graceful degradation. Fits the diagram's
 * viewBox into its own (fixed, 1280-space) box; on syntax errors it shows a
 * structured fallback panel with the source, never breaking the canvas.
 */
export function MermaidDiagram({ code, theme, maxUpscale = 1.35, debounceMs = 260 }: MermaidDiagramProps) {
  const fix = useContext(OnFixMermaid);
  const source = code.trim();
  const [result, setResult] = useState<MermaidResult | undefined>(() =>
    source ? getCachedMermaid(source, theme) : undefined
  );
  const [box, setBox] = useState({ w: 0, h: 0 });
  const hostRef = useRef<HTMLDivElement>(null);
  const instance = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const set = (w: number, h: number) => setBox((p) => (p.w === w && p.h === h ? p : { w, h }));
    set(el.clientWidth, el.clientHeight);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (cr) set(Math.round(cr.width), Math.round(cr.height));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!source) {
      setResult(undefined);
      return;
    }
    const cached = getCachedMermaid(source, theme);
    if (cached) {
      setResult(cached);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      renderMermaid(source, theme).then((r) => {
        if (!cancelled) setResult(r);
      });
    }, debounceMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [source, theme, debounceMs]);

  // Give every mounted instance unique SVG ids (stage + thumbnails share cache).
  const svgMarkup = useMemo(() => {
    if (!result || !result.ok) return "";
    return result.svg.split(result.renderId).join(`${result.renderId}-${instance}`);
  }, [result, instance]);

  let content: ReactNode;
  if (!source) {
    content = (
      <div className="sd-mermaid-loading">
        <em className="sd-placeholder">在编辑面板粘贴 Mermaid 源码</em>
      </div>
    );
  } else if (!result) {
    content = (
      <div className="sd-mermaid-loading" role="status">
        <span />
        RENDERING DIAGRAM
      </div>
    );
  } else if (!result.ok) {
    content = (
      <div className="sd-mermaid-error" role="alert">
        <header>
          <TriangleAlert aria-hidden />
          图表语法暂时无法解析
        </header>
        <p>{result.error.split("\n").filter(Boolean).slice(0, 2).join(" · ")}</p>
        <pre>{source}</pre>
        <footer>修正源码后自动重绘
          {fix && <button type="button" className="ui-btn ui-btn-secondary ml-3" onClick={fix}>✨ 用 AI 修复语法</button>}</footer>
      </div>
    );
  } else {
    const scale =
      box.w > 0 && box.h > 0 ? Math.min(box.w / result.width, box.h / result.height, maxUpscale) : 0;
    content = (
      <div
        className="sd-mermaid-svg"
        style={{
          width: Math.floor(result.width * scale),
          height: Math.floor(result.height * scale),
          visibility: scale > 0 ? "visible" : "hidden"
        }}
        // Output is sanitised by Mermaid (securityLevel: 'strict', DOMPurify).
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
    );
  }

  return (
    <div ref={hostRef} className="sd-mermaid">
      {content}
    </div>
  );
}
