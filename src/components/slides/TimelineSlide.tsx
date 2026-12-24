import type { Slide, SlideTimelineStep } from "../../engine/schema";
import { AutoFit } from "./AutoFit";

function chunk(steps: SlideTimelineStep[]): SlideTimelineStep[][] {
  if (steps.length <= 5) return [steps];
  const perRow = Math.ceil(steps.length / 2);
  return [steps.slice(0, perRow), steps.slice(perRow)];
}

export function TimelineSlide({ slide }: { slide: Slide }) {
  const steps = (slide.timeline ?? []).slice(0, 6);
  if (steps.length === 0) {
    return <p className="sd-placeholder" style={{ fontSize: 22 }}>在编辑面板添加时间轴节点</p>;
  }
  const rows = chunk(steps);
  const cols = Math.max(...rows.map((r) => r.length));
  return (
    <AutoFit>
      <div className="sd-tl-rows">
        {rows.map((row, r) => (
          <ol
            key={r}
            className="sd-tl"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, margin: 0, padding: 0, listStyle: "none" }}
          >
            {row.map((s, i) => (
              <li
                key={i}
                className="sd-tl-step"
                data-final={r === rows.length - 1 && i === row.length - 1 ? "" : undefined}
              >
                <span className="sd-tl-badge">{s.step}</span>
                <div className="sd-tl-rail" aria-hidden>
                  <i />
                </div>
                <div className="sd-card sd-tl-card">
                  <h3>{s.title}</h3>
                  <p>{s.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        ))}
      </div>
    </AutoFit>
  );
}
