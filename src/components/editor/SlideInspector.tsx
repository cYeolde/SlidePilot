import { useState } from "react";
import type { Slide, SlideMetric, SlideTimelineStep } from "../../engine/schema";
import type { DeckAction } from "../../app/deckActions";
import { LayoutIcon } from "./LayoutIcon";
import { LAYOUT_META, SlideLayoutSchema, type SlideLayout } from "../../engine/schema";
export function LayoutPicker({ active, pick }: { active?: SlideLayout; pick: (layout: SlideLayout) => void }) {
  return <div className="grid grid-cols-3 gap-1">{SlideLayoutSchema.options.map(layout => <button key={layout} className={"ui-btn ui-btn-sm " + (layout === active ? "ui-btn-primary" : "ui-btn-secondary")} onClick={() => pick(layout)}><LayoutIcon layout={layout} />{LAYOUT_META[layout].label}</button>)}</div>
}


function field(label: string, value: string | undefined, maxLength: number, change: (v: string) => void, rows = 0, code = false) {
  const props = { value: value ?? "", maxLength, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change(e.target.value) };
  return <label className="block"><span className="ui-label">{label}</span>
    {rows ? <textarea className={"ui-textarea " + (code ? "is-code" : "")} rows={rows} {...props} /> : <input className="ui-input" {...props} />}</label>
}
function Rows<T>({ items, min = 1, max = 6, blank, update, render }: { items: T[]; min?: number; max?: number; blank: T; update: (list: T[]) => void; render: (item: T, edit: (next: T) => void, i: number) => React.ReactNode }) {
  return <div className="space-y-2">
    {items.map((item, i) => <div key={i} className="flex items-start gap-1">
      <div className="min-w-0 flex-1 space-y-1">{render(item, next => update(items.map((v, j) => j === i ? next : v)), i)}</div>
      <button className="ui-btn ui-btn-icon mt-5" aria-label="删除条目" disabled={items.length <= min} onClick={() => update(items.filter((_, j) => j !== i))}>×</button>
    </div>)}
    <button className="ui-btn ui-btn-secondary ui-btn-sm" disabled={items.length >= max} onClick={() => update([...items, blank])}>+ 添加条目</button>
  </div>
}
function Highlights({ lines, change }: { lines: number[]; change: (lines: number[]) => void }) {
  const [text, setText] = useState(lines.join(","));
  return field("高亮行号 · 3,8,9", text, 100, value => {
    setText(value);
    change([...new Set(value.split(/[,，\s]+/).map(Number).filter(n => Number.isSafeInteger(n) && n > 0))].slice(0, 12));
  })
}
export function SlideInspector({ slide: s, dispatch, image }: { slide: Slide; dispatch: (action: DeckAction) => void; image: () => void }) {
  const patch = (patch: Partial<Slide>) => dispatch({ type: "patchSlide", id: s.id, patch });
  const code = s.code ?? { language: "typescript", snippet: "" };
  const comparison = s.comparison ?? { leftTitle: "", rightTitle: "", leftPoints: [], rightPoints: [] };
  const points = (items: string[], update: (items: string[]) => void, limit = 160) => <Rows items={items} update={update} blank="" min={limit === 160 ? 0 : 1} render={(v, edit, i) => field("要点 " + (i + 1), v, limit, edit, 2)} />;
  return <div className="space-y-3 pb-4">
    <LayoutPicker active={s.layout} pick={layout => dispatch({ type: "changeLayout", id: s.id, layout })} />
    {field("Eyebrow", s.eyebrow, 48, eyebrow => patch({ eyebrow }))}
    {field("标题", s.title, 80, title => patch({ title }))}
    {field("副标题", s.subtitle, 180, subtitle => patch({ subtitle }), 2)}
    {s.layout === "architecture" && field("Mermaid", s.mermaid, 3000, mermaid => patch({ mermaid }), 8, true)}
    {s.layout === "code" && <>
      {field("语言", code.language, 32, language => patch({ code: { ...code, language } }))}
      {field("文件名", code.filename, 120, filename => patch({ code: { ...code, filename } }))}
      {field("代码", code.snippet, 4000, snippet => patch({ code: { ...code, snippet } }), 10, true)}
      <Highlights lines={code.highlightLines ?? []} change={highlightLines => patch({ code: { ...code, highlightLines } })} />
    </>}
    {["bullets", "architecture", "code"].includes(s.layout) && points(s.bullets ?? [], bullets => patch({ bullets }))}
    {s.layout === "metrics" && <Rows<SlideMetric> items={s.metrics ?? []} min={2} max={4} blank={{ label: "", value: "", tone: "neutral" }} update={metrics => patch({ metrics })} render={(m, edit) => <>
      {field("指标", m.label, 48, label => edit({ ...m, label }))}
      {field("数值", m.value, 24, value => edit({ ...m, value }))}
      {field("变化", m.delta, 36, delta => edit({ ...m, delta }))}
      <select aria-label="色调" className="ui-select" value={m.tone} onChange={e => edit({ ...m, tone: e.target.value as SlideMetric["tone"] })}>{["neutral", "good", "warn", "bad"].map(t => <option key={t}>{t}</option>)}</select>
    </>} />}
    {s.layout === "comparison" && (["left", "right"] as const).map(side => <section key={side}>
      {field(side === "left" ? "左侧标题" : "右侧标题", comparison[side + "Title" as "leftTitle" | "rightTitle"], 48, v => patch({ comparison: { ...comparison, [side + "Title"]: v } }))}
      {points(comparison[side + "Points" as "leftPoints" | "rightPoints"], v => patch({ comparison: { ...comparison, [side + "Points"]: v } }), 120)}
    </section>)}
    {s.layout === "timeline" && <Rows<SlideTimelineStep> items={s.timeline ?? []} blank={{ step: "", title: "", detail: "" }} update={timeline => patch({ timeline })} render={(m, edit) => <>
      {field("阶段", m.step, 24, step => edit({ ...m, step }))}
      {field("标题", m.title, 48, title => edit({ ...m, title }))}
      {field("详情", m.detail, 140, detail => edit({ ...m, detail }), 2)}
    </>} />}
    {field("演讲备注", s.notes, 1200, notes => patch({ notes }), 4)}
    {s.image && <div className="space-y-1">
      <p className="break-words">{s.image.caption || s.image.prompt}</p>
      <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => patch({ image: undefined })}>清除配图</button>
    </div>}
    <button className="ui-btn ui-btn-secondary" onClick={image}>可选 AI 配图</button>
  </div>
}
