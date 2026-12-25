import { useContext, type CSSProperties } from "react";
import type { Slide, SlideMetric } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { EditableText } from "./EditableText";
import { SlideEditContext } from "./editContext";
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
  const edit = useContext(SlideEditContext);
  const metrics = (slide.metrics ?? []).slice(0, 4);
  const rawBullets = slide.bullets ?? [];
  const conclusions = rawBullets
    .map((text, idx) => ({ text, idx }))
    .filter((item) => item.text.trim().length > 0)
    .slice(0, 3);
  const cols = Math.max(1, metrics.length);
  const solo = conclusions.length === 0;

  function patchMetric(i: number, patch: Partial<SlideMetric>) {
    if (!edit) return;
    const next = metrics.map((item, j) => (j === i ? { ...item, ...patch } : item));
    edit.patchSlide({ metrics: next });
  }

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
                <div className="sd-metric-label">
                  <EditableText
                    value={m.label}
                    maxLength={48}
                    onCommit={label => patchMetric(i, { label: label.trim() || m.label })}
                  />
                </div>
                <div className="sd-metric-value" style={{ fontSize: Math.round(size) }}>
                  <EditableText
                    value={m.value}
                    maxLength={24}
                    onCommit={value => patchMetric(i, { value: value.trim() || m.value })}
                  />
                </div>
                {m.delta || edit ? (
                  <span className="sd-delta">
                    <i aria-hidden />
                    <EditableText
                      value={m.delta ?? ""}
                      maxLength={36}
                      placeholder="趋势"
                      onCommit={delta => patchMetric(i, { delta: delta.trim() || undefined })}
                    />
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="sd-placeholder" style={{ fontSize: 22 }}>点击上方工具栏「+ 指标」添加核心指标</p>
      )}
      {solo ? null : (
        <AutoFit>
          <div className="sd-concls">
            {conclusions.map(({ text, idx }) => (
              <div key={idx} className="sd-concl">
                <b aria-hidden>→</b>
                <p>
                  <EditableText
                    value={text}
                    multiline
                    maxLength={160}
                    render={v => <TaggedText text={v} />}
                    onCommit={next => {
                      const updated = rawBullets.slice();
                      updated[idx] = next.trim();
                      edit?.patchSlide({ bullets: updated.filter(Boolean) });
                    }}
                  />
                </p>
              </div>
            ))}
          </div>
        </AutoFit>
      )}
    </div>
  );
}
