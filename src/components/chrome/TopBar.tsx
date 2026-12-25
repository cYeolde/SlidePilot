import { useCallback, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  House,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Share2,
  Zap
} from "lucide-react";
import {
  SCENARIO_META,
  THEME_TOKENS,
  ThemeIdSchema,
  type Deck,
  type ThemeId
} from "../../engine/schema";
import type { CuUsageSnapshot, SlidePilotEngine } from "../../app/App";
import { Logo } from "./Logo";
import { useDismiss } from "./useDismiss";

export interface ProjectItem {
  id: string;
  title: string;
  scenario: Deck["scenario"];
  theme: ThemeId;
  slideCount: number;
}

interface TopBarProps {
  deck: Deck;
  projects: ProjectItem[];
  usage: CuUsageSnapshot;
  engineMode: SlidePilotEngine["mode"];
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onSwitchProject: (id: string) => void;
  onGoLauncher: () => void;
  onRenameDeck: (title: string) => void;
  onThemeChange: (theme: ThemeId) => void;
  onPresent: () => void;
  onExport: () => void;
  onShare: () => void;
}

function ProjectSwitcher({
  deck,
  projects,
  onSwitchProject,
  onGoLauncher,
  onRenameDeck
}: Pick<TopBarProps, "deck" | "projects" | "onSwitchProject" | "onGoLauncher" | "onRenameDeck">) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(deck.title);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setRenaming(false);
  }, []);
  useDismiss(ref, open, close);

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        className="ui-btn ui-btn-ghost max-w-full gap-2 px-2"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className="h-2 w-2 flex-none rounded-full bg-[var(--chrome-text-faint)]"
          title="项目切换与重命名"
        />
        <span className="min-w-0 truncate text-[12.5px] font-medium">{deck.title}</span>
        <ChevronDown className="!h-3 !w-3 text-[var(--chrome-text-muted)]" />
      </button>
      {open ? (
        <div role="menu" className="ui-pop absolute left-0 top-[calc(100%+6px)] z-50 w-[320px] p-1.5">
          <div className="ui-section-title px-2.5 pb-1.5 pt-1">我的项目</div>
          {renaming ? (
            <form
              className="mb-1.5 flex items-center gap-1.5 px-2 py-1"
              onSubmit={e => {
                e.preventDefault();
                const title = draftTitle.trim();
                if (title && title.length <= 120 && title !== deck.title) onRenameDeck(title);
                close();
              }}
            >
              <input
                aria-label="重命名项目"
                className="ui-input h-7 min-w-0 flex-1 text-xs"
                maxLength={120}
                autoFocus
                value={draftTitle}
                onChange={e => setDraftTitle(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setRenaming(false);
                  }
                }}
              />
              <button type="submit" className="ui-btn ui-btn-primary ui-btn-sm">保存</button>
              <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setRenaming(false)}>取消</button>
            </form>
          ) : (
            <button
              type="button"
              role="menuitem"
              className="ui-menu-item"
              onClick={() => {
                setDraftTitle(deck.title);
                setRenaming(true);
              }}
            >
              重命名当前项目
            </button>
          )}
          {projects.map((p) => {
            const t = THEME_TOKENS[p.theme];
            const active = p.id === deck.id;
            return (
              <button
                key={p.id}
                type="button"
                role="menuitem"
                className="ui-menu-item items-start"
                data-active={active ? "" : undefined}
                onClick={() => {
                  onSwitchProject(p.id);
                  close();
                }}
              >
                <span
                  className="mt-0.5 grid h-7 w-10 flex-none place-items-center rounded-[4px]"
                  style={{ background: t.bg, boxShadow: `inset 0 0 0 1px ${t.border}` }}
                >
                  <span className="h-1 w-4 rounded-full" style={{ background: t.accent }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium">{p.title}</span>
                  <span className="block text-[11px] text-[var(--chrome-text-muted)]">
                    {SCENARIO_META[p.scenario].label} · {p.slideCount} 页 · {t.name}
                  </span>
                </span>
                {active ? <Check className="mt-1 !text-[var(--chrome-text)]" /> : null}
              </button>
            );
          })}
          <div className="my-1.5 h-px bg-[var(--chrome-border)]" />
          <button
            type="button"
            role="menuitem"
            className="ui-menu-item"
            onClick={() => {
              onGoLauncher();
              close();
            }}
          >
            <House />
            返回启动台 · 新建演示
          </button>

        </div>
      ) : null}
    </div>
  );
}

