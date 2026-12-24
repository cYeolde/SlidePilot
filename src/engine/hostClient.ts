import { z } from "zod";
import { SlideSchema, OutlineItemSchema, createEmptySlide, EntryPayloadSchema, SlideLayoutSchema, type EntryPayload } from "./schema";

export type LlmRequest = {
  messages: { role: "user"; content: string }[];
  maxTokens: number;
  temperature?: number;
  thinking?: false;
};

const response = z.object({
  content: z.object({ text: z.string().optional() }).optional(),
  usage: z.unknown().optional(),
  stopReason: z.string().optional(),
  model: z.string().optional(),
  _meta: z.object({ quotaConsumed: z.number().nonnegative().optional(), textOmitted: z.boolean().optional() }).optional()
});
export type LlmResult = z.infer<typeof response> & { text: string };

export interface AnnaHostClient {
  mode: "anna" | "standalone";
  llmStream(req: LlmRequest, onToken: (token: string) => void): Promise<LlmResult>;
  llmComplete(req: LlmRequest): Promise<LlmResult>;
  storageGet(key: string): Promise<unknown>;
  storageSet(key: string, value: unknown): Promise<void>;
  storageDelete(key: string): Promise<void>;
  storageList(prefix?: string): Promise<string[]>;
  windowSetTitle(title: string): Promise<void>;
  getEntryPayload(): EntryPayload | undefined;
  onEntryPayload(cb: (payload: EntryPayload) => void): () => void;
}

interface Runtime {
  entryPayload?: unknown;
  on(name: string, cb: (value: unknown) => void): (() => void) | void;
  call(ns: string, method: string, args: unknown): Promise<unknown>;
  llm: {
    complete(req: LlmRequest): Promise<unknown>;
    stream?(req: LlmRequest): AsyncIterable<unknown>;
  };
}

function request(req: LlmRequest) {
  if (!Number.isSafeInteger(req.maxTokens) || req.maxTokens <= 0) throw new Error("maxTokens 无效");
  // CLI fixture 匹配器优先读取顶层 content，messages 数组会被转成 [object Object]。
  const local = typeof location !== "undefined" && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  return {
    ...req, thinking: false as const,
    ...(local && { content: req.messages[0].content })
  };
}

function result(raw: unknown, tokens = ""): LlmResult {
  const frame = response.parse(raw);
  const text = tokens || frame.content?.text;
  if (!text) throw new Error("模型未返回文本");
  return { ...frame, text };
}

function payload(value: unknown) {
  const parsed = EntryPayloadSchema.safeParse(value);
  if (parsed.success && Object.keys(parsed.data).length) return parsed.data;
}

export function createHostClientFromRuntime(runtime: Runtime): AnnaHostClient {
  const complete = async (req: LlmRequest) => result(await runtime.llm.complete(request(req)));
  return {
    mode: "anna",
    llmComplete: complete,
    async llmStream(req, onToken) {
      let tokens = "";
      try {
        if (runtime.llm.stream) {
          for await (const raw of runtime.llm.stream(request(req))) {
            const frame = z.object({ event: z.string(), code: z.unknown(), message: z.string().optional() }).parse(raw);
            if (frame.event === "error") throw Object.assign(new Error(frame.message), { code: frame.code });
            if (frame.event === "complete") {
              const final = result(raw, tokens);
              if (!tokens) onToken(final.text);
              return final;
            }
            if (frame.event === "model_token") {
              const token = z.object({ text: z.string() }).parse(raw).text;
              tokens += token;
              onToken(token);
            }
          }
          throw new Error("流缺少 complete 帧");
        }
      } catch (error) {
        const code = String((error as { code?: unknown })?.code);
        if (tokens || !["-32601", "not_implemented"].includes(code)) throw error;
      }
      const final = await complete(req);
      onToken(final.text);
      return final;
    },
    async storageGet(key) {
      const raw = await runtime.call("storage", "get", { key });
      if (raw && typeof raw === "object" && "exists" in raw) {
        const res = z.object({ exists: z.boolean(), value: z.unknown() }).parse(raw);
        return res.exists ? res.value : undefined;
      }
      return raw ?? undefined;
    },
    async storageSet(key, value) { await runtime.call("storage", "set", { key, value }); },
    async storageDelete(key) { await runtime.call("storage", "delete", { key }); },
    async storageList(prefix = "") {
      const keys: string[] = [];
      let cursor: string | undefined;
      do {
        const page = z.object({
          items: z.array(z.object({ key: z.string() })),
          next_cursor: z.string().nullish()
        }).parse(await runtime.call("storage", "list", { prefix, cursor }));
        keys.push(...page.items.map(item => item.key));
        cursor = page.next_cursor ?? undefined;
      } while (cursor);
      return keys;
    },
    async windowSetTitle(title) { await runtime.call("window", "set_title", { title }); },
    getEntryPayload: () => payload(runtime.entryPayload),
    onEntryPayload(cb) {
      return runtime.on("entry_payload", raw => {
        const entry = payload(raw);
        if (entry) cb(entry);
      }) ?? (() => {});
    }
  };
}

