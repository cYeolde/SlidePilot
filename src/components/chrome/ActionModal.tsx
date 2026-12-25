import { useEffect, useRef, useState } from "react";
import type { Deck, Slide, SlideImage } from "../../engine/schema";
import type { AnnaHostClient } from "../../engine/hostClient";
import { fetchImagePricing, requestSlideImage, resolveDeckImageUrls } from "../../engine/imageService";
import { publishDeckShare, revokeDeckShare } from "../../engine/shareBuilder";
import { buildPptxBytes, deckToMarkdown } from "../../engine/pptxExporter";
import { renderDeckVisualAssets } from "../slides/svgToPng";
import { Canvas } from "./StageArea";

const labels = { export: "导出 .pptx", share: "分享链接", image: "可选 AI 配图" };
export type Action = keyof typeof labels;
type Props = {
  action: Action; deck: Deck; slide: Slide; host: AnnaHostClient; close: () => void;
  updateShare: (share: Deck["share"]) => void;
  updateImage: (image: SlideImage, url: string | null, cu: number) => void;
};

export function ActionModal({ action, deck, slide, host, close, updateShare, updateImage }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [prompt, setPrompt] = useState(slide.title);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [price, setPrice] = useState<Awaited<ReturnType<typeof fetchImagePricing>>>();
  const key = useRef("");
  useEffect(() => {
    ref.current?.showModal();
    if (action === "image") fetchImagePricing(host).then(setPrice).catch(() => setMessage("询价失败，请重新打开"));
  }, [host, action]);

  async function run(operation: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setMessage("处理中…");
    try { setMessage(await operation()); }
    catch (error) { setMessage(error instanceof Error ? error.message : "操作失败，请重试"); }
    finally { setBusy(false); }
  }
  async function assets() {
    setMessage("正在准备图表和配图…");
    return renderDeckVisualAssets(deck, await resolveDeckImageUrls(host, deck));
  }
  async function download(md: boolean) {
    const type = md ? "text/markdown" : "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    const filename = deck.title.replace(/[\\/:*?"<>|]/g, "_") + (md ? ".md" : ".pptx");
    const bytes = md ? new TextEncoder().encode(deckToMarkdown(deck)) : await buildPptxBytes(deck, await assets());
    try {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type }));
      link.download = filename;
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      link.click();
    } catch (error) {
      if (host.mode !== "anna") throw error;
    }
    if (host.mode === "anna") {
      setMessage("正在通过 Anna 宿主安全保存…");
      const path = "exports/" + encodeURIComponent(deck.id) + (md ? ".md" : ".pptx");
      await host.uploadFileBytes(path, type, bytes);
      await host.filesDownload(path, filename);
    }
    return "已请求下载";
  }
  async function publish() {
    const visual = await assets();
    setMessage("正在发布…");
    const result = await publishDeckShare(deck, host, visual);
    updateShare({ pubId: result.pub_id, url: result.url, publishedAt: new Date().toISOString() });
    return host.mode === "standalone" ? "本地模拟链接" : "已发布";
  }
  async function generate() {
    setConfirmed(false);
    key.current ||= crypto.randomUUID();
    const result = await requestSlideImage(host, { prompt: prompt.trim(), aspectRatio: "16:9", idempotencyKey: key.current });
    key.current = "";
    updateImage(result.image, result.previewUrl, result.billedCU);
    return "配图已生成 · " + result.billedCU + " CU";
  }
  const button = (label: string, operation: () => Promise<string>, disabled = false) =>
    <button className="ui-btn ui-btn-secondary" disabled={busy || disabled} onClick={() => run(operation)}>{label}</button>;
  return <dialog ref={ref} onCancel={e => { if (busy) e.preventDefault(); else close(); }}
    className="ui-pop w-[420px] space-y-4 p-5 text-[var(--chrome-text)] backdrop:bg-black/60">
    <h2 className="text-base font-semibold">{labels[action]}</h2>
    <div className="aspect-video"><Canvas deck={deck} index={deck.slides.indexOf(slide)} /></div>
    <div className="truncate">{deck.title} · {deck.slides.length} 页</div>
    {action === "export" && <div className="flex gap-2">
      {button("导出 .pptx", () => download(false))}
      {button("导出 Markdown (.md)", () => download(true))}
    </div>}
    {action === "share" && <>
      <p>持有链接的人可查看整套演示和备注。</p>
      {deck.share && <input className="ui-input" readOnly value={deck.share.url} />}
      <div className="flex gap-2">
        {button(deck.share ? "更新发布" : "发布", publish)}
        {deck.share && button("复制链接", async () => {
          await navigator.clipboard.writeText(deck.share!.url);
          return "已复制";
        })}
        {deck.share && button("撤销分享", async () => {
          await revokeDeckShare(deck.share!.pubId, host);
          updateShare(undefined);
          return "已撤销";
        })}
      </div>
    </>}
    {action === "image" && <>
      <textarea aria-label="配图描述" className="ui-textarea" disabled={busy} maxLength={600} value={prompt}
        onChange={e => { setPrompt(e.target.value); setConfirmed(false); key.current = ""; }} />
      <p>{price?.model?.displayName ?? "模型未确认"} · 16:9 · 预估 {price?.estimatedCU ?? "未知"} CU · 余额 {price?.remainingCU ?? "未知"} CU</p>
      <label><input type="checkbox" disabled={busy} checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> 确认本次费用</label>
      {button("确认生成", generate, !confirmed || !prompt.trim() || price?.estimatedCU === undefined ||
        price.remainingCU === undefined || price.remainingCU < price.estimatedCU)}
    </>}
    <p role="status">{message}</p>
    <button className="ui-btn ui-btn-secondary" disabled={busy} onClick={close}>关闭</button>
  </dialog>
}
