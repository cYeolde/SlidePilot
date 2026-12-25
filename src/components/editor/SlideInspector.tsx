import { useRef, useState } from "react";
import { ImagePlus, Sparkles } from "lucide-react";
import {
  LAYOUT_META,
  SlideLayoutSchema,
  type FreeformElement,
  type Slide,
  type SlideLayout,
  type SlideMetric,
  type SlideTimelineStep
} from "../../engine/schema";
import type { DeckAction } from "../../app/deckActions";
import { readLocalImageFile } from "../slides/localImage";
import { useToast } from "../chrome/Toast";
import { LayoutIcon } from "./LayoutIcon";

export function LayoutPicker({ active, pick }: { active?: SlideLayout; pick: (layout: SlideLayout) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1">
      {SlideLayoutSchema.options.map(layout => (
        <button
          key={layout}
          type="button"
          className={"ui-btn ui-btn-sm justify-start " + (layout === active ? "ui-btn-primary" : "ui-btn-secondary")}
          onClick={() => pick(layout)}
        >
          <LayoutIcon layout={layout} />{LAYOUT_META[layout].label}
        </button>
      ))}
    </div>
  );
}

function field(label: string, value: string | undefined, maxLength: number, change: (v: string) => void, rows = 0, code = false) {
  const props = {
    value: value ?? "",
    maxLength,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change(e.target.value)
  };
  return (
    <label className="block">
      <span className="ui-label">{label}</span>
      {rows ? <textarea className={"ui-textarea " + (code ? "is-code" : "")} rows={rows} {...props} /> : <input className="ui-input" {...props} />}
    </label>
  );
}

