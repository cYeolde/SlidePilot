import { codeLanguageLabel, tokenizeCodeLines } from "./codeHighlighter";
import PptxGenJS from "pptxgenjs";
import { THEME_TOKENS, type Deck, type Slide } from "./schema";

export function slideCards(s: Slide): { title: string; body: string; delta?: string; tone?: "good" | "warn" | "bad" | "neutral" }[] {
  const points = (items: string[]) => items.map(item => "•  " + item).join("\n");
  if (s.layout === "comparison" && s.comparison) {
    const c = s.comparison;
    return [
      { title: c.leftTitle, body: points(c.leftPoints) },
      { title: c.rightTitle, body: points(c.rightPoints) }
    ];
  }
  if (s.layout === "timeline") return (s.timeline ?? []).map(t => ({
    title: t.step, body: t.title + "\n" + t.detail
  }));
  if (s.layout === "metrics") return (s.metrics ?? []).map(m => ({
    title: m.label, body: m.value, delta: m.delta, tone: m.tone
  }));
  if (s.layout === "freeform") return (s.elements ?? [])
    .filter(el => el.kind === "text" || el.kind === "card")
    .map(el => ({ title: el.title || (el.kind === "card" ? "卡片" : "文本"), body: el.text ?? "" }))
    .filter(c => c.title || c.body);
  return (s.bullets ?? []).map((body, i) => ({ title: String(i + 1).padStart(2, "0"), body }));
}

