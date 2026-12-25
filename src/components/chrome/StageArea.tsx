import { useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImagePlus,
  Minus,
  Play,
  Plus,
  Square,
  StickyNote,
  Trash2,
  Type
} from "lucide-react";
import { THEME_TOKENS, type Deck, type FreeformElement, type Slide } from "../../engine/schema";
import { newSlideId } from "../../app/deckActions";
import { SlideRenderer } from "../slides/SlideRenderer";
import { ScaledStage } from "../slides/ScaledStage";
import { SlideEditContext } from "../slides/editContext";
import { readLocalImageFile } from "../slides/localImage";
import { pad2 } from "../slides/themeVars";
import { useToast } from "./Toast";

export interface StageProps { deck: Deck; index: number; go: (index: number) => void }

export function Canvas({ deck, index, padding = 0 }: { deck: Deck; index: number; padding?: number }) {
  return (
    <ScaledStage padding={padding} frameClassName={padding ? "ui-stage-frame" : ""}>
      <SlideRenderer
        slide={deck.slides[index]}
        theme={THEME_TOKENS[deck.theme]}
        ctx={{ index, total: deck.slides.length, deckTitle: deck.title, scenario: deck.scenario, updatedAt: deck.updatedAt }}
      />
    </ScaledStage>
  );
}

export function Pager({ deck, index, go }: StageProps) {
  return (
    <>
      <button className="ui-btn ui-btn-icon" aria-label="上一页" disabled={!index} onClick={() => go(index - 1)}><ChevronLeft /></button>
      <span className="font-mono tabular-nums">{pad2(index + 1)} / {pad2(deck.slides.length)}</span>
      <button className="ui-btn ui-btn-icon" aria-label="下一页" disabled={index === deck.slides.length - 1} onClick={() => go(index + 1)}><ChevronRight /></button>
    </>
  );
}

