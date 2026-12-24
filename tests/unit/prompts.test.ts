import { expect, it } from "vitest";
import { buildOutlinePrompt, buildSlidesPrompt, buildRefineSlidePrompt } from "../../src/engine/prompts";
import { SlideLayoutSchema, createEmptySlide } from "../../src/engine/schema";

it("大纲和逐页输出包含指定格式与约束", () => {
  expect(buildOutlinePrompt({ topic: "RFC", scenario: "rfc", slideCount: 5 })).toContain("严格 JSON");
  const prompt = buildSlidesPrompt({ title: "RFC", scenario: "rfc", outline: [] });
  for (const term of [...SlideLayoutSchema.options, "NDJSON", "notes", "双引号", "18 行", "5 条"]) {
    expect(prompt).toContain(term);
  }
});

it("微调只序列化当前页", () => {
  const input = { deckTitle: "RFC", slide: createEmptySlide("code", "s1"), instruction: "精简" };
  const prompt = buildRefineSlidePrompt({ ...input, ...{ history: "PRIVATE" } });
  expect(prompt).not.toContain("PRIVATE");
  expect(prompt.endsWith(JSON.stringify(input))).toBe(true);
});
