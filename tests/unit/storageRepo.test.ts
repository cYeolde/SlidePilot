import { expect, it } from "vitest";
import { createStandaloneMockClient } from "../../src/engine/hostClient";
import { DeckStorageRepo } from "../../src/engine/storageRepo";
import { SAMPLE_DECKS } from "../../src/engine/sampleDecks";
import { applyDeckAction } from "../../src/app/deckActions";

it("偏好独立存储，拒绝非法字段及损坏数据", async () => {
  const host = createStandaloneMockClient();
  const repo = new DeckStorageRepo(host);
  expect(await repo.loadPrefs()).toEqual({});
  const { theme, id } = SAMPLE_DECKS[0];
  const prefs = { defaultTheme: theme, lastDeckId: id };
  await repo.savePrefs(prefs);
  expect(await host.storageGet("prefs/ui")).toEqual(prefs);
  expect(await new DeckStorageRepo(host).loadPrefs()).toEqual(prefs);
  const invalid = { ...prefs, extra: true };
  expect(() => repo.savePrefs(invalid)).toThrow();
  expect(() => repo.savePrefs({ lastDeckId: " " })).toThrow();
  await host.storageSet("prefs/ui", { defaultTheme: "invalid" });
  await expect(repo.loadPrefs()).rejects.toThrow();
});

it("项目重命名同步索引，删除后正文和索引均移除", async () => {
  const repo = new DeckStorageRepo(createStandaloneMockClient());
  const deck = SAMPLE_DECKS[0];
  const renamed = applyDeckAction(deck, { type: "setTitle", title: "新标题" });
  await Promise.all([repo.saveDeck(deck), repo.saveDeck(renamed)]);
  expect(await repo.listMetas()).toMatchObject([{ title: "新标题" }]);
  expect(await repo.loadDeck(deck.id)).toEqual(renamed);
  await repo.deleteDeck(deck.id);
  expect(await repo.listMetas()).toEqual([]);
  expect(await repo.loadDeck(deck.id)).toBeUndefined();
});
