import { useContext, useState } from "react";
import type { Slide, ThemeTokens } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { CodeBlock } from "./CodeBlock";
import { EditableText } from "./EditableText";
import { SlideEditContext } from "./editContext";
import { splitLineRef } from "./textUtils";

export function CodeSlide({ slide, theme }: { slide: Slide; theme: ThemeTokens }) {
  const edit = useContext(SlideEditContext);
  const [editingCode, setEditingCode] = useState(false);
  const code = slide.code ?? { language: "typescript", snippet: "// 点击编辑代码片段" };
  const [snippetDraft, setSnippetDraft] = useState(code.snippet);
  const [fileDraft, setFileDraft] = useState(code.filename ?? "");
  const raw = slide.bullets ?? [];
  const annotations = raw.map((text, idx) => ({ text, idx })).filter((item) => item.text.trim().length > 0).slice(0, 4);
  const full = annotations.length === 0;

  return (
    <div className="sd-codegrid" data-full={full ? "" : undefined}>
      <div style={{ position: "relative", minWidth: 0, height: "100%" }}>
        {editingCode && edit ? (
          <div
            className="sd-card"
            style={{
              display: "flex",
              flexDirection: "column",
              height: "100%",
              gap: 10,
              padding: 14,
              background: theme.codeBg
            }}
          >
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="text"
                value={fileDraft}
                maxLength={120}
                placeholder="文件名（如 src/handler.ts）"
                onChange={e => setFileDraft(e.target.value)}
                style={{
                  flex: 1,
                  borderRadius: 6,
                  border: `1px solid ${theme.border}`,
                  background: "rgba(255,255,255,0.06)",
                  color: "#F0F6FC",
                  fontFamily: "var(--font-mono)",
                  fontSize: 13,
                  padding: "4px 8px"
                }}
              />
              <button
                type="button"
                className="sd-inline-pill"
                onClick={() => {
                  edit.patchSlide({
                    code: {
                      ...code,
                      filename: fileDraft.trim() || undefined,
                      snippet: snippetDraft.trim() ? snippetDraft : code.snippet
                    }
                  });
                  setEditingCode(false);
                }}
              >
                完成
              </button>
            </div>
            <textarea
              value={snippetDraft}
              maxLength={4000}
              autoFocus
              onChange={e => setSnippetDraft(e.target.value)}
              style={{
                flex: 1,
                width: "100%",
                resize: "none",
                borderRadius: 8,
                border: `1px solid ${theme.border}`,
                background: "rgba(0,0,0,0.28)",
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
            <CodeBlock code={code} theme={theme} />
            {edit && (
              <button
                type="button"
                className="sd-inline-pill sd-hover-reveal"
                style={{ position: "absolute", right: 12, bottom: 12, zIndex: 4 }}
                onClick={() => {
                  setFileDraft(code.filename ?? "");
                  setSnippetDraft(code.snippet);
                  setEditingCode(true);
                }}
              >
                编辑代码
              </button>
            )}
          </>
        )}
      </div>

      {full ? null : (
        <AutoFit>
          <div className="sd-annos" style={{ height: "100%" }}>
            {annotations.map(({ text, idx }) => {
              const { ref, body } = splitLineRef(text);
              return (
                <div key={idx} className="sd-card sd-anno">
                  {ref ? <span className="sd-lineref">{ref}</span> : null}
                  <p>
                    <EditableText
                      value={text}
                      multiline
                      maxLength={160}
                      render={() => body}
                      onCommit={next => {
                        const updated = raw.slice();
                        updated[idx] = next.trim();
                        edit?.patchSlide({ bullets: updated.filter(Boolean) });
                      }}
                    />
                  </p>
                </div>
              );
            })}
          </div>
        </AutoFit>
      )}
    </div>
  );
}
