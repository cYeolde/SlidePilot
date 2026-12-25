import { useState } from "react";
import { LAYOUT_META, OutlineResponseSchema, SlideLayoutSchema, type Deck, type OutlineItem, type OutlineResponse, type Slide } from "../../engine/schema";
import { newSlideId } from "../../app/deckActions";
import type { SlidePilotWorkflow } from "../../engine/workflow";
import { useToast } from "./Toast";

interface Props {
  initial: OutlineResponse;
  scenario: Deck["scenario"];
  theme: Deck["theme"];
  rawInput: string;
  workflow: SlidePilotWorkflow;
  create: (deck: Deck) => void;
  back: () => void;
}

export function OutlineReview({ initial, scenario, theme, rawInput, workflow, create, back }: Props) {
  const [items, setItems] = useState(initial.outline);
  const [pages, setPages] = useState<Slide[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const notify = useToast();
  const valid = OutlineResponseSchema.safeParse({ ...initial, outline: items }).success;
  function update(i: number, patch: Partial<OutlineItem>) {
    setItems(items.map((item, j) => i === j ? { ...item, ...patch } : item));
  }
  function move(i: number, j: number) {
    const next = items.slice();
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
  }
  function finish(slides: Slide[]) {
    const ordered = items.flatMap(item => slides.filter(slide => slide.id === item.id));
    const now = new Date().toISOString();
    create({ id: newSlideId(), version: 1, title: initial.title, subtitle: initial.subtitle,
      scenario, theme, createdAt: now, updatedAt: now, slides: ordered });
  }
  async function generate() {
    setBusy(true);
    setMessage("");
    const collected = pages.slice();
    try {
      const result = await workflow.generateSlides({
        ...initial, scenario, rawInput, outline: items.filter(item => !pages.some(page => page.id === item.id))
      }, slide => {
        collected.push(slide);
        setPages(collected.slice());
      });
      if (result.cancelled || result.truncated || collected.length < items.length) {
        setMessage(result.cancelled ? "已停止" : result.truncated ? "达到输出上限，内容已截断" : "部分页面缺失");
      } else finish(collected);
    } catch (error) {
      console.error("[SlidePilot] generateSlides failed:", error);
      const detail = error instanceof Error && error.message ? `（${error.message.slice(0, 80)}）` : "";
      setMessage(`生成失败${detail}，请手动重试`);
      notify(`生成失败${detail}`, { tone: "warn" });
    } finally {
      setBusy(false);
    }
  }
  return <main className="ui-scroll h-full overflow-auto p-6">
    <section className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-xl font-semibold">{initial.title}</h1>
      <div className="flex items-center gap-2">
        <span role="status">{pages.length} / {items.length} 页 {message}</span>
        {busy ? <button className="ui-btn ui-btn-secondary" onClick={() => {
          workflow.cancel();
          setMessage("正在停止");
        }}>停止</button> : <>
          <button className="ui-btn ui-btn-secondary" onClick={back}>返回</button>
          {pages.length > 0 && <button className="ui-btn ui-btn-secondary" onClick={() => finish(pages)}>保留已生成页</button>}
          <button className="ui-btn ui-btn-primary" disabled={!valid || pages.length === items.length} onClick={generate}>
            {pages.length ? "仅补全缺失页" : "确认并生成幻灯片"}
          </button>
        </>}
      </div>
      <fieldset disabled={busy || pages.length > 0} className="space-y-3">
        {items.map((item, i) => <div className="ui-panel space-y-2 p-3" key={item.id}>
          <div className="flex items-center gap-2">
            <span className="w-6 shrink-0 font-mono text-xs text-[var(--chrome-text-muted)]">{String(i + 1).padStart(2, "0")}</span>
            <input aria-label="页标题" className="ui-input min-w-0 flex-1" maxLength={80} value={item.title} onChange={e => update(i, { title: e.target.value })}/>
            <select aria-label="版式" className="ui-select w-32 shrink-0" value={item.layout} onChange={e => update(i, { layout: SlideLayoutSchema.parse(e.target.value) })}>
              {SlideLayoutSchema.options.map(layout => <option key={layout} value={layout}>{LAYOUT_META[layout].label}</option>)}
            </select>
            <button className="ui-btn" disabled={!i} onClick={() => move(i, i - 1)}>上移</button>
            <button className="ui-btn" disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>下移</button>
            <button className="ui-btn" disabled={items.length <= 2} onClick={() => setItems(items.filter(x => x !== item))}>删除</button>
          </div>
          <textarea aria-label="摘要" className="ui-textarea" rows={2} maxLength={200} value={item.summary} onChange={e => update(i, { summary: e.target.value })}/>
        </div>)}
        <button className="ui-btn ui-btn-secondary" disabled={items.length >= 15} onClick={() => setItems([...items,
          { id: newSlideId(), title: "新页面", layout: "bullets", summary: "补充要点" }])}>+ 添加页面</button>
      </fieldset>
    </section>
  </main>;
}
