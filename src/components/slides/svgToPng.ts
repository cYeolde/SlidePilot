import { THEME_TOKENS, type Deck } from "../../engine/schema";
import { svgImage } from "../../engine/shareBuilder";
import { renderMermaid } from "./mermaidRenderer";

async function rasterize(url: string, width?: number, height?: number) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const w = width ?? image.naturalWidth;
  const h = height ?? image.naturalHeight;
  const scale = Math.min(2, 4096 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 不可用");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { dataUrl: canvas.toDataURL("image/png"), width: w, height: h };
}

export async function renderDeckVisualAssets(deck: Deck, urls: Record<string,string> = {}) {
  const mermaidSvgs: Record<string,string> = Object.create(null);
  const mermaidPngs: Record<string,Awaited<ReturnType<typeof rasterize>>> = Object.create(null);
  const imageDataUrls: Record<string,string> = Object.create(null);
  for (const slide of deck.slides) {
    if (slide.layout === "architecture" && slide.mermaid) {
      const result = await renderMermaid(slide.mermaid, THEME_TOKENS[deck.theme]);
      if (result.ok) {
        mermaidSvgs[slide.id] = result.svg;
        try {
          mermaidPngs[slide.id] = await rasterize(svgImage(result.svg), result.width, result.height);
        } catch {
          // PPTX 使用 Mermaid 源码框
        }
      }
    }
  }
  const imageUrls: Record<string, string> = Object.create(null);
  await Promise.all(deck.slides.map(async slide => {
    const url = urls[slide.id] ?? slide.image?.dataUrl;
    if (!slide.image || !url) return;
    try {
      const source = /^https:\/\//i.test(url) ? await readImage(url) : url;
      if (!/^data:image\//i.test(source)) return;
      imageUrls[slide.id] = source;
      imageDataUrls[slide.id] = (await rasterize(source)).dataUrl;
    } catch {
      // 分享保留已读取的图片，PPTX 省略无法栅格化的图片。
    }
  }));
  return { mermaidSvgs, mermaidPngs, imageDataUrls, imageUrls };
}

async function readImage(url: string) {
  const response = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("配图读取失败");
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error("配图读取中止"));
    reader.readAsDataURL(blob);
  });
}
