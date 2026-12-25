import { useState, useEffect, useRef } from "react";
import { PreviewUrls } from "../components/slides/SlideRenderer";
import { resolveDeckImageUrls } from "../engine/imageService";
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

import { SpecDeckWorkflow, type CuUsageSnapshot } from "../engine/workflow";
import { DeckStorageRepo } from "../engine/storageRepo";
import { createStandaloneMockClient, type AnnaHostClient } from "../engine/hostClient";
export type { CuUsageSnapshot } from "../engine/workflow";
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
export function App({ host = createStandaloneMockClient() }: { host?: AnnaHostClient }) {
  return <ToastProvider><Studio host={host} /></ToastProvider>;
}
function Studio({ host }: { host: AnnaHostClient }) {
  const notify = useToast();
  const [repo] = useState(() => new DeckStorageRepo(host));
  const [engine, setEngine] = useState<SpecDeckEngine>({ mode: host.mode === "anna" ? "real" : "mock", usage: { totalCU: 0, entries: [] } });
  const [workflow] = useState(() => new SpecDeckWorkflow(host, (usage, mock) => {
    setEngine({ mode: mock ? "mock" : "real", usage });
  }));
  const [urls, setUrls] = useState<Record<string,string>>({});
  const [entry, setEntry] = useState(() => host.getEntryPayload());
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<{ before: Slide; after: Slide }>();
  const saved = useRef(new Map<string, Deck>());
  const flush = useRef<() => void>(() => {});
  const [decks, setDecks] = useState(() => structuredClone([...SAMPLE_DECKS]));
  const [view, setView] = useState<"launcher" | "workspace" | "presenter">("launcher");
  const [activeDeckId, setDeck] = useState(decks[0].id);
  const [activeSlideId, setSlide] = useState(decks[0].slides[0].id);
  const [sidebarOpen, setSidebar] = useState(true);
  const [modal, setModal] = useState<Action>();
  const deck = decks.find(d => d.id === activeDeckId)!;
  const index = deck.slides.findIndex(s => s.id === activeSlideId);
  const slide = deck.slides[index];
  useEffect(() => {
    let active = true;
    repo.bootstrapDecks().then(projects => {
      if (!active) return;
      saved.current = new Map(projects.map(d => [d.id, d]));
      setDecks(projects);
      setDeck(projects[0].id);
      setSlide(projects[0].slides[0].id);
      setReady(true);
    }).catch(() => {
      notify("项目读取失败，当前使用会话草稿", { tone: "warn" });
      setReady(true);
    });
    const off = host.onEntryPayload(value => {
      workflow.cancel();
      flush.current();
      setEntry(value);
      setRevision(n => n + 1);
      setView("launcher");
      setModal(undefined);
    });
    return () => { active = false; off(); };
  }, [host, repo, workflow, notify]);
  useEffect(() => {
    if (!ready) return;
    const save = () => {
      for (const project of decks) {
        if (saved.current.get(project.id) === project) continue;
        saved.current.set(project.id, project);
        repo.saveDeck(project).catch(() => {
          if (saved.current.get(project.id) === project) saved.current.delete(project.id);
          notify("项目保存失败，请检查存储或编辑后重试", { tone: "warn" });
        });
      }
    };
    flush.current = save;
    const timer = setTimeout(save, 800);
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [decks, ready, repo, notify]);
  useEffect(() => {
    if (ready) void host.windowSetTitle(view === "launcher" ? "SpecDeck" : deck.title).catch(() => {});
  }, [host, ready, view, deck.title]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    resolveDeckImageUrls(host, deck).then(result => {
      if (!active) return;
      setUrls(current => ({ ...current, ...Object.fromEntries(deck.slides.flatMap(s =>
        s.image && result[s.id] ? [[s.image.r2Key, result[s.id]]] : [])) }));
    }).catch(() => { if (active) notify("配图刷新失败", { tone: "warn" }); });
    return () => { active = false; };
  }, [host, activeDeckId, ready]);
  function open(project: Deck) {
    flush.current();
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
    setBusy(true);
    try {
      const result = await workflow.refineSlide({ deckTitle: deck.title, slide, instruction });
      setDecks(list => list.map(d => d.id === deck.id && d.slides.includes(slide)
        ? applyDeckAction(d, { type: "replaceSlide", id: slide.id, slide: result }) : d));
      setUndo({ before: slide, after: result });
    } catch {
      notify("微调失败，请重试", { tone: "warn" });
    } finally {
      setBusy(false);
    }
  }
  if (!ready) return <div role="status">正在加载项目…</div>;
  if (view === "launcher") return <Launcher key={revision} entry={entry} workflow={workflow} decks={decks} open={open} create={d => { setDecks(list => [...list, d]); open(d) }} />;
  function updateShare(share: Deck["share"]) {
    setDecks(list => list.map(d => d.id === deck.id ? { ...d, share, updatedAt: new Date().toISOString() } : d));
  }
  function updateImage(image: NonNullable<Slide["image"]>, url: string | null, cu: number) {
    if (url) setUrls(current => ({ ...current, [image.r2Key]: url }));
    const usage = workflow.usage;
    workflow.usage = { totalCU: usage.totalCU + cu, entries: [...usage.entries,
      { id: String(usage.entries.length + 1), label: "AI 配图", cu }] };
    setEngine(current => ({ ...current, usage: workflow.usage }));
    setDecks(list => list.map(d => d.id === deck.id
      ? applyDeckAction(d, { type: "patchSlide", id: slide.id, patch: { image } }) : d));
  }
  const stage = { deck, index, go };
  if (view === "presenter") return <PreviewUrls.Provider value={urls}><PresenterMode {...stage} exit={() => setView("workspace")} /></PreviewUrls.Provider>;
  return <PreviewUrls.Provider value={urls}><main className="flex h-full flex-col">
    <TopBar deck={deck} projects={decks.map(d => ({ ...d, slideCount: d.slides.length }))} usage={engine.usage} engineMode={engine.mode} sidebarOpen={sidebarOpen} onToggleSidebar={() => setSidebar(!sidebarOpen)} onSwitchProject={id => open(decks.find(d => d.id === id)!)} onGoLauncher={() => { flush.current(); setView("launcher"); }} onThemeChange={theme => dispatch({ type: "setTheme", theme })} onPresent={present} onExport={() => setModal("export")} onShare={() => setModal("share")} />
    <div className="flex min-h-0 flex-1">
      {sidebarOpen && <Sidebar key={deck.id} {...stage} dispatch={dispatch} refine={refine} busy={busy}
        undo={undo && slide.id === undo.after.id && JSON.stringify(slide) === JSON.stringify(undo.after) ? () => {
          dispatch({ type: "replaceSlide", id: slide.id, slide: undo.before });
          setUndo(undefined);
        } : undefined} image={() => setModal("image")} />}
      <StageArea {...stage} present={present} notes={notes => dispatch({ type: "patchSlide", id: slide.id, patch: { notes } })} />
    </div>
    {modal && <ActionModal action={modal} deck={deck} slide={slide} host={host} updateShare={updateShare} updateImage={updateImage} close={() => setModal(undefined)} />}
  </main></PreviewUrls.Provider>
}
