import { useState } from "react";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { THEME_TOKENS, type Deck } from "../../engine/schema";
import { SlideRenderer } from "../slides/SlideRenderer";
import { ScaledStage } from "../slides/ScaledStage";
import { pad2 } from "../slides/themeVars";

export interface StageProps { deck: Deck; index: number; go: (index: number) => void }
export function Canvas({ deck, index, padding = 0 }: { deck: Deck; index: number; padding?: number }) {
  return <ScaledStage padding={padding} frameClassName={padding ? "ui-stage-frame" : ""}>
    <SlideRenderer slide={deck.slides[index]} theme={THEME_TOKENS[deck.theme]} ctx={{ index, total: deck.slides.length, deckTitle: deck.title, scenario: deck.scenario, updatedAt: deck.updatedAt }} />
  </ScaledStage>
}
export function Pager({ deck, index, go }: StageProps) {
  return <>
    <button className="ui-btn ui-btn-icon" aria-label="上一页" disabled={!index} onClick={() => go(index - 1)}><ChevronLeft /></button>
    <span className="font-mono tabular-nums">{pad2(index + 1)} / {pad2(deck.slides.length)}</span>
    <button className="ui-btn ui-btn-icon" aria-label="下一页" disabled={index === deck.slides.length - 1} onClick={() => go(index + 1)}><ChevronRight /></button>
  </>
}
export function StageArea(props: StageProps & { present: () => void; notes: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  return <section className="ui-dotgrid flex min-w-0 flex-1 flex-col">
    <div className="min-h-0 flex-1"><Canvas {...props} padding={20} /></div>
    {open && <textarea aria-label="演讲备注" className="ui-textarea mx-auto !w-[90%] resize-none" placeholder="输入本页演讲备注" rows={4} maxLength={1200} value={props.deck.slides[props.index].notes ?? ""} onChange={e => props.notes(e.target.value)} />}
    <div className="ui-pop mx-auto my-3 flex h-10 items-center gap-2 px-2">
      <Pager {...props} /><span className="ui-counter">← →</span>
      <button className="ui-btn ui-btn-ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "收起" : "展开"}备注</button>
      <button className="ui-btn ui-btn-primary" onClick={props.present}><Play />演示 P</button>
    </div></section>
}
