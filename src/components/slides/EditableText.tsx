import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { SlideEditContext } from "./editContext";

interface EditableTextProps {
  value: string;
  onCommit: (next: string) => void;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  className?: string;
  style?: CSSProperties;
  render?: (value: string) => ReactNode;
  /** Default "click" on structured templates; "dblclick" on freeform (where single-click drags). */
  trigger?: "click" | "dblclick";
}

/**
 * In workspace stage (when SlideEditContext is present), clicking (or double-clicking
 * on freeform elements) switches to an inline input/textarea with inherited typography.
 * In PresenterMode and thumbnails it renders as pure read-only text.
 */
export function EditableText({
  value,
  onCommit,
  placeholder,
  multiline = false,
  maxLength = 200,
  className,
  style,
  render,
  trigger = "click"
}: EditableTextProps) {
  const edit = useContext(SlideEditContext);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  useEffect(() => {
    if (editing) {
      ref.current?.focus();
      ref.current?.select();
    }
  }, [editing]);

  const content = value ? (render ? render(value) : value) : <span className="sd-placeholder">{placeholder ?? "点击编辑"}</span>;

  if (!edit) {
    return <span className={className} style={style}>{content}</span>;
  }

  function finish(save: boolean) {
    setEditing(false);
    if (save && draft !== value) {
      onCommit(draft);
    } else if (!save) {
      setDraft(value);
    }
  }

  function startEditing(e: React.MouseEvent) {
    e.stopPropagation();
    setDraft(value);
    setEditing(true);
  }

  if (editing) {
    const sharedStyle: CSSProperties = {
      width: "100%",
      font: "inherit",
      color: "inherit",
      letterSpacing: "inherit",
      lineHeight: "inherit",
      textAlign: "inherit",
      background: "rgba(59, 130, 246, 0.14)",
      outline: "2px solid #3B82F6",
      borderRadius: 6,
      border: "none",
      padding: "2px 6px",
      margin: "-2px -6px",
      resize: "none",
      ...style
    };
    if (multiline) {
      return (
        <textarea
          ref={ref}
          className={className}
          style={sharedStyle}
          value={draft}
          maxLength={maxLength}
          rows={Math.max(2, Math.min(8, draft.split("\n").length))}
          onClick={e => e.stopPropagation()}
          onPointerDown={e => e.stopPropagation()}
          onChange={e => setDraft(e.target.value)}
          onBlur={() => finish(true)}
          onKeyDown={e => {
            if (e.key === "Escape") { e.preventDefault(); finish(false); }
            else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); finish(true); }
          }}
        />
      );
    }
    return (
      <input
        ref={ref}
        type="text"
        className={className}
        style={sharedStyle}
        value={draft}
        maxLength={maxLength}
        onClick={e => e.stopPropagation()}
        onPointerDown={e => e.stopPropagation()}
        onChange={e => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={e => {
          if (e.key === "Escape") { e.preventDefault(); finish(false); }
          else if (e.key === "Enter") { e.preventDefault(); finish(true); }
        }}
      />
    );
  }

  return (
    <span
      className={`sd-editable ${className ?? ""}`}
      title={trigger === "click" ? "点击直接编辑" : "双击直接编辑"}
      style={style}
      onClick={trigger === "click" ? startEditing : undefined}
      onDoubleClick={trigger === "dblclick" ? startEditing : undefined}
    >
      {content}
    </span>
  );
}
