import { Check, Minus } from "lucide-react";
import type { Slide } from "../../engine/schema";
import { AutoFit } from "./AutoFit";

const RECOMMENDED_RE = /推荐|recommended|preferred|目标|after/i;

export function ComparisonSlide({ slide }: { slide: Slide }) {
  const c = slide.comparison;
  if (!c) {
    return <p className="sd-placeholder" style={{ fontSize: 22 }}>在编辑面板填写左右两栏对比内容</p>;
  }
  const sides = [
    { key: "left" as const, kicker: "A", title: c.leftTitle, points: c.leftPoints },
    { key: "right" as const, kicker: "B", title: c.rightTitle, points: c.rightPoints }
  ];
  return (
    <AutoFit>
      <div className="sd-compare">
        {sides.map((side) => (
          <section key={side.key} className="sd-card sd-side" data-side={side.key}>
            <header className="sd-side-head">
              <span className="sd-side-kicker">{side.kicker}</span>
              <h3 className="sd-side-title">{side.title}</h3>
            </header>
            <ul>
              {side.points
                .filter((p) => p.trim().length > 0)
                .slice(0, 6)
                .map((point, i) => (
                  <li key={i}>
                    {side.key === "right" ? <Check aria-hidden strokeWidth={2.4} /> : <Minus aria-hidden strokeWidth={2.4} />}
                    <span>{point}</span>
                  </li>
                ))}
            </ul>
          </section>
        ))}
        <span className="sd-vs" aria-hidden>
          {RECOMMENDED_RE.test(c.rightTitle) ? "→" : "VS"}
        </span>
      </div>
    </AutoFit>
  );
}
