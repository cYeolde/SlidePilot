import { readFileSync } from "node:fs";
import { mountBundle } from "@anna-ai/cli/test";
import { expect, it } from "vitest";
import manifest from "../../manifest.json";
import { createHostClientFromRuntime } from "../../src/engine/hostClient";
import { DeckStorageRepo } from "../../src/engine/storageRepo";
import { SlidePilotWorkflow } from "../../src/engine/workflow";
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
  harness.mock("storage.get", () => ({ value: null }));
  expect(await host.storageGet("legacy-missing")).toBeUndefined();
  harness.mock("storage.get", () => ({ value: ["ok"] }));
  expect(await host.storageGet("legacy-list")).toEqual(["ok"]);

  harness.mock("llm.stream", () => { throw Object.assign(new Error("旧宿主"), { code: -32601 }); });
  const flow = new SlidePilotWorkflow(createHostClientFromRuntime({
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
  for (const method of ["llm.stream", "llm.complete"]) {
    const requests = calls.byNs(method);
    expect(requests).toHaveLength(3);
    for (const { args } of requests) {
      if (!args || typeof args !== "object" || !("maxTokens" in args)) throw new Error("请求格式错误");
      expect(Object.keys(args).sort()).toEqual(["maxTokens", "messages", "temperature", "thinking"]);
      expect(args).toMatchObject({ thinking: false });
      expect(Number.isInteger(args.maxTokens)).toBe(true);
      expect(args.maxTokens).toBeGreaterThan(0);
    }
  }
  expect(calls.byNs("llm.complete").map(c => c.args)).toMatchObject(
    [1200, 3600, 1400].map(maxTokens => ({ maxTokens, thinking: false }))
  );
});

it("CLI fixture 可用于流式大纲、造页、截断与微调", async () => {
  const lines = readFileSync("fixtures/replies.jsonl", "utf8").trim().split("\n");
  const fixtures = lines.map(line => JSON.parse(line));
  const { runtime } = await mountBundle({ manifest });
  const flow = new SlidePilotWorkflow(createHostClientFromRuntime({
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
  const partial = await flow.generateSlides({ ...outline, scenario, rawInput: "SlidePilot:slides:truncated" });
  expect(partial.truncated).toBe(true);
  expect(partial.slides).toHaveLength(1);
  expect((await flow.refineSlide({ deckTitle: outline.title, slide: pages.slides[0], instruction: "补充" })).notes).toContain("重复请求");
});

import { publishDeckShare, revokeDeckShare } from "../../src/engine/shareBuilder";
import { fetchImagePricing, requestSlideImage, resolveDeckImageUrls } from "../../src/engine/imageService";

it("离线上传、下载、更新分享、撤销和配图", async () => {
  const harness = await mountBundle({ manifest });
  const fixtures = readFileSync("fixtures/replies.jsonl", "utf8").trim().split("\n").map(line => JSON.parse(line));
  for (const f of fixtures.filter(f => f.ns === "image" || f.method === "catalog")) {
    harness.mock(f.ns + "." + f.method, () => f.result);
  }
  harness.mock("files.upload_init", () => ({
    upload_id: "u-1",
    put_url: "mock:put",
    headers: { "Content-Type": "text/html" }
  }));
  harness.mock("files.upload_finalize", () => ({ etag: "tag" }));
  harness.mock("files.download", () => ({}));
  harness.mock("share.publish", () => ({ pub_id: "pub", url: "https://mock.invalid/pub" }));
  harness.mock("share.revoke", () => ({}));
  const host = createHostClientFromRuntime(harness.runtime, async (url, type, bytes) => {
    expect(url).toBe("mock:put");
    expect(type).toBe("text/html");
    expect(new TextDecoder().decode(bytes)).toContain("<!doctype html>");
    return '"etag-put"';
  });
  const deck = structuredClone(SAMPLE_DECKS[0]);
  const result = await publishDeckShare(deck, host);
  deck.share = { pubId: result.pub_id, url: result.url, publishedAt: deck.updatedAt };
  await publishDeckShare(deck, host);
  await host.filesDownload("shares/" + deck.id + "/index.html", "index.html");
  await revokeDeckShare(result.pub_id, host);
  expect(harness.calls.byNs("files.upload_init")).toHaveLength(2);
  expect(harness.calls.byNs("files.upload_finalize")).toHaveLength(2);
  expect(harness.calls.byNs("files.upload_finalize")[0].args).toMatchObject({ upload_id: "u-1", etag: '"etag-put"' });
  expect(harness.calls.byNs("files.download")).toHaveLength(1);
  expect(harness.calls.byNs("share.publish")[1].args).toMatchObject({ pub_id: "pub" });
  expect(harness.calls.byNs("share.revoke")).toHaveLength(1);
  expect(await fetchImagePricing(host)).toMatchObject({ remainingCU: 250, estimatedCU: 0 });
  harness.mock("llm.catalog", () => ({
    models: [
      { modelName: "expensive", displayName: "Expensive", isPlatformDefault: false, pricing: { cuPerImage: 81 } },
      { modelName: "default-img", displayName: "Default Img", isPlatformDefault: true, pricing: { cuPerImage: 31 } }
    ],
    quota: { remainingCU: 220.02 }
  }));
  expect(await fetchImagePricing(host)).toMatchObject({
    model: { modelName: "default-img" },
    estimatedCU: 31,
    remainingCU: 220.02
  });
  const generated = await requestSlideImage(host, { prompt: "网关", aspectRatio: "16:9", idempotencyKey: "test" });
  deck.slides[0].image = generated.image;
  expect((await resolveDeckImageUrls(host, deck))[deck.slides[0].id]).toBe(generated.previewUrl);
});
