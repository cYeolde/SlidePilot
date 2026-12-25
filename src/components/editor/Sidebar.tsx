import { useState } from "react";
import { ArrowUp, ArrowDown, Copy, Trash2, Send } from "lucide-react";

import { MAX_SLIDES, type DeckAction } from "../../app/deckActions";
import { pad2 } from "../slides/themeVars";
import type { StageProps } from "../chrome/StageArea";
import { LayoutIcon } from "./LayoutIcon";
import { SlideInspector, LayoutPicker } from "./SlideInspector";

function Refine({ send, busy, undo }: { send: (text: string) => void; busy: boolean; undo?: () => void }) {
  const [text, setText] = useState("");
  return <form className="space-y-2 border-t border-[var(--chrome-border)] p-3" onSubmit={e => { e.preventDefault(); if (text.trim()) send(text.trim()) }}>
    <div className="flex flex-wrap gap-1">{["精简为要点", "转为 Mermaid 图", "补充代码示例", "生成演说备注"].map(label => <button key={label} type="button" className="ui-chip" onClick={() => setText(label)}>{label}</button>)}</div>
    <div className="flex gap-2"><input className="ui-input min-w-0" placeholder="单页 AI 微调指令" value={text} onChange={e => setText(e.target.value)} /><button aria-label="发送" className="ui-btn ui-btn-primary" disabled={busy || !text.trim()}>{busy ? "微调中…" : <Send />}</button></div>
    {undo && <button type="button" disabled={busy} className="ui-btn ui-btn-secondary" onClick={undo}>撤销微调 (Undo)</button>}
  </form>
}
export function Sidebar({ deck, index, go, dispatch, refine, image, busy, undo, selectedElementId, onSelectElement }: StageProps & {
  busy: boolean;
  undo?: () => void;
  dispatch: (action: DeckAction) => void;
  refine: (text: string) => void;
  image: () => void;
  selectedElementId?: string;
  onSelectElement?: (id?: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const slide = deck.slides[index];
  const full = deck.slides.length >= MAX_SLIDES;
  return <aside className="flex w-[320px] shrink-0 flex-col border-r border-[var(--chrome-border)] bg-[var(--chrome-surface)] lg:w-[352px]">
    <div className="ui-seg m-3"><button className="flex-1" aria-selected={!editing} onClick={() => setEditing(false)}>大纲 (Slides)</button><button className="flex-1" aria-selected={editing} onClick={() => setEditing(true)}>编辑 (Inspector)</button></div>
    <div className="ui-scroll min-h-0 flex-1 overflow-y-auto px-3">
      {editing ? <SlideInspector key={slide.id} slide={slide} dispatch={dispatch} image={image} selectedElementId={selectedElementId} onSelectElement={onSelectElement} /> : deck.slides.map(({ id, title, layout }, i) => <div key={id} className={"mb-1 flex items-center rounded-md p-1 " + (i === index ? "bg-[var(--chrome-active)]" : "hover:bg-[var(--chrome-hover)]")}>
        <button className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left" onClick={() => go(i)}><span className="ui-counter">{pad2(i + 1)}</span><LayoutIcon className="h-4 w-4 shrink-0" layout={layout} /><span className="truncate">{title || "未命名幻灯片"}</span></button>
        {([
          ["上移", ArrowUp, !i, { type: "move", id, delta: -1 }],
          ["下移", ArrowDown, i === deck.slides.length - 1, { type: "move", id, delta: 1 }],
          ["复制", Copy, full, { type: "duplicate", id }],
          ["删除", Trash2, deck.slides.length === 1, { type: "remove", id }]
        ] as const).map(([label, Icon, disabled, action]) => <button key={label} title={label} aria-label={label} disabled={disabled} className="ui-btn ui-btn-icon ui-btn-sm" onClick={() => dispatch(action)}><Icon /></button>)}
      </div>)}
    </div>
    {editing ? <Refine key={slide.id} send={refine} busy={busy} undo={undo} /> : <div className="relative p-3">
      {adding && !full && <div className="ui-pop absolute inset-x-3 bottom-full p-2"><LayoutPicker pick={layout => { dispatch({ type: "insert", afterIndex: index, layout }); setAdding(false) }} /></div>}
      <button className="ui-btn ui-btn-secondary w-full" disabled={full} onClick={() => setAdding(!adding)}>{full ? "已达页数上限" : adding ? "收起版式" : "+ 添加幻灯片"}</button>
    </div>}
  </aside>
}
