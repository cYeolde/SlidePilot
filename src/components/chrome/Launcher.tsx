import { useMemo, useRef, useState } from "react";
import { AlertTriangle, FileText, Loader2, Paperclip, Plus, X } from "lucide-react";
import {
  createEmptySlide,
  SCENARIO_META,
  ScenarioTypeSchema,
  ThemeIdSchema,
  THEME_TOKENS,
  type Deck,
  type EntryPayload,
  type OutlineResponse
} from "../../engine/schema";
import {
  composePromptInput,
  DOCUMENT_ACCEPT_ATTR,
  formatCompactCount,
  MAX_PROMPT_CHARS,
  parseDocumentFile,
  type ParsedDocument
} from "../../engine/documentParser";
import { newSlideId } from "../../app/deckActions";
import { Logo } from "./Logo";
import { Canvas } from "./StageArea";
import { useToast } from "./Toast";
import { OutlineReview } from "./OutlineReview";
import type { SlidePilotWorkflow } from "../../engine/workflow";

const MAX_ATTACHED_DOCS = 5;

export function Launcher({ decks, open, create, workflow, entry, defaultTheme, lastDeckId, onTheme, onDeleteDeck }: {
  defaultTheme?: Deck["theme"];
  lastDeckId?: string;
  onTheme: (theme: Deck["theme"]) => void;
  onDeleteDeck: (id: string) => void;
  workflow: SlidePilotWorkflow;
  entry?: EntryPayload;
  decks: Deck[];
  open: (d: Deck) => void;
  create: (d: Deck) => void;
}) {
  const [scenario, setScenario] = useState<Deck["scenario"]>(entry?.scenario ?? "rfc");
  const [theme, setTheme] = useState<Deck["theme"]>(entry?.theme ?? defaultTheme ?? "obsidian");
  const [count, setCount] = useState(entry?.slideCount ?? 8);
  const counts = [...new Set([5, 8, 10, entry?.slideCount ?? 8])];
  const [input, setInput] = useState([entry?.topic, entry?.rawInput].filter(Boolean).join("\n").slice(0, MAX_PROMPT_CHARS));
  const [docs, setDocs] = useState<ParsedDocument[]>([]);
  const [parsing, setParsing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const notify = useToast();
  const [busy, setBusy] = useState(false);
  const [outline, setOutline] = useState<OutlineResponse>();

  const composed = useMemo(() => composePromptInput(input, docs, MAX_PROMPT_CHARS), [input, docs]);
  const hasContent = Boolean(input.trim() || docs.some(d => d.text.trim().length > 0));

  async function importFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (!incoming.length) return;
    const room = MAX_ATTACHED_DOCS - docs.length;
    if (room <= 0) {
      notify(`最多同时上传 ${MAX_ATTACHED_DOCS} 份文档，请先移除不需要的文件`, { tone: "warn" });
      return;
    }
    const batch = incoming.slice(0, room);
    if (incoming.length > room) {
      notify(`最多同时上传 ${MAX_ATTACHED_DOCS} 份文档，已取前 ${room} 份解析`, { tone: "warn" });
    }
    setParsing(true);
    try {
      const added: ParsedDocument[] = [];
      for (const file of batch) {
        try {
          const parsed = await parseDocumentFile(file);
          added.push(parsed);
          if (parsed.warning) notify(`${parsed.name}：${parsed.warning}`, { tone: "warn" });
        } catch (error) {
          notify(error instanceof Error ? error.message : `解析「${file.name}」失败`, { tone: "warn" });
        }
      }
      if (added.length) {
        setDocs(current => [...current, ...added]);
        const okCount = added.filter(d => !d.warning).length;
        if (okCount > 0) {
          notify(`已本地解析 ${added.length} 份文档（0 CU）`);
        }
      }
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function onGenerateOutline() {
    if (!hasContent) return;
    setBusy(true);
    try {
      setOutline(await workflow.generateOutline({
        topic: composed.topic,
        rawInput: composed.rawInput,
        scenario,
        slideCount: count
      }));
    } catch (error) {
      console.error("[SlidePilot] generateOutline failed:", error);
      const detail = error instanceof Error && error.message ? `（${error.message.slice(0, 80)}）` : "";
      notify(`大纲生成失败${detail}，请重试`, { tone: "warn" });
    } finally {
      setBusy(false);
    }
  }

  if (outline) {
    return (
      <OutlineReview
        initial={outline}
        workflow={workflow}
        scenario={scenario}
        theme={theme}
        rawInput={composed.rawInput}
        create={create}
        back={() => setOutline(undefined)}
      />
    );
  }

  function createBlank() {
    const now = new Date().toISOString();
    create({
      id: newSlideId(),
      version: 1,
      title: "未命名手工演示",
      scenario,
      theme,
      createdAt: now,
      updatedAt: now,
      slides: [
        createEmptySlide("cover", newSlideId()),
        createEmptySlide("freeform", newSlideId())
      ]
    });
    notify("已创建空白手工演示（0 CU）");
  }

  function draft() {
    const source = composed.rawInput || input;
    const lines = source
      .split("\n")
      .map(s => s.trim().replace(/^#+\s*/, "").replace(/^【.*】$/, ""))
      .filter(Boolean);
    const title = composed.topic || lines.shift() || "未命名演示";
    const bodyLines = lines[0] === title ? lines.slice(1) : lines;
    const now = new Date().toISOString();
    create({
      id: newSlideId(),
      version: 1,
      title: title.slice(0, 120),
      scenario,
      theme,
      createdAt: now,
      updatedAt: now,
      slides: Array.from({ length: count }, (_, i) => ({
        id: newSlideId(),
        layout: i ? "bullets" : "cover",
        title: (i ? bodyLines[i - 1] || "待补充要点" : title).slice(0, 80),
        notes: i ? "" : source.slice(0, 1200)
      }))
    });
    notify("已创建本地草稿");
  }

  function onDragEnter(e: React.DragEvent) {
    e.preventDefault();
    dragDepth.current += 1;
    if (e.dataTransfer.types.includes("Files")) setDragging(true);
  }
  function onDragOver(e: React.DragEvent) {
    e.preventDefault();
    if (e.dataTransfer.types.includes("Files")) e.dataTransfer.dropEffect = "copy";
  }
  function onDragLeave(e: React.DragEvent) {
    e.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  }
  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (busy || parsing) return;
    if (e.dataTransfer.files?.length) void importFiles(e.dataTransfer.files);
  }

  return (
    <main className="ui-scroll h-full overflow-y-auto px-6">
      <div className="mx-auto max-w-3xl py-8">
        <header className="flex items-center justify-center gap-2 font-semibold"><Logo /> SlidePilot</header>
        <h1 className="my-4 text-center text-3xl font-semibold tracking-tight">把技术方案讲清楚</h1>
        <div className="mb-4 flex flex-wrap justify-center gap-2">
          {ScenarioTypeSchema.options.map(s => (
            <button
              key={s}
              disabled={busy}
              className={"ui-btn rounded-full " + (s === scenario ? "ui-btn-primary" : "ui-btn-secondary")}
              onClick={() => setScenario(s)}
            >
              {SCENARIO_META[s].label}
            </button>
          ))}
        </div>

        <fieldset
          disabled={busy}
          onDragEnter={onDragEnter}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className={
            "ui-panel relative mx-auto max-w-2xl p-4 transition-colors " +
            (dragging ? "border-[var(--chrome-focus)] bg-white/[0.04]" : "")
          }
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={DOCUMENT_ACCEPT_ATTR}
            aria-label="上传参考文档"
            className="hidden"
            onChange={e => {
              if (e.target.files?.length) void importFiles(e.target.files);
            }}
          />

          <textarea
            className="ui-textarea"
            rows={4}
            maxLength={MAX_PROMPT_CHARS}
            placeholder={
              docs.length
                ? "补充制作要求（可选，例如：面向 CTO 汇报，重点提炼架构与压测指标）"
                : "输入主题或要求，粘贴 RFC / Markdown，或点击下方「上传文档」/ 拖拽导入 PDF、Word、PPTX、代码"
            }
            value={input}
            onChange={e => setInput(e.target.value)}
          />

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="ui-btn ui-btn-secondary ui-btn-sm"
              disabled={busy || parsing || docs.length >= MAX_ATTACHED_DOCS}
              onClick={() => fileInputRef.current?.click()}
            >
              {parsing ? <Loader2 className="animate-spin" /> : <Paperclip />}
              {parsing ? "本地解析中…" : "上传文档"}
            </button>
            {docs.length === 0 ? (
              <span className="text-[11.5px] text-[var(--chrome-text-muted)]">
                支持 PDF · DOCX · PPTX · MD · TXT · 代码（本地解析，0 CU）
              </span>
            ) : (
              <>
                <span className="text-[11.5px] text-[var(--chrome-text-muted)]">
                  已导入 {docs.length} 份 · {formatCompactCount(composed.totalChars)} 字
                  {composed.truncated ? "（将智能截取 12k 字以控制 CU）" : ""}
                </span>
                {docs.length > 1 && (
                  <button
                    type="button"
                    className="ui-btn ui-btn-ghost ui-btn-sm ml-auto text-[11.5px] text-[var(--chrome-text-muted)]"
                    disabled={busy || parsing}
                    onClick={() => setDocs([])}
                  >
                    清空文档
                  </button>
                )}
              </>
            )}
          </div>

          {docs.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5" aria-label="已上传文档列表">
              {docs.map(doc => (
                <div
                  key={doc.id}
                  title={doc.warning || `${doc.name}（${doc.charCount} 字）`}
                  className={
                    "flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-[11.5px] " +
                    (doc.warning
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                      : "border-[var(--chrome-border)] bg-white/[0.03] text-[var(--chrome-text)]")
                  }
                >
                  {doc.warning ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--chrome-text-muted)]" />
                  )}
                  <span className="max-w-[180px] truncate font-medium">{doc.name}</span>
                  <span className="shrink-0 font-mono text-[10.5px] text-[var(--chrome-text-muted)]">
                    {doc.pageCount ? `${doc.pageCount}页 · ` : ""}
                    {formatCompactCount(doc.charCount)}字
                  </span>
                  <button
                    type="button"
                    aria-label={`移除 ${doc.name}`}
                    disabled={busy || parsing}
                    className="ml-0.5 grid h-4 w-4 shrink-0 place-items-center rounded hover:bg-white/10"
                    onClick={() => setDocs(current => current.filter(item => item.id !== doc.id))}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {dragging && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-[10px] border-2 border-dashed border-[var(--chrome-focus)] bg-[var(--chrome-surface)]/90 text-sm font-medium">
              松开以导入文档（PDF / DOCX / PPTX / MD / TXT / 代码）
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--chrome-border)] pt-3">
            <div className="flex items-center gap-1.5">
              {ThemeIdSchema.options.map(t => (
                <button
                  key={t}
                  type="button"
                  title={THEME_TOKENS[t].name}
                  aria-label={THEME_TOKENS[t].name}
                  aria-pressed={theme === t}
                  className="grid h-6 w-6 place-items-center rounded-full border border-white/20"
                  style={{ background: THEME_TOKENS[t].bg, outline: theme === t ? "2px solid white" : undefined }}
                  onClick={() => { setTheme(t); onTheme(t); }}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: THEME_TOKENS[t].accent }} />
                </button>
              ))}
            </div>
            <div className="ui-seg ml-2 w-40">
              {counts.map(n => (
                <button key={n} type="button" aria-pressed={count === n} onClick={() => setCount(n)}>{n} 页</button>
              ))}
            </div>
            <span className="ml-auto ui-counter">{workflow.usage.totalCU.toFixed(1)} CU</span>
            <button type="button" className="ui-btn ui-btn-secondary" disabled={!hasContent || parsing} onClick={draft}>
              零成本本地草稿
            </button>
            <button type="button" className="ui-btn ui-btn-primary" disabled={!hasContent || parsing} onClick={onGenerateOutline}>
              {busy ? "生成中…" : "生成大纲"}
            </button>
          </div>
        </fieldset>

        <div className="mb-3 mt-7 flex items-center justify-between gap-2">
          <h2 className="font-semibold">我的项目</h2>
          <button
            type="button"
            className="ui-btn ui-btn-secondary ui-btn-sm"
            disabled={busy || parsing}
            onClick={createBlank}
          >
            <Plus />从空白手工创建（含自由画布 · 0 CU）
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {decks.map(deck => (
            <article key={deck.id} className="ui-panel min-w-0 p-3">
              <button className="block w-full text-left" disabled={busy} onClick={() => open(deck)}>
                <div className="aspect-video"><Canvas deck={deck} index={0} /></div>
                <div className="mt-3 truncate font-medium">{deck.title}{deck.id === lastDeckId && " · 上次打开"}</div>
                <div className="mt-1 flex items-center gap-2 text-xs text-[var(--chrome-text-muted)]">
                  <span className="h-2 w-2 rounded-full" style={{ background: THEME_TOKENS[deck.theme].accent }} />
                  {SCENARIO_META[deck.scenario].label} · {deck.slides.length} 页
                </div>
              </button>
              {confirmDeleteId === deck.id ? (
                <div className="mt-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    className="ui-btn ui-btn-sm border border-red-500/40 bg-red-500/15 text-xs text-red-300 hover:bg-red-500/25"
                    disabled={busy || decks.length === 1}
                    onClick={() => {
                      setConfirmDeleteId(null);
                      onDeleteDeck(deck.id);
                    }}
                  >
                    确认删除
                  </button>
                  <button
                    type="button"
                    className="ui-btn ui-btn-ghost ui-btn-sm text-xs"
                    disabled={busy}
                    onClick={() => setConfirmDeleteId(null)}
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="ui-btn ui-btn-ghost mt-1 text-xs"
                  disabled={busy || decks.length === 1}
                  title={decks.length === 1 ? "至少保留一个项目" : "删除项目"}
                  onClick={() => setConfirmDeleteId(deck.id)}
                >
                  删除
                </button>
              )}
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