function Rows<T>({ items, min = 1, max = 6, blank, update, render }: {
  items: T[];
  min?: number;
  max?: number;
  blank: T;
  update: (list: T[]) => void;
  render: (item: T, edit: (next: T) => void, i: number) => React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex items-start gap-1">
          <div className="min-w-0 flex-1 space-y-1">{render(item, next => update(items.map((v, j) => (j === i ? next : v))), i)}</div>
          <button type="button" className="ui-btn ui-btn-icon mt-5" aria-label="删除条目" disabled={items.length <= min} onClick={() => update(items.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" disabled={items.length >= max} onClick={() => update([...items, blank])}>+ 添加条目</button>
    </div>
  );
}

function Highlights({ lines, change }: { lines: number[]; change: (lines: number[]) => void }) {
  const [text, setText] = useState(lines.join(","));
  return field("高亮行号 · 3,8,9", text, 100, value => {
    setText(value);
    change([...new Set(value.split(/[,，\s]+/).map(Number).filter(n => Number.isSafeInteger(n) && n > 0))].slice(0, 12));
  });
}

const KIND_LABELS: Record<FreeformElement["kind"], string> = {
  text: "文本",
  card: "卡片",
  shape: "形状",
  image: "图片"
};

function FreeformInspector({
  elements,
  selectedId,
  onSelect,
  onChange
}: {
  elements: FreeformElement[];
  selectedId?: string;
  onSelect: (id?: string) => void;
  onChange: (next: FreeformElement[]) => void;
}) {
  const selected = elements.find(el => el.id === selectedId);
  const patchEl = (patch: Partial<FreeformElement>) => {
    if (!selected) return;
    onChange(elements.map(el => (el.id === selected.id ? { ...el, ...patch } : el)));
  };
  const num = (label: string, value: number, min: number, max: number, set: (v: number) => void) => (
    <label className="block">
      <span className="ui-label">{label}</span>
      <input
        type="number"
        className="ui-input font-mono"
        min={min}
        max={max}
        value={Math.round(value)}
        onChange={e => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) set(Math.max(min, Math.min(max, Math.round(n))));
        }}
      />
    </label>
  );

  return (
    <div className="space-y-3">
      <div>
        <span className="ui-label">画布图层 ({elements.length})</span>
        <div className="space-y-1">
          {elements.length === 0 && <p className="text-xs text-[var(--chrome-text-muted)]">暂无元素，点击画布上方工具栏添加。</p>}
          {elements.map((el, idx) => (
            <button
              key={el.id}
              type="button"
              onClick={() => onSelect(el.id)}
              className={
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs " +
                (el.id === selectedId ? "bg-[var(--chrome-active)] text-[var(--chrome-text)]" : "bg-white/[0.02] text-[var(--chrome-text-muted)] hover:bg-[var(--chrome-hover)]")
              }
            >
              <span className="font-mono text-[10px]">{String(idx + 1).padStart(2, "0")}</span>
              <span className="rounded border border-[var(--chrome-border)] px-1 text-[10px]">{KIND_LABELS[el.kind]}</span>
              <span className="min-w-0 flex-1 truncate">{el.title || el.text || el.alt || KIND_LABELS[el.kind]}</span>
            </button>
          ))}
        </div>
      </div>

      {selected && (
        <div className="space-y-2.5 rounded-lg border border-[var(--chrome-border)] bg-white/[0.02] p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">编辑{KIND_LABELS[selected.kind]}</span>
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-sm text-xs"
              onClick={() => {
                onChange(elements.filter(el => el.id !== selected.id));
                onSelect(undefined);
              }}
            >
              删除
            </button>
          </div>

          {selected.kind === "card" && field("卡片标题", selected.title, 120, title => patchEl({ title }))}
          {(selected.kind === "text" || selected.kind === "card") && field("内容", selected.text, 2000, text => patchEl({ text }), 4)}
          {selected.kind === "image" && field("图片说明", selected.alt, 120, alt => patchEl({ alt }))}

          <div className="grid grid-cols-2 gap-2">
            {num("X", selected.x, 0, 1240, x => patchEl({ x }))}
            {num("Y", selected.y, 0, 680, y => patchEl({ y }))}
            {num("宽 W", selected.w, 40, 1280, w => patchEl({ w }))}
            {num("高 H", selected.h, 28, 720, h => patchEl({ h }))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(selected.kind === "text" || selected.kind === "card") && num("字号", selected.fontSize, 12, 96, fontSize => patchEl({ fontSize }))}
            {num("圆角", selected.radius, 0, 48, radius => patchEl({ radius }))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="ui-label">文字色</span>
              <input type="color" className="h-7 w-full cursor-pointer rounded border border-[var(--chrome-border)] bg-transparent"
                value={selected.color ?? "#F0F6FC"} onChange={e => patchEl({ color: e.target.value })} />
            </label>
            <label className="block">
              <span className="ui-label">背景色</span>
              <input type="color" className="h-7 w-full cursor-pointer rounded border border-[var(--chrome-border)] bg-transparent"
                value={selected.fill ?? "#161B22"} onChange={e => patchEl({ fill: e.target.value })} />
            </label>
            <label className="block">
              <span className="ui-label">边框色</span>
              <input type="color" className="h-7 w-full cursor-pointer rounded border border-[var(--chrome-border)] bg-transparent"
                value={selected.borderColor ?? "#2B3340"} onChange={e => patchEl({ borderColor: e.target.value })} />
            </label>
          </div>
          {(selected.color || selected.fill || selected.borderColor) && (
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-sm text-xs"
              onClick={() => patchEl({ color: undefined, fill: undefined, borderColor: undefined })}
            >
              重置为主题默认色
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function SlideInspector({ slide: s, dispatch, image, selectedElementId, onSelectElement }: {
  slide: Slide;
  dispatch: (action: DeckAction) => void;
  image: () => void;
  selectedElementId?: string;
  onSelectElement?: (id?: string) => void;
}) {
  const localImgRef = useRef<HTMLInputElement>(null);
  const notify = useToast();
  const patch = (patch: Partial<Slide>) => dispatch({ type: "patchSlide", id: s.id, patch });
  const code = s.code ?? { language: "typescript", snippet: "" };
  const comparison = s.comparison ?? { leftTitle: "", rightTitle: "", leftPoints: [], rightPoints: [] };
  const points = (items: string[], update: (items: string[]) => void, limit = 160) => (
    <Rows items={items} update={update} blank="" min={limit === 160 ? 0 : 1} render={(v, edit, i) => field("要点 " + (i + 1), v, limit, edit, 2)} />
  );

  async function onUploadSlideImage(file: File) {
    try {
      const asset = await readLocalImageFile(file);
      patch({
        image: {
          dataUrl: asset.dataUrl,
          prompt: `本地图片：${file.name.slice(0, 100)}`,
          caption: file.name.replace(/\.[^.]+$/, "").slice(0, 120),
          aspectRatio: asset.aspectRatio
        }
      });
      notify("已插入本地图片（0 CU）");
    } catch (error) {
      notify(error instanceof Error ? error.message : "图片导入失败", { tone: "warn" });
    } finally {
      if (localImgRef.current) localImgRef.current.value = "";
    }
  }

  return (
    <div className="space-y-3 pb-4">
      <LayoutPicker active={s.layout} pick={layout => dispatch({ type: "changeLayout", id: s.id, layout })} />

      {s.layout === "freeform" ? (
        <>
          {field("大纲页标题（用于目录与导航）", s.title, 80, title => patch({ title }))}
          <FreeformInspector
            elements={s.elements ?? []}
            selectedId={selectedElementId}
            onSelect={id => onSelectElement?.(id)}
            onChange={elements => patch({ elements })}
          />
          {field("演讲备注", s.notes, 1200, notes => patch({ notes }), 4)}
        </>
      ) : (
        <>
          {field("Eyebrow", s.eyebrow, 48, eyebrow => patch({ eyebrow }))}
          {field("标题", s.title, 80, title => patch({ title }))}
          {field("副标题", s.subtitle, 180, subtitle => patch({ subtitle }), 2)}
          {s.layout === "architecture" && field("Mermaid", s.mermaid, 3000, mermaid => patch({ mermaid }), 8, true)}
          {s.layout === "code" && (
            <>
              {field("语言", code.language, 32, language => patch({ code: { ...code, language } }))}
              {field("文件名", code.filename, 120, filename => patch({ code: { ...code, filename } }))}
              {field("代码", code.snippet, 4000, snippet => patch({ code: { ...code, snippet } }), 10, true)}
              <Highlights lines={code.highlightLines ?? []} change={highlightLines => patch({ code: { ...code, highlightLines } })} />
            </>
          )}
          {["bullets", "architecture", "code"].includes(s.layout) && points(s.bullets ?? [], bullets => patch({ bullets }))}
          {s.layout === "metrics" && (
            <Rows<SlideMetric>
              items={s.metrics ?? []}
              min={2}
              max={4}
              blank={{ label: "", value: "", tone: "neutral" }}
              update={metrics => patch({ metrics })}
              render={(m, edit) => (
                <>
                  {field("指标", m.label, 48, label => edit({ ...m, label }))}
                  {field("数值", m.value, 24, value => edit({ ...m, value }))}
                  {field("变化", m.delta, 36, delta => edit({ ...m, delta }))}
                  <select aria-label="色调" className="ui-select" value={m.tone} onChange={e => edit({ ...m, tone: e.target.value as SlideMetric["tone"] })}>
                    {["neutral", "good", "warn", "bad"].map(t => <option key={t}>{t}</option>)}
                  </select>
                </>
              )}
            />
          )}
          {s.layout === "comparison" && (["left", "right"] as const).map(side => (
            <section key={side}>
              {field(side === "left" ? "左侧标题" : "右侧标题", comparison[(side + "Title") as "leftTitle" | "rightTitle"], 48, v => patch({ comparison: { ...comparison, [side + "Title"]: v } }))}
              {points(comparison[(side + "Points") as "leftPoints" | "rightPoints"], v => patch({ comparison: { ...comparison, [side + "Points"]: v } }), 120)}
            </section>
          ))}
          {s.layout === "timeline" && (
            <Rows<SlideTimelineStep>
              items={s.timeline ?? []}
              blank={{ step: "", title: "", detail: "" }}
              update={timeline => patch({ timeline })}
              render={(m, edit) => (
                <>
                  {field("阶段", m.step, 24, step => edit({ ...m, step }))}
                  {field("标题", m.title, 48, title => edit({ ...m, title }))}
                  {field("详情", m.detail, 140, detail => edit({ ...m, detail }), 2)}
                </>
              )}
            />
          )}
          {field("演讲备注", s.notes, 1200, notes => patch({ notes }), 4)}

          <input
            ref={localImgRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            aria-label="上传本页本地图片"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) void onUploadSlideImage(f);
            }}
          />
          {s.image && (
            <div className="space-y-1 rounded-md border border-[var(--chrome-border)] bg-white/[0.02] p-2">
              <p className="break-words text-xs">{s.image.caption || s.image.prompt}</p>
              <button type="button" className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => patch({ image: undefined })}>清除配图</button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => localImgRef.current?.click()}>
              <ImagePlus />上传本地图片 (0 CU)
            </button>
            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={image}>
              <Sparkles />可选 AI 配图
            </button>
          </div>
        </>
      )}
    </div>
  );
}
