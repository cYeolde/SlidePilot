import { expect, it } from "vitest";
import JSZip from "jszip";
import { SAMPLE_DECKS } from "../../src/engine/sampleDecks";
import { buildPptxBytes, deckToMarkdown } from "../../src/engine/pptxExporter";

it.each(SAMPLE_DECKS)("原生导出 $title", async deck => {
  const dataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const diagrams = deck.slides.filter(s => s.layout === "architecture");
  const mermaidPngs = Object.fromEntries(diagrams.map(s => [s.id, { dataUrl, width: 1, height: 1 }]));
  const bytes = await buildPptxBytes(deck, { mermaidPngs });
  expect([...bytes.slice(0,4)]).toEqual([80,75,3,4]);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  expect(zip.file("ppt/presentation.xml")).toBeTruthy();
  const md = deckToMarkdown(deck);
  for (const [i, slide] of deck.slides.entries()) {
    const xml = await zip.file("ppt/slides/slide" + (i+1) + ".xml")!.async("string");
    expect(xml).toContain("<a:t>");
    expect(zip.file("ppt/notesSlides/notesSlide" + (i+1) + ".xml")).toBeTruthy();
    if (slide.layout === "architecture") {
      expect(xml).toContain("<p:pic>");
      expect(md).toContain(slide.mermaid);
    }
    if (slide.code) expect(md).toContain(slide.code.snippet);
    expect(md).toContain(slide.title);
  }
});

import { tokenizeCodeLines } from "../../src/engine/codeHighlighter";

it("Prism 递归展开模板字符串和跨行注释，保留空行", () => {
  const lines = tokenizeCodeLines('const x = `hello ${fn(42)}`;\n/* a\nb */\n', "tsx");
  expect(lines[0].map(run => run.color)).toEqual(expect.arrayContaining([
    "FF7B72", "A5D6FF", "D2A8FF", "79C0FF"
  ]));
  expect(lines[2][0]).toMatchObject({ italic: true, color: "6E7681" });
  expect(lines[3]).toEqual([{ text: " ", color: "E6EDF3" }]);
});

it("原生文本保留行号、语法色、逐 token 底色和 Mermaid 降级源码", async () => {
  const deck = structuredClone(SAMPLE_DECKS[0]);
  const slide = deck.slides.find(s => s.layout === "code")!;
  const diagram = deck.slides.find(s => s.layout === "architecture")!;
  deck.slides = [slide, diagram];
  slide.code = { language: "ts", snippet: 'const x = "hello";\n\nreturn x;', highlightLines: [1] };
  const zip = await JSZip.loadAsync(await buildPptxBytes(deck), { checkCRC32: true });
  const xml = await zip.file("ppt/slides/slide1.xml")!.async("string");
  expect(xml).toContain("▎1 ");
  expect(xml).toContain("FF7B72");
  expect(xml).toContain("A5D6FF");
  expect(xml.match(/<a:highlight>/g)?.length).toBeGreaterThan(2);
  expect(xml).toContain("163547");
  expect(xml).toContain(" 2 ");
  expect(await zip.file("ppt/slides/slide2.xml")!.async("string")).toContain("Mermaid");
});

it("自由画布按 1:1 坐标导出原生文本、卡片、形状与本地图片", async () => {
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const deck = structuredClone(SAMPLE_DECKS[0]);
  deck.slides = [{
    id: "ff-slide",
    layout: "freeform",
    title: "自由画布测试页",
    notes: "自由画布备注",
    elements: [
      { id: "e1", kind: "text", x: 128, y: 64, w: 640, h: 64, text: "手工自由标题", fontSize: 36, bold: true, align: "left", radius: 8 },
      { id: "e2", kind: "card", x: 128, y: 160, w: 480, h: 200, title: "自由卡片", text: "支持拖拽缩放", fontSize: 20, bold: false, align: "left", radius: 12 },
      { id: "e3", kind: "shape", x: 640, y: 160, w: 200, h: 120, fontSize: 18, bold: false, align: "left", radius: 14, fill: "#161B22", borderColor: "#58A6FF" },
      { id: "e4", kind: "image", x: 640, y: 300, w: 320, h: 180, dataUrl: png, alt: "本地图", fontSize: 18, bold: false, align: "left", radius: 10 }
    ]
  }];
  const zip = await JSZip.loadAsync(await buildPptxBytes(deck), { checkCRC32: true });
  const xml = await zip.file("ppt/slides/slide1.xml")!.async("string");
  expect(xml).toContain("手工自由标题");
  expect(xml).toContain("自由卡片");
  expect(xml).toContain("支持拖拽缩放");
  expect(xml).toContain("<p:pic>");
  expect(deckToMarkdown(deck)).toContain("手工自由标题");
});
