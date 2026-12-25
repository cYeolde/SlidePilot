import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { StageScaleContext } from "./editContext";
import { SLIDE_H, SLIDE_W } from "./themeVars";

interface ScaledStageProps {
  children: ReactNode;
  /** Breathing room (CSS px) kept between the frame and the container edges. */
  padding?: number;
  /** Extra class for the visible frame (shadow / border / radius). */
  frameClassName?: string;
  className?: string;
  /** Optional upper bound for the scale factor (e.g. thumbnails never upscale). */
  maxScale?: number;
  onScaleChange?: (scale: number) => void;
}

/**
 * Renders a fixed 1280×720 canvas and fits it into any container with a single
 * uniform `transform: scale()`. Layout inside the slide never reflows, so what
 * you see at 840×560 is pixel-identical (just smaller) to 1440×900 and to the
 * PPTX export. ResizeObserver content boxes are layout sizes (transform-free).
 */
export function ScaledStage({
  children,
  padding = 0,
  frameClassName = "",
  className = "",
  maxScale = Infinity,
  onScaleChange
}: ScaledStageProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const measure = (w: number, h: number) =>
      setBox((prev) => (Math.abs(prev.w - w) < 0.5 && Math.abs(prev.h - h) < 0.5 ? prev : { w, h }));
    const rect = el.getBoundingClientRect();
    measure(el.clientWidth || rect.width, el.clientHeight || rect.height);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (cr) measure(cr.width, cr.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const availW = Math.max(0, box.w - padding * 2);
  const availH = Math.max(0, box.h - padding * 2);
  const raw = availW > 0 && availH > 0 ? Math.min(availW / SLIDE_W, availH / SLIDE_H, maxScale) : 0;
  // Floor to whole device-independent pixels so the frame never exceeds the box.
  const frameW = Math.floor(SLIDE_W * raw);
  const scale = frameW / SLIDE_W;
  const frameH = Math.floor(SLIDE_H * scale);

  const lastScale = useRef(0);
  useLayoutEffect(() => {
    if (onScaleChange && scale !== lastScale.current) {
      lastScale.current = scale;
      onScaleChange(scale);
    }
  }, [scale, onScaleChange]);

  return (
    <div ref={outerRef} className={`relative flex h-full w-full min-h-0 min-w-0 items-center justify-center overflow-hidden ${className}`}>
      <div
        className={`relative shrink-0 ${frameClassName}`}
        style={{ width: frameW, height: frameH, visibility: scale > 0 ? "visible" : "hidden" }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: SLIDE_W,
            height: SLIDE_H,
            transform: `scale(${scale})`,
            transformOrigin: "0 0"
          }}
        >
          <StageScaleContext.Provider value={scale || 1}>
            {children}
          </StageScaleContext.Provider>
        </div>
      </div>
    </div>
  );
}
