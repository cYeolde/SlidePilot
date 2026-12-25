import Prism from "prismjs";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-go";
import "prismjs/components/prism-python";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-json";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-diff";

export interface CodeTokenRun {
  text: string;
  color: string;
  italic?: boolean;
  bold?: boolean;
}

const aliases = new Map([
  ["ts", "typescript"], ["tsx", "typescript"], ["js", "javascript"], ["jsx", "javascript"],
  ["mjs", "javascript"], ["golang", "go"], ["py", "python"], ["sh", "bash"],
  ["shell", "bash"], ["zsh", "bash"], ["postgres", "sql"], ["yml", "yaml"], ["patch", "diff"]
]);
const labels = new Map([
  ["typescript", "TS"], ["javascript", "JS"], ["python", "PY"], ["go", "GO"],
  ["bash", "BASH"], ["sql", "SQL"], ["json", "JSON"], ["yaml", "YAML"], ["diff", "DIFF"]
]);

function resolveLanguage(language: string) {
  const key = language.trim().toLowerCase();
  return aliases.get(key) ?? key;
}

export function codeLanguageLabel(language: string) {
  return labels.get(resolveLanguage(language)) ?? language.trim().toUpperCase().slice(0, 8);
}

const palette = new Map<string, string>();
for (const [color, types] of [
  ["6E7681", "comment prolog doctype cdata shebang"],
  ["9AA4B2", "punctuation"],
  ["FF7B72", "keyword atrule important rule selector interpolation-punctuation template-punctuation"],
  ["A5D6FF", "string char template-string attr-value regex url"],
  ["79C0FF", "number boolean constant symbol"],
  ["D2A8FF", "function function-variable"],
  ["FFA657", "class-name namespace tag builtin variable parameter"],
  ["7EE2B8", "property key attr-name"],
  ["C9D1D9", "operator entity"],
  ["3FB950", "inserted"], ["F85149", "deleted"]
]) {
  for (const type of types.split(" ")) palette.set(type, color);
}

export function tokenizeCodeLines(snippet: string, language: string): CodeTokenRun[][] {
  const key = resolveLanguage(language);
  const source = snippet.replace(/\r\n?/g, "\n").replaceAll("\t", "  ");
  const lines: CodeTokenRun[][] = [[]];
  const walk = (node: Prism.TokenStream, style: Omit<CodeTokenRun, "text">) => {
    if (typeof node === "string") {
      node.split("\n").forEach((text, index) => {
        if (index) lines.push([]);
        if (text) lines[lines.length - 1].push({ text, ...style });
      });
    } else if (Array.isArray(node)) {
      node.forEach(child => walk(child, style));
    } else {
      const next = { ...style };
      for (const type of [node.type, ...[node.alias ?? []].flat()]) {
        const color = palette.get(type);
        if (color) next.color = color;
        if (color === "6E7681" || type === "italic") next.italic = true;
        if (type === "bold") next.bold = true;
      }
      walk(node.content, next);
    }
  };
  walk(labels.has(key) ? Prism.tokenize(source, Prism.languages[key]) : source, { color: "E6EDF3" });
  return lines.map(line => line.length ? line : [{ text: " ", color: "E6EDF3" }]);
}
