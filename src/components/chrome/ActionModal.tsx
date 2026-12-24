import { useEffect, useRef, useState } from "react";
import type { Deck, Slide } from "../../engine/schema";
import type { SpecDeckEngine } from "../../app/App";
import { Canvas } from "./StageArea";
import { useToast } from "./Toast";

const labels = { export: "导出 .pptx", share: "分享链接", image: "可选 AI 配图" };
export type Action = keyof typeof labels;
export function ActionModal({ action, deck, slide, engine, close }: { action: Action; deck: Deck; slide: Slide; engine: SpecDeckEngine; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [prompt, setPrompt] = useState(slide.title);
  const [busy, setBusy] = useState(false);
  const notify = useToast();
  useEffect(() => { ref.current?.showModal() }, []);
  const run = action === "export" ? engine.onExportPptx?.bind(engine, deck) : action === "share" ? engine.onPublishShare?.bind(engine, deck) : engine.onGenerateImage?.bind(engine, slide, prompt);
  return <dialog ref={ref} onCancel={close} className="ui-pop w-[420px] space-y-4 p-5 text-[var(--chrome-text)] backdrop:bg-black/60">
    <h2 className="text-base font-semibold">{labels[action]}</h2>
    <div className="aspect-video"><Canvas deck={deck} index={deck.slides.indexOf(slide)} /></div>
    <div className="truncate">{deck.title} · {deck.slides.length} 页</div>
    {action === "image" && <textarea aria-label="配图描述" className="ui-textarea" maxLength={600} value={prompt} onChange={e => setPrompt(e.target.value)} />}
    <p className="text-[var(--chrome-text-muted)]">{action === "export" ? "Mermaid 图表转为图片，文本和指标保留可编辑格式。" : action === "share" ? "发布后，持有链接的人可查看整套演示。" : "生成前需确认模型、预估费用和余额。"}</p>
    {!run && <p className="ui-counter">本地预览 · Phase 3 接入 · 0 CU</p>}
    <div className="flex justify-end gap-2"><button className="ui-btn ui-btn-secondary" onClick={close}>关闭</button>
      {run && <button className="ui-btn ui-btn-primary" disabled={busy || action === "image" && !prompt.trim()} onClick={async () => {
        setBusy(true);
        try { await run(); close() } catch { notify("操作失败，请重试", { tone: "warn" }); setBusy(false) }
      }}>{labels[action]}</button>}</div>
  </dialog>
}
