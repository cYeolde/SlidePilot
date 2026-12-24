import { useState, useEffect } from "react";
import { SAMPLE_DECKS } from "../engine/sampleDecks";
import type { Deck, Slide, EntryPayload, OutlineResponse } from "../engine/schema";
import { applyDeckAction, type DeckAction } from "./deckActions";
import { TopBar } from "../components/chrome/TopBar";
import { ToastProvider, useToast } from "../components/chrome/Toast";
import { Launcher } from "../components/chrome/Launcher";
import { StageArea } from "../components/chrome/StageArea";
import { ActionModal, type Action } from "../components/chrome/ActionModal";
import { Sidebar } from "../components/editor/Sidebar";
import { PresenterMode } from "../components/presenter/PresenterMode";

export interface CuUsageEntry { id: string; label: string; cu: number }
export interface CuUsageSnapshot { totalCU: number; entries: CuUsageEntry[] }
export interface SpecDeckEngine {
  mode: "prototype" | "mock" | "real";
  usage: CuUsageSnapshot;
  onGenerateOutline?: (input: EntryPayload) => Promise<OutlineResponse>;
  onGenerateDeck?: (outline: OutlineResponse) => Promise<Deck>;
  onRefineSlide?: (deckTitle: string, slide: Slide, instruction: string) => Promise<Slide>;
  onExportPptx?: (deck: Deck) => Promise<void>;
  onPublishShare?: (deck: Deck) => Promise<void>;
  onGenerateImage?: (slide: Slide, prompt: string) => Promise<void>;
}
const prototype: SpecDeckEngine = { mode: "prototype", usage: { totalCU: 0, entries: [] } };
export function App({ engine = prototype }: { engine?: SpecDeckEngine }) {
  return <ToastProvider><Studio engine={engine} /></ToastProvider>
}
function Studio({ engine }: { engine: SpecDeckEngine }) {
  const notify = useToast();
  const [decks, setDecks] = useState(() => structuredClone([...SAMPLE_DECKS]));
  const [view, setView] = useState<"launcher" | "workspace" | "presenter">("launcher");
  const [activeDeckId, setDeck] = useState(decks[0].id);
  const [activeSlideId, setSlide] = useState(decks[0].slides[0].id);
  const [sidebarOpen, setSidebar] = useState(true);
  const [modal, setModal] = useState<Action>();
  const deck = decks.find(d => d.id === activeDeckId)!;
  const index = deck.slides.findIndex(s => s.id === activeSlideId);
  const slide = deck.slides[index];
  function open(project: Deck) {
    setDeck(project.id);
    setSlide(project.slides[0].id);
    setView("workspace");
  }
  function dispatch(action: DeckAction) {
    const next = applyDeckAction(deck, action);
    setDecks(list => list.map(d => d.id === deck.id ? next : d));
    if (action.type === "insert" && next !== deck) setSlide(next.slides[action.afterIndex + 1].id);
    if (action.type === "duplicate" && next !== deck) setSlide(next.slides[deck.slides.findIndex(s => s.id === action.id) + 1].id);
    if (action.type === "remove" && action.id === slide.id) setSlide(next.slides[Math.min(index, next.slides.length - 1)].id);
  }
  function go(i: number) { if (deck.slides[i]) setSlide(deck.slides[i].id) }
  function present() {
    setView("presenter");
    void document.documentElement.requestFullscreen?.()?.catch(() => { });
  }
  useEffect(() => {
    if (view !== "workspace" || modal) return;
    function key(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]"))) return;
      switch (e.key.toLowerCase()) {
        case "arrowleft": go(index - 1); break;
        case "arrowright": go(index + 1); break;
        case "p": present(); break;
        case "[": case "]": setSidebar(v => !v); break;
        default: return;
      }
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function refine(instruction: string) {
    if (!engine.onRefineSlide) { notify("单页微调将在 Phase 2 接入，当前为本地原型"); return }
    try {
      const result = await engine.onRefineSlide(deck.title, slide, instruction);
      setDecks(list => list.map(d => d.id === deck.id ? applyDeckAction(d, { type: "replaceSlide", id: slide.id, slide: result }) : d));
    } catch { notify("微调失败，请重试", { tone: "warn" }) }
  }
  if (view === "launcher") return <Launcher decks={decks} open={open} create={d => { setDecks(list => [...list, d]); open(d) }} />;
  const stage = { deck, index, go };
  if (view === "presenter") return <PresenterMode {...stage} exit={() => setView("workspace")} />;
  return <main className="flex h-full flex-col">
    <TopBar deck={deck} projects={decks.map(d => ({ ...d, slideCount: d.slides.length }))} usage={engine.usage} engineMode={engine.mode} sidebarOpen={sidebarOpen} onToggleSidebar={() => setSidebar(!sidebarOpen)} onSwitchProject={id => open(decks.find(d => d.id === id)!)} onGoLauncher={() => setView("launcher")} onThemeChange={theme => dispatch({ type: "setTheme", theme })} onPresent={present} onExport={() => setModal("export")} onShare={() => setModal("share")} />
    <div className="flex min-h-0 flex-1">
      {sidebarOpen && <Sidebar key={deck.id} {...stage} dispatch={dispatch} refine={refine} image={() => setModal("image")} />}
      <StageArea {...stage} present={present} notes={notes => dispatch({ type: "patchSlide", id: slide.id, patch: { notes } })} />
    </div>
    {modal && <ActionModal action={modal} deck={deck} slide={slide} engine={engine} close={() => setModal(undefined)} />}
  </main>
}
