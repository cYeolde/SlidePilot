import type { Slide, ThemeTokens } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { MermaidDiagram } from "./MermaidDiagram";
import { TaggedText } from "./textUtils";
import { pad2 } from "./themeVars";

export function ArchitectureSlide({ slide, theme }: { slide: Slide; theme: ThemeTokens }) {
  const insights = (slide.bullets ?? []).filter((b) => b.trim().length > 0).slice(0, 4);
  const full = insights.length === 0;
  return (
    <div className="sd-arch" data-full={full ? "" : undefined}>
      <div className="sd-card sd-diagram">
        <MermaidDiagram code={slide.mermaid ?? ""} theme={theme} maxUpscale={full ? 1.5 : 1.35} />
      </div>
      {full ? null : (
        <AutoFit>
          <div className="sd-insights" style={{ height: "100%" }}>
            {insights.map((text, i) => (
              <div key={i} className="sd-card sd-insight">
                <span className="sd-num">{pad2(i + 1)}</span>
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
