import { expect, it } from "vitest";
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
