import { memo, createContext, useContext } from "react";
import { LAYOUT_META, SCENARIO_META, type ScenarioType, type Slide, type ThemeTokens } from "../../engine/schema";
import { ArchitectureSlide } from "./ArchitectureSlide";
import { BulletsSlide } from "./BulletsSlide";
import { CodeSlide } from "./CodeSlide";
import { ComparisonSlide } from "./ComparisonSlide";
import { CoverSlide } from "./CoverSlide";
import { MetricsSlide } from "./MetricsSlide";
import { TimelineSlide } from "./TimelineSlide";
import { pad2, themeVars } from "./themeVars";

export interface SlideContext {
  /** Zero-based index of the slide within the deck. */
  index: number;
  total: number;
  deckTitle: string;
  scenario: ScenarioType;
  updatedAt: string;
}

interface SlideRendererProps {
  slide: Slide;
  theme: ThemeTokens;
  ctx: SlideContext;
}

function SlideBody({ slide, theme }: { slide: Slide; theme: ThemeTokens }) {
  switch (slide.layout) {
    case "bullets":
      return <BulletsSlide slide={slide} />;
    case "architecture":
      return <ArchitectureSlide slide={slide} theme={theme} />;
    case "code":
      return <CodeSlide slide={slide} theme={theme} />;
    case "metrics":
      return <MetricsSlide slide={slide} />;
    case "comparison":
      return <ComparisonSlide slide={slide} />;
    case "timeline":
      return <TimelineSlide slide={slide} />;
    case "cover":
      return null;
  }
}

/**
 * Single dispatcher for all 7 layouts on the fixed 1280×720 canvas.
 * Pure function of (slide, theme, ctx) — the same tree is reused by the
 * editor stage, outline thumbnails, presenter and (Phase 3) share snapshots.
 */
export const PreviewUrls = createContext<Record<string, string>>({});

export const SlideRenderer = memo(function SlideRenderer({ slide, theme, ctx }: SlideRendererProps) {
  const style = themeVars(theme);
  const urls = useContext(PreviewUrls);
  const url = slide.image && urls[slide.image.r2Key];
  const preview = url && <img src={url} alt={slide.image?.caption ?? "配图"}
    style={{ position: slide.layout === "cover" ? "absolute" : "static", right: 72, top: 72, width: 156, height: 88,
      objectFit: "contain", borderRadius: 8, zIndex: 2, pointerEvents: "none" }} />;
  if (slide.layout === "cover") {
    return (
      <div className="sd-slide" data-theme={theme.id} data-layout="cover" style={style}>
        {preview}
        <CoverSlide slide={slide} theme={theme} ctx={ctx} />
      </div>
    );
  }

  return (
    <div className="sd-slide" data-theme={theme.id} data-layout={slide.layout} style={style}>
      <header className="sd-head">
        <div className="sd-head-main">
          <div className="sd-eyebrow">{slide.eyebrow || LAYOUT_META[slide.layout].shortLabel}</div>
          <h2 className="sd-title">{slide.title || <span className="sd-placeholder">未命名幻灯片</span>}</h2>
          {slide.subtitle ? <p className="sd-lead">{slide.subtitle}</p> : null}
        </div>
        {preview}
        <div className="sd-page" aria-label={`第 ${ctx.index + 1} 页，共 ${ctx.total} 页`}>
          <b>{pad2(ctx.index + 1)}</b> / {pad2(ctx.total)}
        </div>
      </header>
      <div className="sd-body">
        <SlideBody slide={slide} theme={theme} />
      </div>
      <footer className="sd-foot" aria-hidden>
        <span>{ctx.deckTitle}</span>
        <span>{SCENARIO_META[ctx.scenario].englishLabel}</span>
      </footer>
    </div>
  );
}, (a, b) =>
  a.slide === b.slide &&
  a.theme === b.theme &&
  a.ctx.index === b.ctx.index &&
  a.ctx.total === b.ctx.total &&
  a.ctx.deckTitle === b.ctx.deckTitle &&
  a.ctx.scenario === b.ctx.scenario &&
  a.ctx.updatedAt === b.ctx.updatedAt
);
