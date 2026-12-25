import {
  createEmptySlide,
  slideToFreeformElements,
  type Deck,
  type Slide,
  type SlideLayout,
  type ThemeId
} from "../engine/schema";

/**
 * Pure, synchronous deck mutations used by the Phase 1 workbench.
 * Kept React-free so Phase 2 can lift them into engine/workflow (APS debounce,
 * undo stacks) without touching components.
 */

export const MAX_SLIDES = 20;

let idSeq = 0;
export function newSlideId(): string {
  idSeq += 1;
  return `s-${Date.now().toString(36)}-${idSeq.toString(36)}`;
}

export type DeckAction =
  | { type: "setTheme"; theme: ThemeId }
  | { type: "setTitle"; title: string }
  | { type: "patchSlide"; id: string; patch: Partial<Slide> }
  | { type: "replaceSlide"; id: string; slide: Slide }
  | { type: "changeLayout"; id: string; layout: SlideLayout }
  | { type: "move"; id: string; delta: -1 | 1 }
  | { type: "duplicate"; id: string }
  | { type: "remove"; id: string }
  | { type: "insert"; afterIndex: number; layout: SlideLayout };

function touch(deck: Deck, slides: Slide[] = deck.slides, extra: Partial<Deck> = {}): Deck {
  return { ...deck, ...extra, slides, updatedAt: new Date().toISOString() };
}

/** Switching layout keeps everything the user wrote and fills layout-specific gaps. */
export function morphSlide(slide: Slide, layout: SlideLayout): Slide {
  if (slide.layout === layout) return slide;
  const blank = createEmptySlide(layout, slide.id);
  const elements =
    layout === "freeform"
      ? (slide.elements && slide.elements.length > 0 ? slide.elements : slideToFreeformElements(slide))
      : slide.elements;
  return {
    ...blank,
    ...slide,
    layout,
    eyebrow: slide.eyebrow || blank.eyebrow,
    subtitle: slide.subtitle ?? blank.subtitle,
    bullets: slide.bullets && slide.bullets.length > 0 ? slide.bullets : blank.bullets,
    mermaid: slide.mermaid ?? blank.mermaid,
    code: slide.code ?? blank.code,
    metrics: slide.metrics ?? blank.metrics,
    comparison: slide.comparison ?? blank.comparison,
    timeline: slide.timeline ?? blank.timeline,
    elements
  };
}

export function applyDeckAction(deck: Deck, action: DeckAction): Deck {
  const slides = deck.slides;
  const at = (id: string) => slides.findIndex((s) => s.id === id);

  switch (action.type) {
    case "setTheme":
      return deck.theme === action.theme ? deck : touch(deck, slides, { theme: action.theme });
    case "setTitle":
      return touch(deck, slides, { title: action.title });
    case "patchSlide": {
      const i = at(action.id);
      if (i < 0) return deck;
      const next = slides.slice();
      next[i] = { ...slides[i], ...action.patch };
      return touch(deck, next);
    }
    case "replaceSlide": {
      const i = at(action.id);
      if (i < 0) return deck;
      const next = slides.slice();
      next[i] = { ...action.slide, id: action.id };
      return touch(deck, next);
    }
    case "changeLayout": {
      const i = at(action.id);
      if (i < 0) return deck;
      const next = slides.slice();
      next[i] = morphSlide(slides[i], action.layout);
      return touch(deck, next);
    }
    case "move": {
      const i = at(action.id);
      const j = i + action.delta;
      if (i < 0 || j < 0 || j >= slides.length) return deck;
      const next = slides.slice();
      [next[i], next[j]] = [next[j], next[i]];
      return touch(deck, next);
    }
    case "duplicate": {
      const i = at(action.id);
      if (i < 0 || slides.length >= MAX_SLIDES) return deck;
      const copy: Slide = { ...structuredClone(slides[i]), id: newSlideId() };
      const next = slides.slice();
      next.splice(i + 1, 0, copy);
      return touch(deck, next);
    }
    case "remove": {
      if (slides.length <= 1) return deck;
      return touch(deck, slides.filter((s) => s.id !== action.id));
    }
    case "insert": {
      if (slides.length >= MAX_SLIDES) return deck;
      const next = slides.slice();
      const pos = Math.min(Math.max(action.afterIndex + 1, 0), slides.length);
      next.splice(pos, 0, createEmptySlide(action.layout, newSlideId()));
      return touch(deck, next);
    }
  }
}
