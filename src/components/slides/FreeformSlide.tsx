import { useContext, useRef, useState } from "react";
import type { FreeformElement, Slide, ThemeTokens } from "../../engine/schema";
import { SlideEditContext, StageScaleContext } from "./editContext";
import { EditableText } from "./EditableText";
import { SLIDE_H, SLIDE_W } from "./themeVars";

interface Props {
  slide: Slide;
  theme: ThemeTokens;
}

type Handle = "nw" | "ne" | "sw" | "se";

const MIN_W = 48;
const MIN_H = 32;

function snap(value: number, bypass: boolean) {
  return bypass ? Math.round(value) : Math.round(value / 8) * 8;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function FreeformSlide({ slide, theme }: Props) {
  const edit = useContext(SlideEditContext);
  const scale = useContext(StageScaleContext) || 1;
  const elements = slide.elements ?? [];
  const [liveBox, setLiveBox] = useState<{ id: string; x: number; y: number; w: number; h: number } | null>(null);
  const dragRef = useRef<{
    id: string;
    mode: "move" | Handle;
    startClientX: number;
    startClientY: number;
    orig: { x: number; y: number; w: number; h: number };
    moved: boolean;
  } | null>(null);

  function updateElement(id: string, patch: Partial<FreeformElement>) {
    if (!edit) return;
    edit.patchSlide({
      elements: elements.map(el => (el.id === id ? { ...el, ...patch } : el))
    });
  }

  function startPointer(e: React.PointerEvent, el: FreeformElement, mode: "move" | Handle) {
    if (!edit || e.button !== 0) return;
    // Let inline inputs/textareas handle their own mouse interaction
    if (e.target instanceof Element && e.target.closest("input,textarea")) return;
    e.stopPropagation();
    edit.onSelectElement?.(el.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      id: el.id,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig: { x: el.x, y: el.y, w: el.w, h: el.h },
      moved: false
    };
  }

  function onPointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startClientX) / scale;
    const dy = (e.clientY - drag.startClientY) / scale;
    if (!drag.moved && Math.hypot(dx, dy) < 2) return;
    drag.moved = true;
    const bypass = e.altKey;
    const { x: ox, y: oy, w: ow, h: oh } = drag.orig;
    let x = ox, y = oy, w = ow, h = oh;
    if (drag.mode === "move") {
      x = clamp(snap(ox + dx, bypass), 0, SLIDE_W - ow);
      y = clamp(snap(oy + dy, bypass), 0, SLIDE_H - oh);
    } else {
      if (drag.mode.includes("e")) {
        w = clamp(snap(ow + dx, bypass), MIN_W, SLIDE_W - ox);
      }
      if (drag.mode.includes("s")) {
        h = clamp(snap(oh + dy, bypass), MIN_H, SLIDE_H - oy);
      }
      if (drag.mode.includes("w")) {
        const right = ox + ow;
        x = clamp(snap(ox + dx, bypass), 0, right - MIN_W);
        w = right - x;
      }
      if (drag.mode.includes("n")) {
        const bottom = oy + oh;
        y = clamp(snap(oy + dy, bypass), 0, bottom - MIN_H);
        h = bottom - y;
      }
    }
    setLiveBox({ id: drag.id, x, y, w, h });
  }

  function onPointerUp(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    if (liveBox && liveBox.id === drag.id && drag.moved) {
      updateElement(drag.id, { x: liveBox.x, y: liveBox.y, w: liveBox.w, h: liveBox.h });
    }
    setLiveBox(null);
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        width: SLIDE_W,
        height: SLIDE_H,
        overflow: "hidden",
        userSelect: liveBox ? "none" : undefined
      }}
      onPointerDown={() => {
        if (edit) edit.onSelectElement?.(undefined);
      }}
    >
      {elements.length === 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            color: theme.muted,
            fontSize: 22
          }}
        >
          空白自由画布 · 点击上方工具栏添加文本、卡片、形状或本地图片
        </div>
      )}

      {elements.map(el => {
        const box = liveBox && liveBox.id === el.id ? liveBox : el;
        const selected = Boolean(edit && edit.selectedElementId === el.id);
        const fill = el.fill ?? (el.kind === "card" || el.kind === "shape" ? theme.surface : undefined);
        const borderColor = el.borderColor ?? (el.kind === "card" || el.kind === "shape" ? theme.border : undefined);
        return (
          <div
            key={el.id}
            data-freeform-id={el.id}
            onPointerDown={e => startPointer(e, el, "move")}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{
              position: "absolute",
              left: box.x,
              top: box.y,
              width: box.w,
              height: box.h,
              borderRadius: el.radius,
              background: fill,
              border: borderColor ? `1.5px solid ${borderColor}` : undefined,
              boxShadow: selected
                ? "0 0 0 2px #3B82F6, 0 8px 24px rgba(0, 0, 0, 0.25)"
                : edit
                  ? "0 0 0 1px transparent"
                  : undefined,
              cursor: edit ? (liveBox?.id === el.id ? "grabbing" : "grab") : undefined,
              boxSizing: "border-box",
              padding: el.kind === "card" ? "18px 22px" : el.kind === "text" && fill ? "10px 14px" : 0,
              display: "flex",
              flexDirection: "column",
              justifyContent: el.kind === "image" ? "center" : "flex-start",
              textAlign: el.align,
              color: el.color ?? theme.fg,
              fontSize: el.fontSize,
              fontWeight: el.bold ? 700 : 400,
              lineHeight: 1.32,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word"
            }}
          >
            {el.kind === "text" && (
              <EditableText
                value={el.text ?? ""}
                trigger="dblclick"
                multiline
                maxLength={2000}
                placeholder="双击输入文本"
                onCommit={text => updateElement(el.id, { text })}
              />
            )}

            {el.kind === "card" && (
              <>
                <div
                  style={{
                    color: el.color ?? theme.accent,
                    fontWeight: 700,
                    fontSize: Math.max(16, Math.round(el.fontSize * 1.05)),
                    marginBottom: 8
                  }}
                >
                  <EditableText
                    value={el.title ?? ""}
                    trigger="dblclick"
                    maxLength={120}
                    placeholder="卡片标题"
                    onCommit={title => updateElement(el.id, { title })}
                  />
                </div>
                <div style={{ flex: 1, overflow: "hidden", color: theme.fg, fontSize: el.fontSize }}>
                  <EditableText
                    value={el.text ?? ""}
                    trigger="dblclick"
                    multiline
                    maxLength={2000}
                    placeholder="双击输入卡片内容"
                    onCommit={text => updateElement(el.id, { text })}
                  />
                </div>
              </>
            )}

            {el.kind === "image" && el.dataUrl && (
              <img
                src={el.dataUrl}
                alt={el.alt ?? "图片"}
                draggable={false}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  borderRadius: el.radius,
                  pointerEvents: "none"
                }}
              />
            )}

            {selected && (
              <>
                {(["nw", "ne", "sw", "se"] as const).map(handle => (
                  <div
                    key={handle}
                    data-resize-handle={handle}
                    onPointerDown={e => startPointer(e, el, handle)}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                    style={{
                      position: "absolute",
                      width: 14,
                      height: 14,
                      borderRadius: 4,
                      background: "#FFFFFF",
                      border: "2.5px solid #3B82F6",
                      boxShadow: "0 1px 4px rgba(0,0,0,0.4)",
                      left: handle.includes("w") ? -7 : undefined,
                      right: handle.includes("e") ? -7 : undefined,
                      top: handle.includes("n") ? -7 : undefined,
                      bottom: handle.includes("s") ? -7 : undefined,
                      cursor: handle === "nw" || handle === "se" ? "nwse-resize" : "nesw-resize",
                      zIndex: 5
                    }}
                  />
                ))}
                {liveBox?.id === el.id && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: -30,
                      background: "#111827",
                      color: "#E5E7EB",
                      border: "1px solid #3B82F6",
                      borderRadius: 5,
                      padding: "2px 8px",
                      fontSize: 12,
                      fontFamily: "var(--font-mono)",
                      whiteSpace: "nowrap",
                      pointerEvents: "none",
                      zIndex: 10
                    }}
                  >
                    {box.x}, {box.y} · {box.w}×{box.h}
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
