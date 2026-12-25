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
