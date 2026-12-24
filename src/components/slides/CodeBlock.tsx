import { useMemo } from "react";
import Prism from "prismjs";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-go";
import "prismjs/components/prism-python";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-json";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-diff";
import type { SlideCode, ThemeTokens } from "../../engine/schema";
import { AutoFit } from "./AutoFit";
import { luminance } from "./themeVars";

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  typescript: "typescript",
  js: "javascript",
  jsx: "javascript",
  javascript: "javascript",
  mjs: "javascript",
  go: "go",
  golang: "go",
  py: "python",
  python: "python",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  bash: "bash",
  sql: "sql",
  postgres: "sql",
  json: "json",
  yml: "yaml",
  yaml: "yaml",
  diff: "diff",
  patch: "diff"
};

const LANGUAGE_LABELS: Record<string, string> = {
  typescript: "TS",
  javascript: "JS",
  go: "GO",
  python: "PY",
  bash: "BASH",
  sql: "SQL",
  json: "JSON",
  yaml: "YAML",
  diff: "DIFF"
};

export const SUPPORTED_CODE_LANGUAGES = [
  "typescript",
  "javascript",
  "go",
  "python",
  "bash",
  "sql",
  "json",
  "yaml",
  "diff"
] as const;

export function resolveLanguage(lang: string): string {
  return LANGUAGE_ALIASES[lang.trim().toLowerCase()] ?? "plain";
}

interface Segment {
  text: string;
  className: string;
}

/** Flattens Prism's nested token stream into per-line segments (no innerHTML). */
function tokenizeLines(code: string, language: string): Segment[][] {
  const grammar = language === "plain" ? undefined : Prism.languages[language];
  const stream: Array<string | Prism.Token> = grammar ? Prism.tokenize(code, grammar) : [code];
  const lines: Segment[][] = [[]];

  const pushText = (text: string, className: string) => {
    const parts = text.split("\n");
    parts.forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (part) lines[lines.length - 1].push({ text: part, className });
    });
  };

  const walk = (node: Prism.TokenStream, classes: string) => {
    if (typeof node === "string") {
      pushText(node, classes);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((child) => walk(child, classes));
      return;
    }
    const alias = node.alias ? (Array.isArray(node.alias) ? node.alias.join(" ") : node.alias) : "";
    walk(node.content, `${classes} token ${node.type} ${alias}`.trim());
  };

  stream.forEach((node) => walk(node, ""));
  return lines;
}

interface CodeBlockProps {
  code: SlideCode;
  theme: ThemeTokens;
}

/** macOS-terminal style code card with filename bar, language tag and line focus. */
export function CodeBlock({ code, theme }: CodeBlockProps) {
  const language = resolveLanguage(code.language);
  const snippet = code.snippet.replace(/\t/g, "  ").replace(/\s+$/, "");
  const lines = useMemo(() => tokenizeLines(snippet, language), [snippet, language]);
  const highlight = useMemo(() => new Set(code.highlightLines ?? []), [code.highlightLines]);
  const scheme = luminance(theme.codeBg) > 0.45 ? "light" : "dark";
  const label = LANGUAGE_LABELS[language] ?? code.language.toUpperCase().slice(0, 8);

  return (
    <div className="sd-term">
      <div className="sd-term-bar">
        <span className="sd-term-dots" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        <span className="sd-term-file">{code.filename || "untitled"}</span>
        <span className="sd-term-lang">{label}</span>
      </div>
      <AutoFit className="sd-term-body sd-term-fit" min={0.66}>
        <pre className="sd-code" data-scheme={scheme} aria-label={`${label} code`}>
          {lines.map((segments, i) => {
            const n = i + 1;
            return (
              <div key={n} className="sd-line" data-hl={highlight.has(n) ? "" : undefined}>
                <span className="sd-ln">{n}</span>
                <span className="sd-lc">
                  {segments.length === 0
                    ? " "
                    : segments.map((s, j) =>
                        s.className ? (
                          <span key={j} className={s.className}>
                            {s.text}
                          </span>
                        ) : (
                          <span key={j}>{s.text}</span>
                        )
                      )}
                </span>
              </div>
            );
          })}
        </pre>
      </AutoFit>
    </div>
  );
}
