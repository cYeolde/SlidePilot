import { useLayoutEffect, useRef, type ReactNode } from "react";

interface AutoFitProps {
  children: ReactNode;
  className?: string;
  /** Lowest multiplier applied to `--fit` before giving up (and flagging overflow). */
  min?: number;
  step?: number;
}

/**
 * Fixed-size box that steps the `--fit` custom property down until its content
 * no longer overflows. Runs synchronously after every render (before paint), so
 * live edits in the Inspector never flash clipped text. Because the slide lives
 * in a fixed 1280×720 coordinate space, the result is viewport-independent.
 */
export function AutoFit({ children, className = "", min = 0.6, step = 0.04 }: AutoFitProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let fit = 1;
    el.style.setProperty("--fit", "1");
    const overflowing = () => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
    let guard = 0;
    while (overflowing() && fit > min && guard < 16) {
      fit = Math.max(min, +(fit - step).toFixed(3));
      el.style.setProperty("--fit", String(fit));
      guard += 1;
    }
    el.dataset.overflow = overflowing() ? "true" : "false";
  });

  return (
    <div ref={ref} className={`sd-fit ${className}`}>
      {children}
    </div>
  );
}
