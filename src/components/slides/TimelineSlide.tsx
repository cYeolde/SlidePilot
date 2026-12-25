import { useContext } from "react";
import type { Slide, SlideTimelineStep } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { EditableText } from "./EditableText";
import { SlideEditContext } from "./editContext";

function chunk(steps: { item: SlideTimelineStep; idx: number }[]) {
  if (steps.length <= 5) return [steps];
  const perRow = Math.ceil(steps.length / 2);
  return [steps.slice(0, perRow), steps.slice(perRow)];
}

export function TimelineSlide({ slide }: { slide: Slide }) {
  const edit = useContext(SlideEditContext);
  const rawSteps = (slide.timeline ?? []).slice(0, 6);
  if (rawSteps.length === 0) {
    return <p className="sd-placeholder" style={{ fontSize: 22 }}>点击上方工具栏「+ 节点」添加时间轴步骤</p>;
  }
  const rows = chunk(rawSteps.map((item, idx) => ({ item, idx })));
  const cols = Math.max(...rows.map((r) => r.length));

  function patchStep(idx: number, patch: Partial<SlideTimelineStep>) {
    if (!edit) return;
    edit.patchSlide({
      timeline: rawSteps.map((s, j) => (j === idx ? { ...s, ...patch } : s))
    });
  }

  return (
    <AutoFit>
      <div className="sd-tl-rows">
        {rows.map((row, r) => (
          <ol
            key={r}
            className="sd-tl"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, margin: 0, padding: 0, listStyle: "none" }}
          >
            {row.map(({ item: s, idx }, i) => (
              <li
                key={idx}
                className="sd-tl-step"
                data-final={r === rows.length - 1 && i === row.length - 1 ? "" : undefined}
              >
                <span className="sd-tl-badge">
                  <EditableText
                    value={s.step}
                    maxLength={24}
                    onCommit={step => patchStep(idx, { step: step.trim() || s.step })}
                  />
                </span>
                <div className="sd-tl-rail" aria-hidden>
                  <i />
                </div>
                <div className="sd-card sd-tl-card">
                  <h3>
                    <EditableText
                      value={s.title}
                      maxLength={48}
                      onCommit={title => patchStep(idx, { title: title.trim() || s.title })}
                    />
                  </h3>
                  <p>
                    <EditableText
                      value={s.detail}
                      multiline
                      maxLength={140}
                      onCommit={detail => patchStep(idx, { detail: detail.trim() || s.detail })}
                    />
                  </p>
                </div>
              </li>
            ))}
          </ol>
        ))}
      </div>
    </AutoFit>
  );
}
