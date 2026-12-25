import type { AnnaHostClient } from "./hostClient";
import { SlideImageSchema, type Deck, type SlideImage } from "./schema";

export async function fetchImagePricing(host: AnnaHostClient) {
  const { models, remainingCU } = await host.llmCatalog("image_gen");
  const model = models.find(m => m.isUserPreferred) ?? models.find(m => m.isPlatformDefault) ?? models[0];
  return { model, estimatedCU: model?.estimatedCU, remainingCU };
}

export async function requestSlideImage(host: AnnaHostClient, options: {
  prompt: string; aspectRatio: SlideImage["aspectRatio"]; idempotencyKey: string;
  pollIntervalMs?: number; maxPolls?: number;
}) {
  const { prompt, aspectRatio, idempotencyKey, pollIntervalMs = 1000, maxPolls = 30 } = options;
  if (!prompt.trim() || prompt.length > 600 || !idempotencyKey.trim() ||
      !Number.isSafeInteger(maxPolls) || maxPolls < 1 || maxPolls > 30 ||
      !Number.isFinite(pollIntervalMs) || pollIntervalMs < 0) throw new Error("配图参数无效");
  const { jobId } = await host.imageGenerateAsync({ prompt, n: 1, aspect_ratio: aspectRatio, idempotencyKey });
  for (let i = 0; i < maxPolls; i++) {
    if (i && pollIntervalMs) await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
    const job = await host.imageGetJob(jobId);
    if (job.jobId !== jobId) throw new Error("任务编号不匹配");
    if (["failed", "cancelled", "canceled", "error"].includes(job.state.toLowerCase())) throw new Error("生图失败");
    if (["success", "succeeded", "completed", "done"].includes(job.state.toLowerCase())) {
      const first = job.images[0];
      if (!first) throw new Error("任务未返回图片");
      return {
        image: SlideImageSchema.parse({ r2Key: first.r2Key, prompt, aspectRatio }),
        previewUrl: first.url, billedCU: job.billedCostCU ?? 0
      };
    }
  }
  throw new Error("配图轮询超时，请稍后重试");
}

export async function resolveDeckImageUrls(host: AnnaHostClient, deck: Deck) {
  const urls: Record<string, string> = Object.create(null);
  const keys: string[] = [];
  for (const slide of deck.slides) {
    if (!slide.image) continue;
    if (slide.image.dataUrl) {
      urls[slide.id] = slide.image.dataUrl;
    } else if (slide.image.r2Key && !keys.includes(slide.image.r2Key)) {
      keys.push(slide.image.r2Key);
    }
  }
  if (!keys.length) return urls;
  const signed = new Map((await host.imageResign(keys)).map(item => [item.r2Key, item.url]));
  for (const slide of deck.slides) {
    const key = slide.image?.r2Key;
    const url = key && !slide.image?.dataUrl ? signed.get(key) : undefined;
    if (url) urls[slide.id] = url;
  }
  return urls;
}
