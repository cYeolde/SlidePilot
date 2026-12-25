import { useContext } from "react";
import type { Slide } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { EditableText } from "./EditableText";
import { SlideEditContext } from "./editContext";
import { TaggedText } from "./textUtils";
import { pad2 } from "./themeVars";

export function BulletsSlide({ slide }: { slide: Slide }) {
  const edit = useContext(SlideEditContext);
  const raw = slide.bullets ?? [];
  const items = raw.map((text, idx) => ({ text, idx })).filter(item => item.text.trim().length > 0);
  if (items.length === 0) {
    return <p className="sd-placeholder" style={{ fontSize: 22 }}>在编辑面板添加要点</p>;
  }
  const cols = items.length <= 3 ? 1 : 2;
  return (
    <AutoFit>
      <ol className="sd-bullets" data-cols={cols} data-count={items.length} style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {items.map(({ text, idx }, i) => (
          <li key={idx} className="sd-card sd-bullet">
            <span className="sd-num">{pad2(i + 1)}</span>
            <p className="sd-bullet-text">
              <EditableText
                value={text}
                multiline
                maxLength={160}
                render={v => <TaggedText text={v} />}
                onCommit={next => {
                  const updated = raw.slice();
                  updated[idx] = next.trim();
                  edit?.patchSlide({ bullets: updated.filter(Boolean) });
                }}
              />
            </p>
          </li>
        ))}
      </ol>
    </AutoFit>
  );
}
