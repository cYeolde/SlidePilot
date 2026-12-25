import { describe, expect, it } from "vitest";
import {
  DeckSchema,
  LAYOUT_META,
  SCENARIO_META,
  STRUCTURED_LAYOUTS,
  SlideImageSchema,
  SlideLayoutSchema,
  THEME_TOKENS,
  ThemeIdSchema,
  createEmptySlide,
  deckToMeta,
  sanitizeSlide,
  slideToFreeformElements,
  type SlideLayout
} from "../../src/engine/schema";
import { SAMPLE_DECKS, cloneSampleDeck } from "../../src/engine/sampleDecks";

describe("SlidePilot schema & design contracts", () => {
  it("validates all 3 built-in sample decks cleanly", () => {
    expect(SAMPLE_DECKS).toHaveLength(3);
    for (const deck of SAMPLE_DECKS) {
      expect(() => DeckSchema.parse(deck)).not.toThrow();
      expect(deck.slides.length).toBeGreaterThanOrEqual(5);
      for (const slide of deck.slides) {
        expect(slide.notes && slide.notes.length > 0).toBe(true);
      }
    }
  });

  it("covers all 7 structured slide layouts across sample decks and validates freeform", () => {
    const allLayouts = new Set<SlideLayout>();
    for (const deck of SAMPLE_DECKS) {
      for (const slide of deck.slides) {
        allLayouts.add(slide.layout);
      }
    }
    for (const layout of STRUCTURED_LAYOUTS) {
      expect(allLayouts.has(layout)).toBe(true);
    }
    for (const layout of SlideLayoutSchema.options) {
      expect(LAYOUT_META[layout].label.length).toBeGreaterThan(0);
    }
    const freeform = createEmptySlide("freeform", "ff-1");
    expect(freeform.elements?.length).toBeGreaterThan(0);
    const converted = slideToFreeformElements(SAMPLE_DECKS[0].slides[1]);
    expect(converted.length).toBeGreaterThanOrEqual(2);
    // Verify metrics, comparison, timeline, code, and architecture convert cleanly
    for (const layout of ["metrics", "comparison", "timeline", "code", "architecture"] as const) {
      const sample = createEmptySlide(layout, `s-${layout}`);
      const els = slideToFreeformElements(sample, {
        mermaidPng: "data:image/png;base64,iVBORw0KGgo="
      });
      expect(els.length).toBeGreaterThanOrEqual(2);
    }
    expect(SlideImageSchema.parse({
      dataUrl: "data:image/png;base64,iVBORw0KGgo=",
      prompt: "本地截图",
      aspectRatio: "16:9"
    }).dataUrl).toContain("data:image/png");
  });

  it("exposes complete theme tokens for all 5 themes and all 4 scenarios", () => {
    for (const themeId of ThemeIdSchema.options) {
      const token = THEME_TOKENS[themeId];
      expect(token.id).toBe(themeId);
      expect(token.bg).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(token.accent).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
    expect(Object.keys(SCENARIO_META)).toHaveLength(4);
  });

  it("creates valid empty slides for every layout", () => {
    for (const layout of SlideLayoutSchema.options) {
      const slide = createEmptySlide(layout, `slide-${layout}`);
      expect(slide.layout).toBe(layout);
      expect(slide.id).toBe(`slide-${layout}`);
    }
  });

  it("sanitizes malformed LLM slide payloads safely without throwing", () => {
    const sanitized = sanitizeSlide(
      {
        layout: "unknown_weird_layout",
        title: "  Resilient Slide  ",
        bullets: ["a", "", 123, "b", "c", "d", "e", "f", "g"]
      },
      "fallback-id"
    );
    expect(sanitized.id).toBe("fallback-id");
    expect(sanitized.layout).toBe("bullets");
    expect(sanitized.title).toBe("Resilient Slide");
    expect(sanitized.bullets).toHaveLength(6);
  });

  it("clones sample decks with fresh IDs and strips share metadata", () => {
    const cloned = cloneSampleDeck("sample-rfc-order-gateway", "my-copy-1");
    expect(cloned.id).toBe("my-copy-1");
    expect(cloned.share).toBeUndefined();
    const meta = deckToMeta(cloned);
    expect(meta.slideCount).toBe(cloned.slides.length);
  });
});