function FreeformToolbar({
  slide,
  themeId,
  selectedId,
  onSelect,
  patchSlide
}: {
  slide: Slide;
  themeId: Deck["theme"];
  selectedId?: string;
  onSelect: (id?: string) => void;
  patchSlide: (patch: Partial<Slide>) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const notify = useToast();
  const elements = slide.elements ?? [];
  const selected = elements.find(el => el.id === selectedId);
  const full = elements.length >= 30;
  const theme = THEME_TOKENS[themeId];

  function addElement(el: FreeformElement) {
    if (full) {
      notify("单页自由画布最多 30 个元素", { tone: "warn" });
      return;
    }
    patchSlide({ elements: [...elements, el] });
    onSelect(el.id);
  }

  function updateSelected(patch: Partial<FreeformElement>) {
    if (!selected) return;
    patchSlide({
      elements: elements.map(el => (el.id === selected.id ? { ...el, ...patch } : el))
    });
  }

  function reorder(toFront: boolean) {
    if (!selected) return;
    const rest = elements.filter(el => el.id !== selected.id);
    patchSlide({ elements: toFront ? [...rest, selected] : [selected, ...rest] });
  }

  function duplicateSelected() {
    if (!selected || full) return;
    const copy: FreeformElement = {
      ...structuredClone(selected),
      id: newSlideId(),
      x: Math.min(1240 - selected.w, selected.x + 24),
      y: Math.min(680 - selected.h, selected.y + 24)
    };
    addElement(copy);
  }

  function removeSelected() {
    if (!selected) return;
    patchSlide({ elements: elements.filter(el => el.id !== selected.id) });
    onSelect(undefined);
  }

  async function onUploadImage(file: File) {
    try {
      const asset = await readLocalImageFile(file);
      const maxW = 480;
      const maxH = 340;
      const ratio = Math.min(maxW / asset.width, maxH / asset.height, 1);
      const w = Math.max(80, Math.round((asset.width * ratio) / 8) * 8);
      const h = Math.max(60, Math.round((asset.height * ratio) / 8) * 8);
      addElement({
        id: newSlideId(),
        kind: "image",
        x: Math.round((1280 - w) / 2 / 8) * 8,
        y: Math.round((720 - h) / 2 / 8) * 8,
        w,
        h,
        dataUrl: asset.dataUrl,
        alt: file.name.slice(0, 100),
        fontSize: 18,
        bold: false,
        align: "left",
        radius: 10
      });
      notify("已插入本地图片（0 CU）");
    } catch (error) {
      notify(error instanceof Error ? error.message : "图片导入失败", { tone: "warn" });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="ui-pop mx-auto mt-2.5 flex flex-wrap items-center gap-1 px-2 py-1" role="toolbar" aria-label="自由画布工具栏">
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        aria-label="插入本地图片"
        onChange={e => {
          const f = e.target.files?.[0];
          if (f) void onUploadImage(f);
        }}
      />
      <button
        type="button"
        className="ui-btn ui-btn-ghost ui-btn-sm"
        disabled={full}
        onClick={() => addElement({
          id: newSlideId(),
          kind: "text",
          x: 120,
          y: 120,
          w: 440,
          h: 64,
          text: "双击输入文本",
          fontSize: 32,
          bold: true,
          align: "left",
          radius: 8
        })}
      >
        <Type />文本
      </button>
      <button
        type="button"
        className="ui-btn ui-btn-ghost ui-btn-sm"
        disabled={full}
        onClick={() => addElement({
          id: newSlideId(),
          kind: "card",
          x: 144,
          y: 192,
          w: 420,
          h: 220,
          title: "新卡片标题",
          text: "双击输入卡片内容",
          fontSize: 20,
          bold: false,
          align: "left",
          radius: 14
        })}
      >
        <StickyNote />卡片
      </button>
      <button
        type="button"
        className="ui-btn ui-btn-ghost ui-btn-sm"
        disabled={full}
        onClick={() => addElement({
          id: newSlideId(),
          kind: "shape",
          x: 200,
          y: 220,
          w: 280,
          h: 160,
          fill: theme.surface,
          borderColor: theme.accent,
          fontSize: 18,
          bold: false,
          align: "left",
          radius: 14
        })}
      >
        <Square />形状
      </button>
      <button
        type="button"
        className="ui-btn ui-btn-ghost ui-btn-sm"
        disabled={full}
        onClick={() => fileRef.current?.click()}
      >
        <ImagePlus />本地图片
      </button>

      {selected && (
        <>
          <span className="mx-1 h-4 w-px bg-[var(--chrome-border)]" />
          {(selected.kind === "text" || selected.kind === "card") && (
            <>
              <button
                type="button"
                className="ui-btn ui-btn-icon ui-btn-sm"
                title="减小字号"
                aria-label="减小字号"
                onClick={() => updateSelected({ fontSize: Math.max(12, selected.fontSize - 2) })}
              >
                <Minus />
              </button>
              <span className="min-w-[28px] text-center font-mono text-[11px] tabular-nums">{selected.fontSize}</span>
              <button
                type="button"
                className="ui-btn ui-btn-icon ui-btn-sm"
                title="增大字号"
                aria-label="增大字号"
                onClick={() => updateSelected({ fontSize: Math.min(96, selected.fontSize + 2) })}
              >
                <Plus />
              </button>
              <button
                type="button"
                className={"ui-btn ui-btn-icon ui-btn-sm " + (selected.bold ? "bg-[var(--chrome-active)] text-[var(--chrome-text)]" : "")}
                title="加粗"
                aria-label="加粗"
                onClick={() => updateSelected({ bold: !selected.bold })}
              >
                <Bold />
              </button>
              {([["left", AlignLeft, "左对齐"], ["center", AlignCenter, "居中"], ["right", AlignRight, "右对齐"]] as const).map(
                ([align, Icon, label]) => (
                  <button
                    key={align}
                    type="button"
                    className={"ui-btn ui-btn-icon ui-btn-sm " + (selected.align === align ? "bg-[var(--chrome-active)] text-[var(--chrome-text)]" : "")}
                    title={label}
                    aria-label={label}
                    onClick={() => updateSelected({ align })}
                  >
                    <Icon />
                  </button>
                )
              )}
              <span className="mx-0.5 h-4 w-px bg-[var(--chrome-border)]" />
            </>
          )}
          <button type="button" className="ui-btn ui-btn-icon ui-btn-sm" title="置于顶层" aria-label="置于顶层" onClick={() => reorder(true)}>
            <ArrowUpToLine />
          </button>
          <button type="button" className="ui-btn ui-btn-icon ui-btn-sm" title="置于底层" aria-label="置于底层" onClick={() => reorder(false)}>
            <ArrowDownToLine />
          </button>
          <button type="button" className="ui-btn ui-btn-icon ui-btn-sm" title="复制元素" aria-label="复制元素" disabled={full} onClick={duplicateSelected}>
            <Copy />
          </button>
          <button type="button" className="ui-btn ui-btn-icon ui-btn-sm" title="删除元素 (Delete)" aria-label="删除元素" onClick={removeSelected}>
            <Trash2 />
          </button>
        </>
      )}
    </div>
  );
}

export function StageArea(props: StageProps & {
  present: () => void;
  notes: (value: string) => void;
  patchSlide: (patch: Partial<Slide>) => void;
  selectedElementId?: string;
  onSelectElement: (id?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const slide = props.deck.slides[props.index];
  const editValue = useMemo(
    () => ({
      patchSlide: props.patchSlide,
      selectedElementId: props.selectedElementId,
      onSelectElement: props.onSelectElement
    }),
    [props.patchSlide, props.selectedElementId, props.onSelectElement]
  );

  return (
    <section className="ui-dotgrid flex min-w-0 flex-1 flex-col">
      {slide.layout === "freeform" && (
        <FreeformToolbar
          slide={slide}
          themeId={props.deck.theme}
          selectedId={props.selectedElementId}
          onSelect={props.onSelectElement}
          patchSlide={props.patchSlide}
        />
      )}
      <div className="min-h-0 flex-1">
        <SlideEditContext.Provider value={editValue}>
          <Canvas {...props} padding={20} />
        </SlideEditContext.Provider>
      </div>
      {open && (
        <textarea
          aria-label="演讲备注"
          className="ui-textarea mx-auto !w-[90%] resize-none"
          placeholder="输入本页演讲备注"
          rows={4}
          maxLength={1200}
          value={slide.notes ?? ""}
          onChange={e => props.notes(e.target.value)}
        />
      )}
      <div className="ui-pop mx-auto my-3 flex h-10 items-center gap-2 px-2">
        <Pager {...props} />
        <span className="ui-counter hidden sm:inline">
          {slide.layout === "freeform" ? "拖拽移动 · 拖角缩放 · 双击改字" : "双击画布文字直改"}
        </span>
        <button className="ui-btn ui-btn-ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "收起" : "展开"}备注</button>
        <button className="ui-btn ui-btn-primary" onClick={props.present}><Play />演示 P</button>
      </div>
    </section>
  );
}
