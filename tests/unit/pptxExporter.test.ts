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
