import JSZip from "jszip";

export type DocumentKind = "pdf" | "docx" | "pptx" | "markdown" | "html" | "code" | "text";

export interface ParsedDocument {
  id: string;
  name: string;
  kind: DocumentKind;
  sizeBytes: number;
  pageCount?: number;
  charCount: number;
  text: string;
  warning?: string;
}

export interface ComposedPromptInput {
  topic: string;
  rawInput: string;
  totalChars: number;
  truncated: boolean;
}

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
export const MAX_PDF_PAGES = 80;
export const MAX_PROMPT_CHARS = 12000;

export const ACCEPTED_DOCUMENT_EXTENSIONS = [
  ".pdf", ".docx", ".pptx",
  ".md", ".markdown", ".txt", ".rst", ".csv", ".tsv", ".log",
  ".json", ".yaml", ".yml", ".toml", ".xml", ".html", ".htm",
  ".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs", ".java", ".sql", ".sh"
] as const;

export const DOCUMENT_ACCEPT_ATTR = ACCEPTED_DOCUMENT_EXTENSIONS.join(",");

const CODE_LANGUAGES: Record<string, string> = {
  ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript",
  py: "python", go: "go", rs: "rust", java: "java", sql: "sql", sh: "bash",
  json: "json", yaml: "yaml", yml: "yaml", toml: "toml", xml: "xml"
};

let docSeq = 0;
function nextDocId() {
  docSeq += 1;
  return `doc-${Date.now().toString(36)}-${docSeq.toString(36)}`;
}

function getExtension(name: string) {
  const match = /\.([a-z0-9]+)$/i.exec(name.trim());
  return match ? match[1].toLowerCase() : "";
}

function stripExtension(name: string) {
  return name.trim().replace(/\.[^.]+$/, "") || "未命名文档";
}

function normalizeText(value: string) {
  return value
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodeXmlEntities(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#([0-9]+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replaceAll("&nbsp;", " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function extractXmlTextRuns(xml: string, tag: "w:t" | "a:t") {
  const prepared = xml
    .replace(/<(?:w|a):tab\b[^>]*\/>/g, "\t")
    .replace(/<(?:w|a):br\b[^>]*\/>/g, "\n");
  const pattern = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "g");
  let out = "";
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(prepared)) !== null) {
    out += decodeXmlEntities(match[1]);
  }
  return out;
}

function extractDocxParagraph(pXml: string) {
  const text = extractXmlTextRuns(pXml, "w:t").trim();
  if (!text) return "";
  const styleMatch = /<w:pStyle\b[^>]*w:val="([^"]+)"/i.exec(pXml);
  const style = styleMatch?.[1] ?? "";
  if (/^(?:Title|Heading1|标题\s*1|标题)$/i.test(style)) return `# ${text}`;
  if (/^(?:Subtitle|Heading2|标题\s*2)$/i.test(style)) return `## ${text}`;
  if (/^(?:Heading3|标题\s*3)$/i.test(style)) return `### ${text}`;
  return text;
}

async function extractDocx(bytes: Uint8Array) {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new Error("无法解析 .docx 文件，请确认文件未损坏且未加密");
  }
  const docEntry = zip.file("word/document.xml");
  if (!docEntry) throw new Error(".docx 缺少 word/document.xml 正文内容");
  const xml = await docEntry.async("string");

  // Walk tables and top-level paragraphs in document order
  const blocks: string[] = [];
  const tokenPattern = /<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g;
  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(xml)) !== null) {
    const chunk = match[0];
    if (chunk.startsWith("<w:tbl")) {
      const rows: string[] = [];
      const rowPattern = /<w:tr\b[\s\S]*?<\/w:tr>/g;
      let rowMatch: RegExpExecArray | null;
      while ((rowMatch = rowPattern.exec(chunk)) !== null) {
        const cells: string[] = [];
        const cellPattern = /<w:tc\b[\s\S]*?<\/w:tc>/g;
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellPattern.exec(rowMatch[0])) !== null) {
          const cellText = extractXmlTextRuns(cellMatch[0], "w:t").replace(/\s+/g, " ").trim();
          if (cellText) cells.push(cellText);
        }
        if (cells.length) rows.push(cells.join(" | "));
      }
      if (rows.length) blocks.push(rows.join("\n"));
    } else {
      const line = extractDocxParagraph(chunk);
      if (line) blocks.push(line);
    }
  }
  const text = normalizeText(blocks.join("\n\n"));
  const warning = text.length < 10 ? "未能从 .docx 提取到有效文字内容，请确认文档非纯图片" : undefined;
  return { text, warning };
}

