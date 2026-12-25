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

const id = z.string().min(1);
const cu = z.number().finite().nonnegative().optional();
const publication = z.object({ pub_id: id, url: z.string().url().refine(url => /^https?:/i.test(url)) });
const catalog = z.object({
  models: z.array(z.object({
    modelName: id,
    displayName: id,
    estimatedCU: cu,
    isUserPreferred: z.boolean().optional(),
    isPlatformDefault: z.boolean().optional(),
    pricing: z.object({ cuPerImage: cu }).optional()
  })),
  remainingCU: cu,
  quota: z.object({ remainingCU: cu }).optional()
});
const job = z.object({ jobId: id, state: id, estimatedCostCU: cu });
const images = z.array(z.object({ r2Key: id, url: z.string().refine(url => /^(https:\/\/|data:image\/(?:png|jpeg|gif|webp|svg\+xml)(?:;base64)?,)/i.test(url)).nullable(), expiresIn: cu }));
const status = z.object({ jobId: id, state: id, billedCostCU: cu, images: images.default([]) });

export interface AnnaHostClient {
  uploadFileBytes(path: string, contentType: string, bytes: Uint8Array): Promise<{ path: string; etag?: string }>;
  filesDownload(path: string, filename?: string): Promise<void>;
  sharePublish(args: { paths: string[]; entry: string; title: string; description?: string; pub_id?: string }): Promise<z.infer<typeof publication>>;
  shareRevoke(pubId: string): Promise<void>;
  llmCatalog(serviceType: "image_gen"): Promise<z.infer<typeof catalog>>;
  imageGenerateAsync(args: { prompt: string; n?: number; aspect_ratio?: string; idempotencyKey?: string }): Promise<z.infer<typeof job>>;
  imageGetJob(jobId: string): Promise<z.infer<typeof status>>;
  imageResign(r2Keys: string[]): Promise<z.infer<typeof images>>;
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
  return {
    messages: req.messages,
    maxTokens: req.maxTokens,
    temperature: req.temperature,
    thinking: false as const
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

export function createHostClientFromRuntime(runtime: Runtime, putBytes: (url: string, contentType: string, bytes: Uint8Array, headers?: Record<string, string>) => Promise<string | void | unknown> =
  async (url, contentType, bytes, headers) => {
    const result = await fetch(url, {
      method: "PUT",
      headers: headers && Object.keys(headers).length ? headers : { "Content-Type": contentType },
      body: Uint8Array.from(bytes)
    });
    if (!result.ok) throw new Error("上传失败 " + result.status);
    return result.headers.get("etag") ?? undefined;
  }): AnnaHostClient {
  const complete = async (req: LlmRequest) => result(await runtime.llm.complete(request(req)));
  return {
    mode: "anna",
    async uploadFileBytes(path, contentType, bytes) {
      const init = z.object({
        put_url: id.optional(),
        upload_url: id.optional(),
        upload_id: id.optional(),
        headers: z.record(z.string()).optional()
      }).refine(v => Boolean(v.put_url || v.upload_url), "缺少上传地址").parse(
        await runtime.call("files", "upload_init", {
          path, content_type: contentType, size: bytes.byteLength
        })
      );
      const putResult = await putBytes((init.put_url ?? init.upload_url)!, contentType, bytes, init.headers);
      const putEtag = typeof putResult === "string" && putResult.trim() ? putResult.trim() : undefined;
      const finalizeArgs: Record<string, unknown> = { path, size_bytes: bytes.byteLength };
      if (init.upload_id) finalizeArgs.upload_id = init.upload_id;
      if (putEtag) finalizeArgs.etag = putEtag;
      const final = await runtime.call("files", "upload_finalize", finalizeArgs);
      const { etag } = z.object({ etag: id.optional() }).parse(final ?? {});
      return { path, etag: etag ?? putEtag };
    },
    async filesDownload(path, filename) { await runtime.call("files", "download", { path, filename }); },
    async sharePublish(args) { return publication.parse(await runtime.call("share", "publish", args)); },
    async shareRevoke(pub_id) { await runtime.call("share", "revoke", { pub_id }); },
    async llmCatalog(serviceType) {
      const parsed = catalog.parse(await runtime.call("llm", "catalog", { serviceType }));
      return {
        models: parsed.models.map(m => ({ ...m, estimatedCU: m.estimatedCU ?? m.pricing?.cuPerImage })),
        remainingCU: parsed.remainingCU ?? parsed.quota?.remainingCU
      };
    },
    async imageGenerateAsync(args) { return job.parse(await runtime.call("image", "generateAsync", args)); },
    async imageGetJob(jobId) { return status.parse(await runtime.call("image", "getJob", { jobId })); },
    async imageResign(r2Keys) {
      const raw = await runtime.call("image", "resign", { r2Keys });
      return images.parse(Array.isArray(raw) ? raw : z.object({ images }).parse(raw).images);
    },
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
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        if ("exists" in raw) {
          const res = z.object({ exists: z.boolean(), value: z.unknown() }).parse(raw);
          return res.exists ? res.value : undefined;
        }
        if ("value" in raw && Object.keys(raw).every(k => [
          "value", "key", "etag", "size_bytes", "metadata", "tags", "created_at", "updated_at", "ttl_seconds", "version"
        ].includes(k))) {
          const val = (raw as { value: unknown }).value;
          return val ?? undefined;
        }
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
  const files = new Map<string, Uint8Array>();
  const shares = new Map<string, Uint8Array>();
  const jobs = new Map<string, string>();
  let sequence = 0;
  const preview = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#102445"/><circle cx="112" cy="32" r="20" fill="#67e8f9"/><path d="M0 90L65 20L145 90" fill="#2563eb"/></svg>');
  const store = new Map<string, unknown>();
  async function llmComplete(req: LlmRequest): Promise<LlmResult> {
    const prompt = request(req).messages[0].content;
    const input: unknown = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
    let text: string;
    if (prompt.startsWith("SlidePilot:outline")) {
      const { topic, slideCount } = z.object({
        topic: z.string().min(1), slideCount: z.number().int().min(2).max(15)
      }).parse(input);
      const outline = Array.from({ length: slideCount }, (_, i) => {
        const layout = SlideLayoutSchema.options[i % 7];
        return { id: `mock-${i}`, title: i ? `${topic.slice(0, 60)} · ${layout}` : topic.slice(0, 80),
          layout, summary: `介绍${topic.slice(0, 80)}的${layout}设计` };
      });
      text = JSON.stringify({ title: topic.slice(0, 120), outline });
    } else if (prompt.startsWith("SlidePilot:slides")) {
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
    async uploadFileBytes(path, _, bytes) {
      files.set(path, bytes.slice());
      return { path, etag: "mock-" + ++sequence };
    },
    async filesDownload(path) { if (!files.has(path)) throw new Error("文件不存在"); },
    async sharePublish(args) {
      const bytes = files.get(args.entry);
      if (!bytes) throw new Error("分享入口不存在");
      const pub_id = args.pub_id ?? "mock-" + ++sequence;
      shares.set(pub_id, bytes);
      return { pub_id, url: "https://mock.invalid/" + encodeURIComponent(pub_id) };
    },
    async shareRevoke(id) { shares.delete(id); },
    async llmCatalog() {
      return { models: [{ modelName: "mock-image", displayName: "Mock SVG", estimatedCU: 0 }], remainingCU: 250 };
    },
    async imageGenerateAsync(args) {
      const key = args.idempotencyKey ?? String(++sequence);
      const jobId = jobs.get(key) ?? "job-" + ++sequence;
      jobs.set(key, jobId);
      return { jobId, state: "queued", estimatedCostCU: 0 };
    },
    async imageGetJob(jobId) {
      return { jobId, state: "succeeded", billedCostCU: 0, images: [{ r2Key: "mock/" + jobId, url: preview }] };
    },
    async imageResign(keys) { return keys.map(r2Key => ({ r2Key, url: preview })); },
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
