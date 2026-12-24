import { DeckMetaSchema, DeckSchema, deckToMeta, type Deck } from "./schema";
import { SAMPLE_DECKS } from "./sampleDecks";
import type { AnnaHostClient } from "./hostClient";

const indexKey = "decks/index";
function key(id: string) {
  if (!id || id.includes("/") || id.includes("..") || id === "index") throw new Error("项目 ID 无效");
  return `decks/${id}`;
}

export class DeckStorageRepo {
  private pending: Promise<void> = Promise.resolve();
  constructor(private host: AnnaHostClient) {}

  private serialize<T>(operation: () => Promise<T>) {
    const task = this.pending.then(operation);
    this.pending = task.then(() => {}, () => {});
    return task;
  }

  async listMetas() {
    const raw = await this.host.storageGet(indexKey);
    return raw === undefined ? [] : DeckMetaSchema.array().parse(raw);
  }

  async loadDeck(id: string) {
    const raw = await this.host.storageGet(key(id));
    if (raw === undefined) return undefined;
    const deck = DeckSchema.parse(raw);
    if (deck.id !== id) throw new Error("项目 ID 不匹配");
    return deck;
  }

  saveDeck(input: Deck) {
    const deck = DeckSchema.parse(input);
    return this.serialize(async () => {
      const metas = (await this.listMetas()).filter(meta => meta.id !== deck.id);
      metas.unshift(deckToMeta(deck));
      metas.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const index = DeckMetaSchema.array().parse(metas);
      await this.host.storageSet(key(deck.id), deck);
      await this.host.storageSet(indexKey, index);
    });
  }

  deleteDeck(id: string) {
    return this.serialize(async () => {
      const path = key(id);
      const metas = await this.listMetas();
      await this.host.storageSet(indexKey, metas.filter(meta => meta.id !== id));
      await this.host.storageDelete(path);
    });
  }

  async bootstrapDecks(samples: readonly Deck[] = SAMPLE_DECKS) {
    const metas = await this.listMetas();
    const decks = (await Promise.all(metas.map(meta => this.loadDeck(meta.id))))
      .filter((deck): deck is Deck => !!deck);
    if (decks.length) return decks;
    for (const sample of samples) await this.saveDeck(sample);
    return samples.map(deck => DeckSchema.parse(deck));
  }
}
