import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, vi, expect, it } from "vitest";
import { SAMPLE_DECKS } from "../../src/engine/sampleDecks";
import { buildShareHtml } from "../../src/engine/shareBuilder";

it.each(SAMPLE_DECKS)("自包含 $title", deck => {
  const html = buildShareHtml(deck);
  expect(html.match(/<section /g)).toHaveLength(deck.slides.length);
  expect(html).not.toMatch(/https?:\/\/|<script src|<link /);
  expect(html).toContain("connect-src 'none'");
});
it("转义标题、备注、代码和图表载荷", () => {
  const deck = structuredClone(SAMPLE_DECKS[0]);
  const payload = '</script><script>alert("XSS")</script>';
  deck.title = payload;
  for (const s of deck.slides) {
    s.notes = payload;
    if (s.code) s.code.snippet = payload;
  }
  const html = buildShareHtml(deck, { mermaidSvgs: Object.fromEntries(deck.slides.map(s => [s.id, payload])) });
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain(payload);
  expect(html.match(/<script>/g)).toHaveLength(1);
});

import { renderDeckVisualAssets } from "../../src/components/slides/svgToPng";
import { MermaidDiagram, OnFixMermaid } from "../../src/components/slides/MermaidDiagram";
import { THEME_TOKENS } from "../../src/engine/schema";

vi.mock("../../src/components/slides/mermaidRenderer", () => ({
  getCachedMermaid: () => ({ ok: false, error: "syntax" }),
  renderMermaid: async () => ({ ok: false, error: "syntax" })
}));

afterEach(() => vi.unstubAllGlobals());

it("错误卡片仅在提供修复回调时显示按钮，渲染不触发微调", () => {
  const fix = vi.fn();
  const diagram = createElement(MermaidDiagram, { code: "bad", theme: THEME_TOKENS.obsidian });
  expect(renderToStaticMarkup(diagram)).not.toContain("用 AI 修复语法");
  const html = renderToStaticMarkup(createElement(OnFixMermaid.Provider, { value: fix }, diagram));
  expect(html).toContain("用 AI 修复语法");
  expect(html).not.toContain("Phase 2");
  expect(fix).not.toHaveBeenCalled();
});

it("分享保留内联图，转换 HTTPS 配图并跳过跨域失败", async () => {
  const deck = structuredClone(SAMPLE_DECKS[0]);
  deck.slides = deck.slides.slice(0, 3);
  const [inline, remote, blocked] = deck.slides;
  for (const slide of deck.slides) {
    slide.image = { r2Key: slide.id, prompt: "图", aspectRatio: "16:9" };
  }
  const fetch = vi.fn().mockResolvedValueOnce(new Response(new Blob(["x"], { type: "image/png" })))
    .mockRejectedValueOnce(new TypeError("CORS"));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("FileReader", class {
    result = "";
    onload?: () => void;
    async readAsDataURL(blob: Blob) {
      this.result = "data:" + blob.type + ";base64," + btoa(await blob.text());
      this.onload?.();
    }
  });
  const data = "data:image/gif;base64,AA==";
  const assets = await renderDeckVisualAssets(deck, {
    [inline.id]: data, [remote.id]: "https://mock.invalid/ok", [blocked.id]: "https://mock.invalid/error"
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(assets.imageUrls[inline.id]).toBe(data);
  expect(assets.imageUrls[blocked.id]).toBeUndefined();
  const html = buildShareHtml(deck, assets);
  expect(html).toContain(data);
  expect(html).toContain("data:image/png;base64,eA==");
  expect(html).not.toContain("mock.invalid");
});

it("代码页逐 token 转义脚本并保留颜色、行号和行高亮", () => {
  const deck = structuredClone(SAMPLE_DECKS[0]);
  const slide = deck.slides.find(s => s.layout === "code")!;
  slide.code = { language: "js", snippet: 'const x = "<script>alert(1)</script>";', highlightLines: [1] };
  const html = buildShareHtml(deck);
  expect(html).toContain('<mark><span class="ln">1 </span>');
  expect(html).toContain('style="color:#FF7B72">const');
  expect(html).toContain('style="color:#A5D6FF">&quot;&lt;script&gt;');
  expect(html).not.toContain("<script>alert");
});

it("自由画布公开分享输出百分比定位元素、本地图片并转义脚本", () => {
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const deck = structuredClone(SAMPLE_DECKS[0]);
  deck.slides = [{
    id: "ff-share",
    layout: "freeform",
    title: "自由页",
    elements: [
      { id: "t1", kind: "text", x: 128, y: 72, w: 640, h: 72, text: "<b>自由标题</b>", fontSize: 36, bold: true, align: "center", radius: 8 },
      { id: "i1", kind: "image", x: 640, y: 216, w: 320, h: 180, dataUrl: png, alt: "截图", fontSize: 18, bold: false, align: "left", radius: 12 }
    ]
  }];
  const html = buildShareHtml(deck);
  expect(html).toContain('class="ff-stage"');
  expect(html).toContain("left:10.000%;top:10.000%");
  expect(html).toContain("&lt;b&gt;自由标题&lt;/b&gt;");
  expect(html).toContain(png);
});