async function extractPptx(bytes: Uint8Array) {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new Error("无法解析 .pptx 文件，请确认文件未损坏");
  }
  const slideNames = Object.keys(zip.files)
    .filter(name => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(/slide(\d+)\.xml$/i.exec(a)?.[1] ?? 0);
      const nb = Number(/slide(\d+)\.xml$/i.exec(b)?.[1] ?? 0);
      return na - nb;
    });
  if (!slideNames.length) throw new Error(".pptx 中未找到幻灯片页面");

  const sections: string[] = [];
  for (let i = 0; i < slideNames.length; i++) {
    const xml = await zip.file(slideNames[i])!.async("string");
    const lines: string[] = [];
    const paraPattern = /<a:p\b[\s\S]*?<\/a:p>/g;
    let paraMatch: RegExpExecArray | null;
    while ((paraMatch = paraPattern.exec(xml)) !== null) {
      const line = extractXmlTextRuns(paraMatch[0], "a:t").trim();
      if (line) lines.push(line);
    }
    const notesFile = zip.file(`ppt/notesSlides/notesSlide${i + 1}.xml`);
    if (notesFile) {
      const notesXml = await notesFile.async("string");
      const notesLines: string[] = [];
      let nMatch: RegExpExecArray | null;
      while ((nMatch = paraPattern.exec(notesXml)) !== null) {
        const line = extractXmlTextRuns(nMatch[0], "a:t").trim();
        if (line && !/^\d+$/.test(line)) notesLines.push(line);
      }
      if (notesLines.length) lines.push(`备注：${notesLines.join(" ")}`);
    }
    if (lines.length) sections.push(`## 第 ${i + 1} 页\n${lines.join("\n")}`);
  }
  const text = normalizeText(sections.join("\n\n"));
  const warning = text.length < 10 ? "未能从 .pptx 提取到有效文字内容" : undefined;
  return { text, pageCount: slideNames.length, warning };
}

let pdfRuntimePromise: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null = null;
function loadPdfJs() {
  if (!pdfRuntimePromise) {
    pdfRuntimePromise = Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.mjs")
    ]).then(([pdfjs, worker]) => {
      // Pre-register main-thread worker handler so pdf.js never spawns blob/external Workers (strict Anna CSP).
      (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
      return pdfjs;
    });
  }
  return pdfRuntimePromise;
}

