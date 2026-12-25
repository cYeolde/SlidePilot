import { memo, createContext, useContext } from "react";
import { LAYOUT_META, SCENARIO_META, type ScenarioType, type Slide, type ThemeTokens } from "../../engine/schema";
import { ArchitectureSlide } from "./ArchitectureSlide";
import { BulletsSlide } from "./BulletsSlide";
import { CodeSlide } from "./CodeSlide";
import { ComparisonSlide } from "./ComparisonSlide";
import { CoverSlide } from "./CoverSlide";
import { EditableText } from "./EditableText";
import { SlideEditContext } from "./editContext";
import { FreeformSlide } from "./FreeformSlide";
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
    case "freeform":
      return null;
  }
}

/**
 * Single dispatcher for all 8 layouts on the fixed 1280×720 canvas.
 * Pure function of (slide, theme, ctx) — the same tree is reused by the
 * editor stage, outline thumbnails, presenter and share snapshots.
 */
export const PreviewUrls = createContext<Record<string, string>>({});

export const SlideRenderer = memo(function SlideRenderer({ slide, theme, ctx }: SlideRendererProps) {
  const style = themeVars(theme);
  const urls = useContext(PreviewUrls);
  const edit = useContext(SlideEditContext);
  const url = slide.image && (slide.image.dataUrl ?? (slide.image.r2Key ? urls[slide.image.r2Key] : undefined));
  const preview = url && <img src={url} alt={slide.image?.caption ?? "配图"}
    style={{ position: slide.layout === "cover" ? "absolute" : "static", right: 72, top: 72, width: 156, height: 88,
      objectFit: "contain", borderRadius: 8, zIndex: 2, pointerEvents: "none" }} />;
  if (slide.layout === "freeform") {
    return (
      <div className="sd-slide" data-theme={theme.id} data-layout="freeform" style={{ ...style, padding: 0 }}>
        <FreeformSlide slide={slide} theme={theme} />
      </div>
    );
  }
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
          <div className="sd-eyebrow">
            <EditableText
              value={slide.eyebrow || LAYOUT_META[slide.layout].shortLabel}
              maxLength={48}
              onCommit={eyebrow => edit?.patchSlide({ eyebrow })}
            />
          </div>
          <h2 className="sd-title">
            <EditableText
              value={slide.title}
              maxLength={80}
              placeholder="未命名幻灯片"
              onCommit={title => edit?.patchSlide({ title: title.trim() || slide.title })}
            />
          </h2>
          {slide.subtitle ? (
            <p className="sd-lead">
              <EditableText
                value={slide.subtitle}
                maxLength={180}
                onCommit={subtitle => edit?.patchSlide({ subtitle })}
              />
            </p>
          ) : null}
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
});