export function createStandaloneMockClient(): AnnaHostClient {
  const store = new Map<string, unknown>();
  async function llmComplete(req: LlmRequest): Promise<LlmResult> {
    const prompt = request(req).messages[0].content;
    const input: unknown = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
    let text: string;
    if (prompt.startsWith("SpecDeck:outline")) {
      const { topic, slideCount } = z.object({
        topic: z.string().min(1), slideCount: z.number().int().min(2).max(15)
      }).parse(input);
      const outline = Array.from({ length: slideCount }, (_, i) => {
        const layout = SlideLayoutSchema.options[i % 7];
        return { id: `mock-${i}`, title: i ? `${topic.slice(0, 60)} · ${layout}` : topic.slice(0, 80),
          layout, summary: `介绍${topic.slice(0, 80)}的${layout}设计` };
      });
      text = JSON.stringify({ title: topic.slice(0, 120), outline });
    } else if (prompt.startsWith("SpecDeck:slides")) {
      text = z.object({ outline: OutlineItemSchema.array() }).parse(input).outline.map(item =>
        JSON.stringify({ ...createEmptySlide(item.layout, item.id), title: item.title, notes: item.summary })
      ).join("\n");
    } else {
      const { slide, instruction } = z.object({ slide: SlideSchema, instruction: z.string() }).parse(input);
      text = JSON.stringify({ ...slide, notes: instruction.slice(0, 1200) });
    }
    return { text, model: "mock-model", stopReason: "endTurn", _meta: { quotaConsumed: 0 } };
  }
  return {
    mode: "standalone",
    llmComplete,
    async llmStream(req, onToken) {
      const final = await llmComplete(req);
      for (let i = 0; i < final.text.length; i += 96) {
        await new Promise(resolve => setTimeout(resolve, 12));
        onToken(final.text.slice(i, i + 96));
      }
      return final;
    },
    async storageGet(key) { return structuredClone(store.get(key)); },
    async storageSet(key, value) { store.set(key, structuredClone(value)); },
    async storageDelete(key) { store.delete(key); },
    async storageList(prefix = "") { return [...store.keys()].filter(key => key.startsWith(prefix)); },
    async windowSetTitle(title) { if (typeof document !== "undefined") document.title = title; },
    getEntryPayload: () => undefined,
    onEntryPayload: () => () => {}
  };
}

export async function connectHostClient() {
  try {
    const path = "/static/anna-apps/_sdk/latest/index.js";
    const sdk = await import(/* @vite-ignore */ path);
    return createHostClientFromRuntime(await sdk.AnnaAppRuntime.connect());
  } catch {
    return createStandaloneMockClient();
  }
}
