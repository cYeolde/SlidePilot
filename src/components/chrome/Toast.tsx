import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Info, TriangleAlert, X } from "lucide-react";

export type ToastTone = "info" | "good" | "warn";

export interface ToastOptions {
  tone?: ToastTone;
  detail?: string;
  action?: { label: string; onClick: () => void };
  durationMs?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
  message: string;
}

type Notify = (message: string, options?: ToastOptions) => void;

const ToastContext = createContext<Notify>(() => undefined);

export function useToast(): Notify {
  return useContext(ToastContext);
}

const ICONS = { info: Info, good: Check, warn: TriangleAlert } as const;
const TONE_COLOR: Record<ToastTone, string> = {
  info: "var(--chrome-blue)",
  good: "var(--chrome-good)",
  warn: "var(--chrome-warn)"
};

function ToastRow({ item, onClose }: { item: ToastItem; onClose: (id: number) => void }) {
  const Icon = ICONS[item.tone ?? "info"];
  const timer = useRef<number>();
  useEffect(() => {
    timer.current = window.setTimeout(() => onClose(item.id), item.durationMs ?? (item.action ? 6000 : 3600));
    return () => window.clearTimeout(timer.current);
  }, [item, onClose]);

  return (
    <div
      role="status"
      className="ui-pop ui-rise pointer-events-auto flex w-[min(380px,calc(100vw-32px))] items-start gap-2.5 px-3 py-2.5"
    >
      <Icon className="mt-[2px] h-[15px] w-[15px] flex-none" style={{ color: TONE_COLOR[item.tone ?? "info"] }} />
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-medium leading-[1.45] text-[var(--chrome-text)]">{item.message}</div>
        {item.detail ? (
          <div className="mt-0.5 text-[11.5px] leading-[1.5] text-[var(--chrome-text-muted)]">{item.detail}</div>
        ) : null}
      </div>
      {item.action ? (
        <button
          type="button"
          className="ui-btn ui-btn-secondary ui-btn-sm"
          onClick={() => {
            item.action?.onClick();
            onClose(item.id);
          }}
        >
          {item.action.label}
        </button>
      ) : null}
      <button type="button" aria-label="关闭提示" className="ui-btn ui-btn-icon ui-btn-sm -mr-1" onClick={() => onClose(item.id)}>
        <X />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const close = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);
  const notify = useCallback<Notify>((message, options = {}) => {
    seq.current += 1;
    const item: ToastItem = { id: seq.current, message, ...options };
    setItems((list) => [...list.slice(-2), item]);
  }, []);

  const value = useMemo(() => notify, [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-[80] flex -translate-x-1/2 flex-col items-center gap-2">
        {items.map((item) => (
          <ToastRow key={item.id} item={item} onClose={close} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
