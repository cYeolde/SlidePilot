import type { Slide } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { TaggedText } from "./textUtils";
import { pad2 } from "./themeVars";

export function BulletsSlide({ slide }: { slide: Slide }) {
  const items = (slide.bullets ?? []).filter((b) => b.trim().length > 0);
  if (items.length === 0) {
    return <p className="sd-placeholder" style={{ fontSize: 22 }}>在编辑面板添加要点</p>;
  }
  const cols = items.length <= 3 ? 1 : 2;
  return (
    <AutoFit>
      <ol className="sd-bullets" data-cols={cols} data-count={items.length} style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {items.map((text, i) => (
          <li key={i} className="sd-card sd-bullet">
            <span className="sd-num">{pad2(i + 1)}</span>
            <p className="sd-bullet-text">
              <TaggedText text={text} />
            </p>
          </li>
        ))}
      </ol>
    </AutoFit>
  );
}