function reconstructPdfPageLines(items: readonly unknown[]) {
  const lines: string[] = [];
  let current = "";
  let prevY: number | null = null;
  for (const raw of items) {
    if (!raw || typeof raw !== "object" || !("str" in raw)) continue;
    const item = raw as { str?: unknown; hasEOL?: unknown; transform?: unknown };
    const str = typeof item.str === "string" ? item.str : "";
    const y = Array.isArray(item.transform) && typeof item.transform[5] === "number"
      ? item.transform[5]
      : null;
    if (prevY !== null && y !== null && Math.abs(prevY - y) > 6 && current.trim()) {
      lines.push(current.trim());
      current = "";
    }
    if (str) {
      if (current && !current.endsWith(" ") && !str.startsWith(" ") && /[A-Za-z0-9]$/.test(current) && /^[A-Za-z0-9]/.test(str)) {
        current += " " + str;
      } else {
        current += str;
      }
    }
    if (item.hasEOL && current.trim()) {
      lines.push(current.trim());
      current = "";
      prevY = null;
    } else if (y !== null) {
      prevY = y;
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines.join("\n");
}

async function extractPdf(bytes: Uint8Array) {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: bytes.slice(),
    disableFontFace: true,
    useSystemFonts: true,
    verbosity: 0
  });
  let doc: Awaited<typeof loadingTask.promise>;
  try {
    doc = await loadingTask.promise;
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (/password/i.test(msg)) throw new Error("该 PDF 受密码保护，请先解除密码后再上传");
    throw new Error("无法解析该 PDF 文件，请确认文件未损坏");
  }
  try {
    const totalPages = doc.numPages;
    const limit = Math.min(totalPages, MAX_PDF_PAGES);
    const pages: string[] = [];
    for (let p = 1; p <= limit; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const pageText = reconstructPdfPageLines(content.items);
      if (pageText) {
        pages.push(limit > 1 ? `[第 ${p} 页]\n${pageText}` : pageText);
      }
    }
    const text = normalizeText(pages.join("\n\n"));
    let warning: string | undefined;
    if (totalPages > 0 && text.length < 20) {
      warning = "该 PDF 未提取到可选中文字（可能是扫描图片版），建议先 OCR 转文本或在上方补充要点";
    } else if (totalPages > MAX_PDF_PAGES) {
      warning = `PDF 共 ${totalPages} 页，已提取前 ${MAX_PDF_PAGES} 页`;
    }
    return { text, pageCount: totalPages, warning };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

function extractHtml(raw: string) {
  const cleaned = raw
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<\/(?:p|div|li|tr|h[1-6]|section|article|br)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return normalizeText(decodeXmlEntities(cleaned));
}

export async function parseDocumentBytes(name: string, bytes: Uint8Array, id = nextDocId()): Promise<ParsedDocument> {
  if (bytes.byteLength === 0) throw new Error(`「${name}」是空文件`);
  if (bytes.byteLength > MAX_DOCUMENT_BYTES) {
    throw new Error(`「${name}」超过 20 MB 上限，请精简后再上传`);
  }
  const ext = getExtension(name);
  if (ext === "doc") {
    throw new Error("暂不支持旧版二进制 .doc，请另存为 .docx 或 .pdf 后上传");
  }
  if (ext === "pdf") {
    const { text, pageCount, warning } = await extractPdf(bytes);
    return { id, name, kind: "pdf", sizeBytes: bytes.byteLength, pageCount, charCount: text.length, text, warning };
  }
  if (ext === "docx") {
    const { text, warning } = await extractDocx(bytes);
    return { id, name, kind: "docx", sizeBytes: bytes.byteLength, charCount: text.length, text, warning };
  }
  if (ext === "pptx") {
    const { text, pageCount, warning } = await extractPptx(bytes);
    return { id, name, kind: "pptx", sizeBytes: bytes.byteLength, pageCount, charCount: text.length, text, warning };
  }

  const decoded = new TextDecoder("utf-8").decode(bytes);
  if (ext === "html" || ext === "htm") {
    const text = extractHtml(decoded);
    return { id, name, kind: "html", sizeBytes: bytes.byteLength, charCount: text.length, text };
  }
  if (ext === "md" || ext === "markdown") {
    const text = normalizeText(decoded);
    return { id, name, kind: "markdown", sizeBytes: bytes.byteLength, charCount: text.length, text };
  }
  if (ext in CODE_LANGUAGES) {
    const raw = normalizeText(decoded);
    const lang = CODE_LANGUAGES[ext];
    const text = raw ? `\`\`\`${lang}\n${raw}\n\`\`\`` : "";
    return { id, name, kind: "code", sizeBytes: bytes.byteLength, charCount: raw.length, text };
  }
  if (["txt", "rst", "csv", "tsv", "log"].includes(ext) || !ext) {
    const text = normalizeText(decoded);
    return { id, name, kind: "text", sizeBytes: bytes.byteLength, charCount: text.length, text };
  }
  throw new Error(`暂不支持 .${ext} 格式；支持 PDF、DOCX、PPTX、Markdown、TXT、HTML 与常见代码文件`);
}

export async function parseDocumentFile(file: File): Promise<ParsedDocument> {
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error(`「${file.name}」超过 20 MB 上限，请精简后再上传`);
  }
  const buffer = await file.arrayBuffer();
  return parseDocumentBytes(file.name, new Uint8Array(buffer));
}

function smartTruncate(text: string, limit: number) {
  if (text.length <= limit) return { text, truncated: false };
  const marker = (omitted: number) => `\n\n[... 中间省略约 ${omitted} 字以控制长度与 CU 消耗 ...]\n\n`;
  const reserved = marker(text.length).length;
  const available = Math.max(200, limit - reserved);
  const headLen = Math.floor(available * 0.75);
  const tailLen = Math.max(0, available - headLen);
  const omitted = Math.max(1, text.length - headLen - tailLen);
  return {
    text: text.slice(0, headLen).trimEnd() + marker(omitted) + text.slice(text.length - tailLen).trimStart(),
    truncated: true
  };
}

function firstMeaningfulLine(text: string) {
  return text
    .split("\n")
    .map(line => line.trim().replace(/^#+\s*/, "").replace(/^\[第\s*\d+\s*页\]\s*/, ""))
    .find(line => line.length >= 2 && !line.startsWith("```"));
}

export function composePromptInput(
  instruction: string,
  documents: readonly ParsedDocument[],
  maxChars = MAX_PROMPT_CHARS
): ComposedPromptInput {
  const cleanInstruction = normalizeText(instruction);
  const nonEmptyDocs = documents.filter(doc => doc.text.trim().length > 0);
  const docTotalChars = nonEmptyDocs.reduce((sum, doc) => sum + doc.charCount, 0);
  const totalChars = cleanInstruction.length + docTotalChars;

  const topicSource =
    firstMeaningfulLine(cleanInstruction) ||
    (nonEmptyDocs[0] ? firstMeaningfulLine(nonEmptyDocs[0].text) || stripExtension(nonEmptyDocs[0].name) : "") ||
    (documents[0] ? stripExtension(documents[0].name) : "") ||
    "未命名演示";
  const topic = topicSource.slice(0, 200);

  if (!nonEmptyDocs.length) {
    const truncated = cleanInstruction.length > maxChars;
    return { topic, rawInput: cleanInstruction.slice(0, maxChars), totalChars, truncated };
  }

  const parts: string[] = [];
  let remaining = maxChars;
  if (cleanInstruction) {
    const header = `【用户要求】\n${cleanInstruction}`;
    const slice = header.slice(0, Math.min(header.length, Math.floor(maxChars * 0.35)));
    parts.push(slice);
    remaining -= slice.length + 2;
  }

  let truncated = cleanInstruction.length > Math.floor(maxChars * 0.35);
  const perDocBudget = Math.max(600, Math.floor(remaining / nonEmptyDocs.length));
  for (let i = 0; i < nonEmptyDocs.length; i++) {
    const doc = nonEmptyDocs[i];
    const label = `【上传文档：${doc.name}${doc.pageCount ? `（${doc.pageCount} 页）` : ""}】\n`;
    const budget = i === nonEmptyDocs.length - 1
      ? Math.max(300, remaining - label.length)
      : Math.max(300, Math.min(perDocBudget, remaining) - label.length);
    const result = smartTruncate(doc.text, budget);
    if (result.truncated) truncated = true;
    const section = label + result.text;
    parts.push(section);
    remaining -= section.length + 2;
    if (remaining <= 120 && i < nonEmptyDocs.length - 1) {
      truncated = true;
      break;
    }
  }

  const rawInput = parts.join("\n\n").slice(0, maxChars);
  return { topic, rawInput, totalChars, truncated };
}

export function formatCompactCount(count: number) {
  if (count >= 10000) return `${(count / 1000).toFixed(1)}k`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}
