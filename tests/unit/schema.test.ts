import { describe, expect, it } from "vitest";
import {
  DeckSchema,
  LAYOUT_META,
  SCENARIO_META,
  SlideLayoutSchema,
  THEME_TOKENS,
  ThemeIdSchema,
  createEmptySlide,
  deckToMeta,
  sanitizeSlide,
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

  it("covers all 7 slide layouts across sample decks", () => {
    const allLayouts = new Set<SlideLayout>();
    for (const deck of SAMPLE_DECKS) {
      for (const slide of deck.slides) {
        allLayouts.add(slide.layout);
      }
    }
    for (const layout of SlideLayoutSchema.options) {
      expect(allLayouts.has(layout)).toBe(true);
      expect(LAYOUT_META[layout].label.length).toBeGreaterThan(0);
    }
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
