import { useState } from "react";
import { SCENARIO_META, ScenarioTypeSchema, ThemeIdSchema, THEME_TOKENS, type Deck, type EntryPayload, type OutlineResponse } from "../../engine/schema";
import { newSlideId } from "../../app/deckActions";
import { Logo } from "./Logo";
import { Canvas } from "./StageArea";
import { useToast } from "./Toast";

import { OutlineReview } from "./OutlineReview";
import type { SlidePilotWorkflow } from "../../engine/workflow";

export function Launcher({ decks, open, create, workflow, entry, defaultTheme, lastDeckId, onTheme, onDeleteDeck }: {
  defaultTheme?: Deck["theme"];
  lastDeckId?: string;
  onTheme: (theme: Deck["theme"]) => void;
  onDeleteDeck: (id: string) => void;
  workflow: SlidePilotWorkflow;
  entry?: EntryPayload; decks: Deck[]; open: (d: Deck) => void; create: (d: Deck) => void }) {
  const [scenario, setScenario] = useState<Deck["scenario"]>(entry?.scenario ?? "rfc");
  const [theme, setTheme] = useState<Deck["theme"]>(entry?.theme ?? defaultTheme ?? "obsidian");
  const [count, setCount] = useState(entry?.slideCount ?? 8);
  const counts = [...new Set([5, 8, 10, entry?.slideCount ?? 8])];
  const [input, setInput] = useState([entry?.topic, entry?.rawInput].filter(Boolean).join("\n").slice(0, 12000));
  const notify = useToast();
  const [busy, setBusy] = useState(false);
  const [outline, setOutline] = useState<OutlineResponse>();
  async function onGenerateOutline() {
    setBusy(true);
    try {
      const topic = input.trim().split("\n")[0].slice(0, 200);
      setOutline(await workflow.generateOutline({ topic, rawInput: input, scenario, slideCount: count }));
    } catch {
      notify("大纲生成失败，请重试", { tone: "warn" });
    } finally {
      setBusy(false);
    }
  }
  if (outline) return <OutlineReview initial={outline} workflow={workflow} scenario={scenario}
    theme={theme} rawInput={input} create={create} back={() => setOutline(undefined)} />;
  function draft() {
    const lines = input.split("\n").map(s => s.trim().replace(/^#+\s*/, "")).filter(Boolean);
    const title = lines.shift() || "未命名演示";
    const now = new Date().toISOString();
    create({
      id: newSlideId(), version: 1, title: title.slice(0, 120), scenario, theme, createdAt: now, updatedAt: now,
      slides: Array.from({ length: count }, (_, i) => ({ id: newSlideId(), layout: i ? "bullets" : "cover", title: (i ? lines[i - 1] || "待补充要点" : title).slice(0, 80), notes: i ? "" : input.slice(0, 1200) }))
    });
    notify("已创建本地草稿");
  }
  return <main className="ui-scroll h-full overflow-y-auto px-6">
    <div className="mx-auto max-w-3xl py-8">
      <header className="flex items-center justify-center gap-2 font-semibold"><Logo /> SlidePilot</header>
      <h1 className="my-4 text-center text-3xl font-semibold tracking-tight">把技术方案讲清楚</h1>
      <div className="mb-4 flex justify-center gap-2">{ScenarioTypeSchema.options.map(s => <button key={s} disabled={busy} className={"ui-btn rounded-full " + (s === scenario ? "ui-btn-primary" : "ui-btn-secondary")} onClick={() => setScenario(s)}>{SCENARIO_META[s].label}</button>)}</div>
      <fieldset disabled={busy} className="ui-panel mx-auto max-w-2xl p-4">
        <textarea className="ui-textarea" rows={4} maxLength={12000} placeholder="输入主题，或粘贴 RFC / Markdown。首行作为封面，后续每行作为一页标题。" value={input} onChange={e => setInput(e.target.value)} />
        <div className="mt-3 flex items-center gap-2">
          {ThemeIdSchema.options.map(t => <button key={t} title={THEME_TOKENS[t].name} aria-label={THEME_TOKENS[t].name} aria-pressed={theme === t} className="grid h-6 w-6 place-items-center rounded-full border border-white/20" style={{ background: THEME_TOKENS[t].bg, outline: theme === t ? "2px solid white" : undefined }} onClick={() => { setTheme(t); onTheme(t); }}><span className="h-2 w-2 rounded-full" style={{ background: THEME_TOKENS[t].accent }} /></button>)}
          <div className="ui-seg ml-4 w-40">{counts.map(n => <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n} 页</button>)}</div>
          <span className="ml-auto ui-counter">{workflow.usage.totalCU.toFixed(1)} CU</span>
          <button className="ui-btn ui-btn-secondary" disabled={!input.trim()} onClick={draft}>零成本本地草稿</button>
          <button className="ui-btn ui-btn-primary" disabled={!input.trim()} onClick={onGenerateOutline}>{busy ? "生成中…" : "生成大纲"}</button>
        </div></fieldset>
      <h2 className="mb-3 mt-7 font-semibold">我的项目</h2>
      <div className="grid grid-cols-3 gap-4">{decks.map(deck => <article key={deck.id} className="ui-panel min-w-0 p-3">
        <button className="block w-full text-left" disabled={busy} onClick={() => open(deck)}>
        <div className="aspect-video"><Canvas deck={deck} index={0} /></div>
        <div className="mt-3 truncate font-medium">{deck.title}{deck.id === lastDeckId && " · 上次打开"}</div>
        <div className="mt-1 flex items-center gap-2 text-xs text-[var(--chrome-text-muted)]"><span className="h-2 w-2 rounded-full" style={{ background: THEME_TOKENS[deck.theme].accent }} />{SCENARIO_META[deck.scenario].label} · {deck.slides.length} 页 </div>
      </button>
        <button className="ui-btn ui-btn-ghost mt-1 text-xs" disabled={busy || decks.length === 1}
          title={decks.length === 1 ? "至少保留一个项目" : "删除项目"}
          onClick={() => {
            if (window.confirm(`确定删除「${deck.title}」？`)) onDeleteDeck(deck.id);
          }}>删除</button>
      </article>)}</div></div></main>
}
