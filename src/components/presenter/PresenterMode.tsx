import { useEffect, useState, useRef } from "react";
import { Canvas, Pager, type StageProps } from "../chrome/StageArea";

function Timer() {
  const [elapsed, setElapsed] = useState(0);
  const [start, setStart] = useState<number>();
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (start === undefined) return;
    const id = window.setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, [start]);
  const seconds = Math.floor((elapsed + (start === undefined ? 0 : now - start)) / 1000);
  return <div className="flex items-center gap-2">
    <span className="font-mono tabular-nums">{Math.floor(seconds / 60).toString().padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</span>
    <button className="ui-btn ui-btn-secondary" onClick={() => {
      const time = performance.now();
      if (start === undefined) { setNow(time); setStart(time) }
      else { setElapsed(elapsed + time - start); setStart(undefined) }
    }}>{start === undefined ? "开始" : "暂停"}</button>
    <button className="ui-btn ui-btn-ghost" onClick={() => { setElapsed(0); setStart(undefined) }}>重置</button>
  </div>
}
export function PresenterMode(props: StageProps & { exit: () => void }) {
  const { index, go, deck, exit } = props;
  const [notes, setNotes] = useState(false);
  const [visible, setVisible] = useState(true);
  const timer = useRef<number>();
  function reveal() {
    setVisible(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setVisible(false), 2500);
  }
  useEffect(() => {
    reveal();
    return () => clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      switch (e.key.toLowerCase()) {
        case "escape": if (document.fullscreenElement) void document.exitFullscreen().catch(() => { }); exit(); break;
        case "arrowleft": go(index - 1); break;
        case "arrowright": case " ": go(index + 1); break;
        case "home": go(0); break;
        case "end": go(deck.slides.length - 1); break;
        case "n": setNotes(v => !v); break;
        default: return;
      }
      e.preventDefault();
    }
    function changed() { if (!document.fullscreenElement) exit() }
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", changed);
    return () => { window.removeEventListener("keydown", key); document.removeEventListener("fullscreenchange", changed) };
  });
  return <div className={"fixed inset-0 z-50 flex flex-col bg-black " + (visible ? "" : "cursor-none")} onPointerMove={reveal} onPointerDown={reveal}>
    <div className="min-h-0 flex-1"><Canvas {...props} /></div>
    <aside hidden={!notes} className="bg-[var(--chrome-surface)] p-4 pb-16">
      <Timer />
      <div className="ui-scroll mt-2 max-h-[20vh] overflow-auto whitespace-pre-wrap break-words text-lg">{deck.slides[index].notes || "暂无备注"}</div>
    </aside>
    <div className={"ui-pop absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 p-1 transition-opacity " + (visible ? "" : "pointer-events-none opacity-0")} onFocus={reveal}>
      <Pager {...props} />
      <button className="ui-btn ui-btn-ghost" onClick={() => setNotes(!notes)}>提词器 N</button>
      <button className="ui-btn ui-btn-secondary" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => { }); exit() }}>退出 Esc</button>
    </div></div>
}