function ThemeDots({ value, onChange }: { value: ThemeId; onChange: (t: ThemeId) => void }) {
  return (
    <div role="radiogroup" aria-label="幻灯片主题" className="flex items-center gap-1 rounded-full border border-[var(--chrome-border)] bg-white/[0.02] p-1">
      {ThemeIdSchema.options.map((id) => {
        const t = THEME_TOKENS[id];
        const active = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${t.name}：${t.tagline}`}
            onClick={() => onChange(id)}
            className="group relative grid h-[22px] w-[22px] place-items-center rounded-full transition-transform duration-150 hover:scale-110"
            style={{
              background: t.bg,
              boxShadow: active
                ? `0 0 0 1.5px var(--chrome-bg), 0 0 0 3px var(--chrome-text)`
                : `inset 0 0 0 1px ${t.isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.12)"}`
            }}
          >
            <span className="h-[7px] w-[7px] rounded-full" style={{ background: t.accent }} />
            <span className="pointer-events-none absolute left-1/2 top-[calc(100%+10px)] z-50 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--chrome-border-strong)] bg-[var(--chrome-elevated)] px-2 py-1 text-[11px] text-[var(--chrome-text)] shadow-lg group-hover:block">
              {t.name}
              <span className="ml-1.5 text-[var(--chrome-text-muted)]">{t.tagline}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function CuPill({ usage, mode }: { usage: CuUsageSnapshot; mode: SlidePilotEngine["mode"] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);
  const modeLabel = mode === "prototype" ? "本地原型" : mode === "mock" ? "Mock LLM" : "Staging";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex h-[26px] items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-white/[0.02] pl-2 pr-2.5 font-mono text-[11px] text-[var(--chrome-text-muted)] transition-colors hover:border-[var(--chrome-border-strong)] hover:text-[var(--chrome-text)]"
      >
        <Zap className="h-3 w-3 text-[var(--chrome-warn)]" fill="currentColor" strokeWidth={0} />
        <span className="tabular-nums text-[var(--chrome-text)]">{usage.totalCU.toFixed(1)} CU</span>
        <span className="hidden xl:inline">· {modeLabel}</span>
      </button>
      {open ? (
        <div className="ui-pop absolute right-0 top-[calc(100%+6px)] z-50 w-[288px] p-3">
          <div className="flex items-baseline justify-between">
            <span className="ui-section-title">本会话 CU 消耗</span>
            <span className="rounded-full border border-[var(--chrome-border)] px-1.5 py-px font-mono text-[10px] text-[var(--chrome-text-muted)]">
              {modeLabel}
            </span>
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums tracking-[-0.02em]">
            {usage.totalCU.toFixed(1)}
            <span className="ml-1 text-[13px] font-normal text-[var(--chrome-text-muted)]">CU</span>
          </div>
          <div className="mt-3 border-t border-[var(--chrome-border)] pt-2.5">
            {usage.entries.length === 0 ? (
              <p className="text-[11.5px] leading-[1.55] text-[var(--chrome-text-muted)]">
                暂无模型调用。浏览示例、编辑、切换主题与演示全部在本地完成，消耗 0 CU。
              </p>
            ) : (
              <ul className="space-y-1.5">
                {usage.entries.map((e) => (
                  <li key={e.id} className="flex justify-between gap-3 text-[11.5px]">
                    <span className="truncate text-[var(--chrome-text-muted)]">{e.label}</span>
                    <span className="font-mono tabular-nums">{e.cu.toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="mt-2.5 text-[10.5px] leading-[1.5] text-[var(--chrome-text-faint)]">
            读取模型终结帧实际计费 (_meta.quotaConsumed) 实时累加；仅展示本会话消耗，所有调用均显式限制 maxTokens 且关闭 thinking。
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function TopBar(props: TopBarProps) {
  const { deck, sidebarOpen, onToggleSidebar } = props;
  return (
    <header className="relative z-30 flex h-11 flex-none items-center gap-2 border-b border-[var(--chrome-border)] bg-[var(--chrome-bg)] px-2">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <button
          type="button"
          className="ui-btn ui-btn-icon"
          onClick={onToggleSidebar}
          aria-label={sidebarOpen ? "收起编辑栏" : "展开编辑栏"}
          title={sidebarOpen ? "收起编辑栏" : "展开编辑栏"}
        >
          {sidebarOpen ? <PanelLeftClose /> : <PanelLeftOpen />}
        </button>
        <button
          type="button"
          onClick={props.onGoLauncher}
          className="flex h-7 flex-none items-center gap-2 rounded-md px-1.5 text-[var(--chrome-text)] hover:bg-[var(--chrome-hover)]"
          title="返回启动台"
        >
          <Logo />
          <span className="hidden text-[13px] font-semibold tracking-[-0.01em] lg:inline">SlidePilot</span>
        </button>
        <span className="mx-1 h-4 w-px flex-none bg-[var(--chrome-border)]" />
        <ProjectSwitcher
          deck={deck}
          projects={props.projects}
          onSwitchProject={props.onSwitchProject}
          onRenameDeck={props.onRenameDeck}
          onGoLauncher={props.onGoLauncher}
        />
      </div>

      <div className="flex flex-none justify-center">
        <ThemeDots value={deck.theme} onChange={props.onThemeChange} />
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
        <CuPill usage={props.usage} mode={props.engineMode} />
        <span className="mx-0.5 h-4 w-px flex-none bg-[var(--chrome-border)]" />
        <button type="button" className="ui-btn ui-btn-ghost max-lg:w-7 max-lg:px-0" onClick={props.onPresent} title="全屏演示（P）">
          <Play />
          <span className="hidden lg:inline">演示</span>
        </button>
        <button type="button" className="ui-btn ui-btn-ghost max-lg:w-7 max-lg:px-0" onClick={props.onExport} title="导出可编辑 .pptx">
          <Download />
          <span className="hidden lg:inline">导出 .pptx</span>
        </button>
        <button type="button" className="ui-btn ui-btn-primary" onClick={props.onShare}>
          <Share2 />
          分享链接
        </button>
      </div>
    </header>
  );
}
