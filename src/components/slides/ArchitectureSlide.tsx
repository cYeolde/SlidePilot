import { useContext, useState } from "react";
import type { Slide, ThemeTokens } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { EditableText } from "./EditableText";
import { SlideEditContext } from "./editContext";
import { MermaidDiagram } from "./MermaidDiagram";
import { TaggedText } from "./textUtils";
import { pad2 } from "./themeVars";

export function ArchitectureSlide({ slide, theme }: { slide: Slide; theme: ThemeTokens }) {
  const edit = useContext(SlideEditContext);
  const [editingSource, setEditingSource] = useState(false);
  const [draft, setDraft] = useState(slide.mermaid ?? "");
  const raw = slide.bullets ?? [];
  const insights = raw.map((text, idx) => ({ text, idx })).filter((item) => item.text.trim().length > 0).slice(0, 4);
  const full = insights.length === 0;

  return (
    <div className="sd-arch" data-full={full ? "" : undefined}>
      <div className="sd-card sd-diagram" style={{ position: "relative" }}>
        {editingSource && edit ? (
          <div style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%", gap: 10, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, color: theme.muted }}>
              <span style={{ fontFamily: "var(--font-mono)" }}>Mermaid 图表源码</span>
              <button
                type="button"
                className="sd-inline-pill"
                onClick={() => {
                  edit.patchSlide({ mermaid: draft });
                  setEditingSource(false);
                }}
              >
                完成并重绘
              </button>
            </div>
            <textarea
              value={draft}
              maxLength={3000}
              autoFocus
              onChange={e => setDraft(e.target.value)}
              style={{
                flex: 1,
                width: "100%",
                resize: "none",
                borderRadius: 8,
                border: `1px solid ${theme.border}`,
                background: theme.codeBg,
                color: "#F0F6FC",
                fontFamily: "var(--font-mono)",
                fontSize: 15,
                lineHeight: 1.5,
                padding: 12
              }}
            />
          </div>
        ) : (
          <>
            <MermaidDiagram code={slide.mermaid ?? ""} theme={theme} maxUpscale={full ? 1.5 : 1.35} />
            {edit && (
              <button
                type="button"
                className="sd-inline-pill sd-hover-reveal"
                style={{ position: "absolute", right: 12, top: 12, zIndex: 4 }}
                onClick={() => {
                  setDraft(slide.mermaid ?? "");
                  setEditingSource(true);
                }}
              >
                编辑 Mermaid 源码
              </button>
            )}
          </>
        )}
      </div>
      {full ? null : (
        <AutoFit>
          <div className="sd-insights" style={{ height: "100%" }}>
            {insights.map(({ text, idx }, i) => (
              <div key={idx} className="sd-card sd-insight">
                <span className="sd-num">{pad2(i + 1)}</span>
                <p>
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
              </div>
            ))}
          </div>
        </AutoFit>
      )}
    </div>
  );
}
