import type { CSSProperties } from "react";
import type { Slide, SlideMetric } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { monoEmWidth, TaggedText } from "./textUtils";

const CONTENT_W = 1136;
const GAP = 20;
const CARD_PAD_X = 56;
const BASE_SIZE: Record<number, number> = { 1: 96, 2: 80, 3: 64, 4: 54 };

const TONE_VAR: Record<SlideMetric["tone"], string | undefined> = {
  good: "var(--s-good)",
  warn: "var(--s-warn)",
  bad: "var(--s-bad)",
  neutral: undefined
};

function valueFontSize(value: string, cols: number): number {
  const avail = (CONTENT_W - GAP * (cols - 1)) / cols - CARD_PAD_X;
  const base = BASE_SIZE[cols] ?? 54;
  return Math.max(26, Math.min(base, Math.floor(avail / monoEmWidth(value))));
}

export function MetricsSlide({ slide }: { slide: Slide }) {
  const metrics = (slide.metrics ?? []).slice(0, 4);
  const conclusions = (slide.bullets ?? []).filter((b) => b.trim().length > 0).slice(0, 3);
  const cols = Math.max(1, metrics.length);
  const solo = conclusions.length === 0;

  return (
    <div className="sd-metrics-wrap">
      {metrics.length > 0 ? (
        <div
          className="sd-metrics"
          data-solo={solo ? "" : undefined}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {metrics.map((m, i) => {
            const tone = TONE_VAR[m.tone];
            const style = (tone ? { "--tone": tone } : {}) as CSSProperties;
            const size = valueFontSize(m.value, cols) * (solo ? 1.12 : 1);
            return (
              <div key={i} className="sd-card sd-metric" style={style}>
                <div className="sd-metric-label">{m.label}</div>
                <div className="sd-metric-value" style={{ fontSize: Math.round(size) }}>
                  {m.value}
                </div>
                {m.delta ? (
                  <span className="sd-delta">
                    <i aria-hidden />
                    {m.delta}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="sd-placeholder" style={{ fontSize: 22 }}>在编辑面板添加 2~4 个核心指标</p>
      )}
      {solo ? null : (
        <AutoFit>
          <div className="sd-concls">
            {conclusions.map((text, i) => (
              <div key={i} className="sd-concl">
                <b aria-hidden>→</b>
                <p>
                  <TaggedText text={text} />
                </p>
              </div>
            ))}
          </div>
        </AutoFit>
      )}
    </div>
  );
}
