import { expect, it } from "vitest";
import { createNdjsonSlideParser, parseOutlineResponse, parseSingleSlide, stripMarkdownFences } from "../../src/engine/parser";

it("剥离围栏、跳过噪声并补全大纲 ID", () => {
  const item = { title: "标题", layout: "cover", summary: "摘要" };
  const raw = JSON.stringify({ title: "演示", outline: [item, item] });
  const wrapped = "说明 {}\n```json\n" + raw + "\n```\n结束";
  expect(stripMarkdownFences(wrapped)).not.toContain("```");
  expect(parseOutlineResponse(wrapped).outline.map(x => x.id)).toEqual(["outline-1", "outline-2"]);
  expect(() => parseOutlineResponse("{}")).toThrow();
});

it("逐字符解析转义和多行对象，跳过坏页与截断尾部", () => {
  const title = '引号"与反斜杠\\{ }';
  const raw = JSON.stringify({ title, layout: "code", code: { snippet: "a\nb" } }, null, 2);
  const parser = createNdjsonSlideParser();
  const pages = [...(raw + '\n{bad}\n{"title":"断页"\n{"title":"下一页"}\n{"id":')].flatMap(c => parser.push(c));
  expect(pages.map(p => p.title)).toEqual([title, "下一页"]);
  expect(parser.flush()).toEqual([]);
});

it("容错保留单页并限制要点，兼容外层 slide 包装", () => {
  const slide = parseSingleSlide(JSON.stringify({ layout: "invalid", bullets: Array(9).fill("a") }), "fallback");
  expect(slide.id).toBe("fallback");
  expect(slide.layout).toBe("bullets");
  expect(slide.bullets).toHaveLength(5);
  const wrapped = parseSingleSlide(JSON.stringify({
    deckTitle: "订单网关",
    slide: { id: "s1", layout: "cover", title: "订单网关", notes: "补充演讲备注" }
  }), "fallback");
  expect(wrapped.title).toBe("订单网关");
  expect(wrapped.notes).toBe("补充演讲备注");
});

it("大纲容错处理 null 副标题、超长字段、版式别名与截断尾部", () => {
  const messy = JSON.stringify({
    title: "SlidePilot 架构方案".repeat(12),
    subtitle: null,
    outline: [
      { id: "s1", title: "封面", layout: "intro", summary: "超长摘要".repeat(80) },
      { id: "s2", title: "系统架构", layout: "diagram", description: "架构说明" },
      { id: "s3", title: "演进路线", layout: "roadmap", summary: "" }
    ]
  });
  const parsed = parseOutlineResponse(messy);
  expect(parsed.title.length).toBeLessThanOrEqual(120);
  expect(parsed.subtitle).toBeUndefined();
  expect(parsed.outline.map(o => o.layout)).toEqual(["cover", "architecture", "timeline"]);
  expect(parsed.outline[0].summary.length).toBeLessThanOrEqual(200);
  expect(parsed.outline[1].summary).toBe("架构说明");
  expect(parsed.outline[2].summary).toBe("演进路线");

  const truncated = '{"title":"SlidePilot","outline":[{"id":"s1","title":"封面","layout":"cover","summary":"概述"},{"id":"s2","title":"架构","layout":"architecture","summary":"主链路"},{"id":"s3","title":"被截断';
  const recovered = parseOutlineResponse(truncated, "兜底标题");
  expect(recovered.title).toBe("SlidePilot");
  expect(recovered.outline).toHaveLength(2);
  expect(recovered.outline[1].layout).toBe("architecture");
});
