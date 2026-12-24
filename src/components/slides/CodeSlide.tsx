import type { Slide, ThemeTokens } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { CodeBlock } from "./CodeBlock";
import { splitLineRef } from "./textUtils";

export function CodeSlide({ slide, theme }: { slide: Slide; theme: ThemeTokens }) {
  const annotations = (slide.bullets ?? []).filter((b) => b.trim().length > 0).slice(0, 4);
  const code = slide.code ?? { language: "typescript", snippet: "// 在编辑面板粘贴代码片段" };
  const full = annotations.length === 0;
  return (
    <div className="sd-codegrid" data-full={full ? "" : undefined}>
      <CodeBlock code={code} theme={theme} />
      {full ? null : (
        <AutoFit>
          <div className="sd-annos" style={{ height: "100%" }}>
            {annotations.map((text, i) => {
              const { ref, body } = splitLineRef(text);
              return (
                <div key={i} className="sd-card sd-anno">
                  {ref ? <span className="sd-lineref">{ref}</span> : null}
                  <p>{body}</p>
                </div>
              );
            })}
          </div>
        </AutoFit>
      )}
    </div>
  );
}
