import JSZip from "jszip";
import { expect, it } from "vitest";
import {
  composePromptInput,
  MAX_DOCUMENT_BYTES,
  parseDocumentBytes
} from "../../src/engine/documentParser";
import { buildPptxBytes } from "../../src/engine/pptxExporter";
import { SAMPLE_DECKS } from "../../src/engine/sampleDecks";

/** Build a minimal standards-compliant single-page PDF containing plain ASCII text. */
function makeMinimalPdf(text: string): Uint8Array {
  const escaped = text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const stream = `BT\n/F1 18 Tf\n72 720 Td\n(${escaped}) Tj\nET\n`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(body.length);
    body += obj;
  }
  const xrefStart = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return new TextEncoder().encode(body);
}

async function makeMinimalDocx(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>订单网关 RFC</w:t></w:r></w:p>
        <w:p><w:r><w:t>支持幂等写入 &amp; 异步削峰</w:t></w:r></w:p>
        <w:tbl><w:tr><w:tc><w:p><w:r><w:t>P99</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>42ms</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
      </w:body>
    </w:document>`);
  return zip.generateAsync({ type: "uint8array" });
}

it("本地解析 PDF（无外部 Worker / 零 CDN）并处理空白扫描页提示", async () => {
  const doc = await parseDocumentBytes("rfc-gateway.pdf", makeMinimalPdf("SlidePilot Distributed Gateway RFC 2026"));
  expect(doc.kind).toBe("pdf");
  expect(doc.pageCount).toBe(1);
  expect(doc.text).toContain("SlidePilot Distributed Gateway RFC 2026");
  expect(doc.warning).toBeUndefined();

  const blank = await parseDocumentBytes("scan.pdf", makeMinimalPdf(""));
  expect(blank.pageCount).toBe(1);
  expect(blank.warning).toContain("扫描图片版");
});

it("本地解析 DOCX（含标题层级、XML 实体与表格）", async () => {
  const doc = await parseDocumentBytes("spec.docx", await makeMinimalDocx());
  expect(doc.kind).toBe("docx");
  expect(doc.text).toContain("# 订单网关 RFC");
  expect(doc.text).toContain("支持幂等写入 & 异步削峰");
  expect(doc.text).toContain("P99 | 42ms");
});

it("本地解析 PPTX（回读 SlidePilot 导出的 .pptx 与备注）", async () => {
  const pptxBytes = await buildPptxBytes(SAMPLE_DECKS[0]);
  const doc = await parseDocumentBytes("existing.pptx", pptxBytes);
  expect(doc.kind).toBe("pptx");
  expect(doc.pageCount).toBe(SAMPLE_DECKS[0].slides.length);
  expect(doc.text).toContain(SAMPLE_DECKS[0].slides[0].title);
  expect(doc.text).toContain("备注：");
});

it("解析 Markdown、代码与 HTML，并拒绝超限或不支持格式", async () => {
  const md = await parseDocumentBytes("notes.md", new TextEncoder().encode("# 标题\n\n要点一"));
  expect(md.kind).toBe("markdown");
  expect(md.text).toBe("# 标题\n\n要点一");

  const code = await parseDocumentBytes("handler.ts", new TextEncoder().encode("export const ok = true;"));
  expect(code.kind).toBe("code");
  expect(code.text).toContain("```typescript");

  const html = await parseDocumentBytes("report.html", new TextEncoder().encode("<html><style>a{}</style><body><h1>复盘</h1><p>延迟下降</p></body></html>"));
  expect(html.kind).toBe("html");
  expect(html.text).toContain("复盘");
  expect(html.text).not.toContain("a{}");

  await expect(parseDocumentBytes("old.doc", new Uint8Array([1, 2, 3]))).rejects.toThrow(".docx");
  await expect(parseDocumentBytes("huge.txt", new Uint8Array(MAX_DOCUMENT_BYTES + 1))).rejects.toThrow("20 MB");
});

it("合成指令与多文档输入时保留用户要求并智能截断超长文本", async () => {
  const longText = "HEAD-SECTION\n" + "内容段落。".repeat(3000) + "\nTAIL-CONCLUSION";
  const doc = await parseDocumentBytes("long.txt", new TextEncoder().encode(longText));
  const composed = composePromptInput("面向 CTO 汇报，重点突出压测结论", [doc], 4000);
  expect(composed.topic).toBe("面向 CTO 汇报，重点突出压测结论");
  expect(composed.truncated).toBe(true);
  expect(composed.rawInput.length).toBeLessThanOrEqual(4000);
  expect(composed.rawInput).toContain("【用户要求】");
  expect(composed.rawInput).toContain("HEAD-SECTION");
  expect(composed.rawInput).toContain("TAIL-CONCLUSION");
  expect(composed.rawInput).toContain("省略");
});
