import type { CSSProperties } from "react";
import type { ThemeTokens } from "../../engine/schema";

/** Design resolution of every slide (16:9). Mirrors PPTX 10 × 5.625in @128px/in. */
export const SLIDE_W = 1280;
export const SLIDE_H = 720;

/**
 * Converts engine ThemeTokens into the `--s-*` custom properties consumed by
 * slides.css. Applied inline on the slide root so THEME_TOKENS stays the single
 * source of truth (themes.css carries an identical static fallback).
 */
export function themeVars(t: ThemeTokens): CSSProperties {
  return {
    "--s-bg": t.bg,
    "--s-surface": t.surface,
    "--s-surface-alt": t.surfaceAlt,
    "--s-border": t.border,
    "--s-fg": t.fg,
    "--s-muted": t.muted,
    "--s-accent": t.accent,
    "--s-accent-soft": t.accentSoft,
    "--s-code-bg": t.codeBg,
    "--s-good": t.good,
    "--s-warn": t.warn,
    "--s-bad": t.bad
  } as CSSProperties;
}

/** Relative luminance (WCAG) of a #RRGGBB colour; used to pick Prism palettes. */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}
