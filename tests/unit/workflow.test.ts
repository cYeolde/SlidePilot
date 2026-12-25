import { expect, it, vi } from "vitest";
import { createStandaloneMockClient, createHostClientFromRuntime } from "../../src/engine/hostClient";
import { SlidePilotWorkflow } from "../../src/engine/workflow";

const input = { topic: "网关", scenario: "rfc" as const, slideCount: 9 };

it("并发防重、停止保留已生成页、单页微调与预算", async () => {
  const host = createStandaloneMockClient();
  const stream = vi.spyOn(host, "llmStream");
  const flow = new SlidePilotWorkflow(host);
  const task = flow.generateOutline(input);
  await expect(flow.generateOutline(input)).rejects.toThrow("进行中");
  const outline = await task;
  const pages = await flow.generateSlides({ ...outline, scenario: input.scenario }, () => flow.cancel());
  expect(pages.cancelled).toBe(true);
  expect(pages.slides).toHaveLength(1);
  const slide = await flow.refineSlide({ deckTitle: outline.title, slide: pages.slides[0], instruction: "补充说明" });
  expect(slide.notes).toBe("补充说明");
  expect(stream.mock.calls.map(([req]) => req.maxTokens)).toEqual([1980, 4800, 1400]);
  expect(stream.mock.calls.every(([req]) => req.thinking === false)).toBe(true);
});

it("终结帧省略文本时保留 token，计入 CU 并标记截断", async () => {
  const host = createHostClientFromRuntime({
    call: vi.fn(), on: vi.fn(),
    llm: {
      complete: vi.fn(),
      async *stream() {
        yield { event: "model_token", text: '{"title":"页"}' };
        yield { event: "complete", stopReason: "maxTokens", _meta: { textOmitted: true, quotaConsumed: 2 } };
      }
    }
  });
  const flow = new SlidePilotWorkflow(host);
  const result = await flow.generateSlides({ scenario: "rfc", title: "RFC", outline: [
    { id: "a", title: "页", layout: "cover", summary: "摘要" }
  ] });
  expect(result.truncated).toBe(true);
  expect(result.slides[0].title).toBe("页");
  expect(flow.usage.totalCU).toBe(2);
});

it("普通错误不重试，释放锁", async () => {
  const host = createStandaloneMockClient();
  const stream = vi.spyOn(host, "llmStream").mockRejectedValueOnce(new Error("失败"));
  const flow = new SlidePilotWorkflow(host);
  await expect(flow.generateOutline(input)).rejects.toThrow("失败");
  expect(stream).toHaveBeenCalledTimes(1);
  expect((await flow.generateOutline(input)).outline).toHaveLength(9);
});