export function deckToMarkdown(deck: Deck) {
  const fence = (lang: string, code: string) => {
    const ticks = "`".repeat(Math.max(3, ...Array.from(code.matchAll(/`+/g), m => m[0].length + 1)));
    return [ticks + lang.replace(/[^\w+-]/g, ""), code, ticks].join("\n");
  };
  return ["# " + deck.title, deck.subtitle, ...deck.slides.flatMap(s => [
    "## " + s.title, s.subtitle,
    s.layout === "architecture" && s.mermaid && fence("mermaid", s.mermaid),
    s.layout === "code" && s.code && fence(s.code.language, s.code.snippet),
    ...slideCards(s).map(c => "**" + c.title + "**\n\n" + c.body + ("delta" in c && c.delta ? " " + c.delta : "")),
    s.layout === "metrics" && s.bullets?.join("\n"),
    s.notes && "> " + s.notes.replaceAll("\n", "\n> ")
  ])].filter(Boolean).join("\n\n") + "\n";
}

export async function buildPptxBytes(deck: Deck, assets: {
  mermaidPngs?: Record<string, { dataUrl: string; width: number; height: number }>;
  imageDataUrls?: Record<string, string>;
} = {}) {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.title = deck.title;
  const t = THEME_TOKENS[deck.theme];
  const color = (hex: string) => hex.slice(1);
  for (const s of deck.slides) {
    const page = pptx.addSlide();
    page.background = { color: color(t.bg) };
    page.addNotes(s.notes ?? "");
    const text = (value: string, x: number, y: number, w: number, h: number, fontSize: number,
      ink = t.fg, bold = false, fontFace = "Arial") => {
      page.addText(value, { x, y, w, h, fontSize, color: color(ink), bold, fontFace,
        margin: 0, fit: "shrink", valign: "middle", breakLine: false });
    };
    const panel = (x: number, y: number, w: number, h: number, fill = t.surface) =>
      page.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.12,
        fill: { color: color(fill) }, line: { color: color(t.border), width: 0.7 } });
    if (s.layout === "freeform") {
      for (const el of s.elements ?? []) {
        const x = el.x / 128;
        const y = el.y / 128;
        const w = el.w / 128;
        const h = el.h / 128;
        const rectRadius = Math.min(0.4, el.radius / 128);
        if (el.kind === "shape") {
          page.addShape(pptx.ShapeType.roundRect, {
            x, y, w, h, rectRadius,
            fill: { color: color(el.fill ?? t.surface) },
            line: { color: color(el.borderColor ?? t.border), width: 1 }
          });
        } else if (el.kind === "card") {
          page.addShape(pptx.ShapeType.roundRect, {
            x, y, w, h, rectRadius,
            fill: { color: color(el.fill ?? t.surface) },
            line: { color: color(el.borderColor ?? t.border), width: 0.9 }
          });
          const pad = 0.16;
          if (el.title) {
            page.addText(el.title, {
              x: x + pad, y: y + 0.12, w: Math.max(0.2, w - pad * 2), h: 0.34,
              fontSize: Math.max(10, Math.round(el.fontSize * 0.72)),
              color: color(el.color ?? t.accent), bold: true, align: el.align,
              fontFace: "Arial", margin: 0, fit: "shrink", valign: "top"
            });
          }
          if (el.text) {
            const topOff = el.title ? 0.5 : 0.14;
            page.addText(el.text, {
              x: x + pad, y: y + topOff, w: Math.max(0.2, w - pad * 2), h: Math.max(0.2, h - topOff - 0.12),
              fontSize: Math.max(9, Math.round(el.fontSize * 0.68)),
              color: color(el.color ?? t.fg), bold: el.bold, align: el.align,
              fontFace: "Arial", margin: 0, fit: "shrink", valign: "top"
            });
          }
        } else if (el.kind === "text") {
          if (el.fill) {
            page.addShape(pptx.ShapeType.roundRect, {
              x, y, w, h, rectRadius,
              fill: { color: color(el.fill) },
              line: el.borderColor ? { color: color(el.borderColor), width: 0.7 } : undefined
            });
          }
          page.addText(el.text ?? "", {
            x: x + (el.fill ? 0.1 : 0), y: y + (el.fill ? 0.06 : 0),
            w: Math.max(0.2, w - (el.fill ? 0.2 : 0)), h: Math.max(0.2, h - (el.fill ? 0.12 : 0)),
            fontSize: Math.max(9, Math.round(el.fontSize * 0.72)),
            color: color(el.color ?? t.fg), bold: el.bold, align: el.align,
            fontFace: "Arial", margin: 0, fit: "shrink", valign: "top"
          });
        } else if (el.kind === "image" && el.dataUrl) {
          page.addImage({ data: el.dataUrl, x, y, w, h });
        }
      }
      continue;
    }
    const cover = s.layout === "cover";
    const image = s.image && (assets.imageDataUrls?.[s.id] ?? s.image.dataUrl);
    const width = image ? 7 : 9.2;
    if (image) {
      const [a,b] = s.image!.aspectRatio.split(":").map(Number);
      const h = 2 * b / a;
      page.addImage({ data: image, x: 7.6, y: 2.8 - h / 2, w: 2, h });
    }
    const top = cover ? 1.35 : 0.18;
    text(s.eyebrow || s.layout.toUpperCase(), .4, top, width, .25, 11, t.accent, true);
    text(s.title, .4, top + .3, width, cover ? 1.4 : .65, cover ? 36 : 25, t.fg, true);
    text(s.subtitle ?? "", .4, top + (cover ? 1.8 : .97), width, cover ? .8 : .36, 15, t.muted);
    if (cover) continue;
    const split = s.layout === "architecture" || s.layout === "code";
    const left = split ? width * .61 : 0;
    if (split) {
      const png = s.layout === "architecture" && assets.mermaidPngs?.[s.id];
      panel(.4, 1.65, left, 3.6, png ? t.surface : t.codeBg);
      if (png && png.width > 0 && png.height > 0) {
        const factor = Math.min((left - .3) / png.width, 3.3 / png.height);
        const w = png.width * factor, h = png.height * factor;
        page.addImage({ data: png.dataUrl, x: .4 + (left-w)/2, y: 3.45-h/2, w, h });
      } else if (s.layout === "code" && s.code) {
        const code = s.code;
        const label = codeLanguageLabel(code.language);
        text(code.filename || "untitled", .54, 1.72, left - 1.12, .29, 10, "#A5D8FF", true, "Menlo");
        page.addText(label, {
          x: left - .48, y: 1.74, w: .72, h: .24, margin: 0, align: "center", valign: "middle",
          fontSize: 9, bold: true, color: "E6EDF3", fill: { color: "163547" }, fit: "shrink"
        });
        page.addShape(pptx.ShapeType.line, {
          x: .54, y: 2.08, w: left - .28, h: 0, line: { color: color(t.border), width: .6 }
        });

        const lines = tokenizeCodeLines(code.snippet, code.language);
        const digits = String(lines.length).length;
        const highlighted = new Set(code.highlightLines);
        let longest = 0;
        const runs = lines.flatMap((line, index) => {
          const active = highlighted.has(index + 1);
          const number = String(index + 1).padStart(digits);
          const prefix = (active ? "▎" : " ") + number + " ";
          const width = line.reduce((sum, run) => sum + Array.from(run.text).length, prefix.length);
          longest = Math.max(longest, width);
          const highlight = active ? "163547" : undefined;
          return [
            { text: prefix, options: { color: active ? color(t.accent) : "9AA4B2", highlight } },
            ...line.map(({ text, ...style }, i) => ({
              text, options: { ...style, highlight, breakLine: i === line.length - 1 }
            }))
          ];
        });
        const preferred = lines.length <= 11 ? 10.5 : lines.length <= 15 ? 9.5 : 8.5;
        const fontSize = Math.max(6, Math.min(preferred, (left - .28) * 72 / (.62 * longest),
          2.98 * 72 / (1.25 * lines.length)));
        page.addText(runs, {
          x: .54, y: 2.16, w: left - .28, h: 2.98, valign: "top", fontFace: "Menlo",
          fontSize, lineSpacing: fontSize * 1.22, paraSpaceBefore: 0, paraSpaceAfter: 0,
          margin: 0, fit: "shrink"
        });
      } else if (s.layout === "architecture") {
        text("Mermaid", .6, 1.8, left-.4, .3, 12, "#A5D8FF", true);
        text(s.mermaid ?? "", .6, 2.2, left-.4, 2.85, 12, "#F0F6FC", false, "Consolas");
      }
    }
    const cards = slideCards(s);
    const metrics = s.layout === "metrics";
    const columns = split ? 1 : metrics || s.layout === "comparison" ? cards.length : 2;
    const rows = Math.ceil(cards.length / columns);
    const w = (width - left + .14) / columns;
    const h = (metrics ? 2.5 : 3.74) / rows;
    cards.forEach((card, i) => {
      const x = .4 + left + (split ? .14 : 0) + i % columns * w;
      const y = 1.65 + Math.floor(i / columns) * h;
      panel(x, y, w-.14, h-.14);
      text(card.title, x+.16, y+.08, w-.46, .3, 13, t.accent, true);
      text(card.body, x+.16, y+.4, w-.46, h-(metrics ? 1.1 : .61), metrics ? 28 : 15, t.fg, metrics);
      if ("delta" in card) text(card.delta ?? "", x+.16, y+h-.65, w-.46, .35, 14,
        !card.tone || card.tone === "neutral" ? t.muted : t[card.tone], true);
    });
    if (metrics) text(s.bullets?.join("\n") ?? "", .4, 4.2, width, 1, 15);
  }
  const result = await pptx.write({ outputType: "uint8array" });
  if (!(result instanceof Uint8Array)) throw new Error("PPTX 编码失败");
  return result;
}
