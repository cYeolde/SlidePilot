import { readFileSync } from "node:fs";
import { mountBundle } from "@anna-ai/cli/test";
import { expect, it } from "vitest";
import manifest from "../../manifest.json";
import { createHostClientFromRuntime } from "../../src/engine/hostClient";
import { DeckStorageRepo } from "../../src/engine/storageRepo";
import { SpecDeckWorkflow } from "../../src/engine/workflow";
import { SAMPLE_DECKS } from "../../src/engine/sampleDecks";

it("manifest 宿主存储、入口事件和 complete 降级链路", async () => {
  const harness = await mountBundle({ manifest });
  const { runtime, calls, events } = harness;
  const host = createHostClientFromRuntime(runtime);
  const repo = new DeckStorageRepo(host);
  await Promise.all(SAMPLE_DECKS.map(deck => repo.saveDeck(deck)));
  expect(await repo.listMetas()).toHaveLength(3);
  const deck = SAMPLE_DECKS[0];
  expect(await repo.loadDeck(deck.id)).toEqual(deck);
  await repo.deleteDeck(deck.id);
  expect(await repo.loadDeck(deck.id)).toBeUndefined();
  expect(await host.storageList("decks/")).toHaveLength(3);
  const topics: string[] = [];
  const off = host.onEntryPayload(value => topics.push(value.topic!));
  events.emit("entry_payload", { topic: 123 });
  events.emit("entry_payload", { topic: "网关" });
  off();
  expect(topics).toEqual(["网关"]);
  harness.mock("storage.get", () => ({ exists: false, value: "stale" }));
  expect(await host.storageGet("missing")).toBeUndefined();
  harness.mock("storage.get", () => ({ exists: true, value: false }));
  expect(await host.storageGet("flag")).toBe(false);

  harness.mock("llm.stream", () => { throw Object.assign(new Error("旧宿主"), { code: -32601 }); });
  const flow = new SpecDeckWorkflow(createHostClientFromRuntime({
    ...runtime,
    llm: {
      ...runtime.llm,
      async *stream(req) { yield await runtime.call("llm", "stream", req); }
    }
  }));
  const outline = deck.slides.slice(0, 5).map(s => ({ id: s.id, layout: s.layout, title: s.title, summary: "摘要" }));
  const replies = [JSON.stringify({ title: deck.title, outline }),
    deck.slides.slice(0, 5).map(s => JSON.stringify(s)).join("\n"), JSON.stringify(deck.slides[0])];
  harness.mock("llm.complete", () => ({ content: { text: replies.shift() }, _meta: { quotaConsumed: 1 } }));
  const result = await flow.generateOutline({ topic: topics[0], scenario: "rfc", slideCount: 5 });
  const pages = await flow.generateSlides({ ...result, scenario: "rfc" });
  expect(pages.slides).toHaveLength(5);
  await flow.refineSlide({ deckTitle: deck.title, slide: pages.slides[0], instruction: "精简" });
  expect(flow.usage.totalCU).toBe(3);
  expect(calls.byNs("llm.stream")).toHaveLength(3);
  expect(calls.byNs("llm.complete").map(c => c.args)).toMatchObject(
    [900, 3600, 1000].map(maxTokens => ({ maxTokens, thinking: false }))
  );
});

it("CLI fixture 可用于流式大纲、造页、截断与微调", async () => {
  const lines = readFileSync("fixtures/replies.jsonl", "utf8").trim().split("\n");
  const fixtures = lines.map(line => JSON.parse(line));
  const { runtime } = await mountBundle({ manifest });
  const flow = new SpecDeckWorkflow(createHostClientFromRuntime({
    ...runtime,
    llm: {
      ...runtime.llm,
      async *stream(req) {
        const prompt = req.messages[0].content;
        const fixture = fixtures.find(f => prompt.includes(f.match.contentIncludes));
        const { result } = fixture;
        yield { event: "model_token", text: result.content.text };
        yield { event: "complete", ...result };
      }
    }
  }));
  const scenario = "rfc" as const;
  const outline = await flow.generateOutline({ topic: "订单", scenario, slideCount: 5 });
  const pages = await flow.generateSlides({ ...outline, scenario });
  expect(pages.slides.map(s => s.layout)).toEqual(["cover", "architecture", "code", "metrics", "comparison"]);
  const partial = await flow.generateSlides({ ...outline, scenario, rawInput: "SpecDeck:slides:truncated" });
  expect(partial.truncated).toBe(true);
  expect(partial.slides).toHaveLength(1);
  expect((await flow.refineSlide({ deckTitle: outline.title, slide: pages.slides[0], instruction: "补充" })).notes).toContain("重复请求");
});
