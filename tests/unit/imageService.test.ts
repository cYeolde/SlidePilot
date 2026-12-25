import { expect, it, vi } from "vitest";
import { createStandaloneMockClient } from "../../src/engine/hostClient";
import { fetchImagePricing, requestSlideImage, resolveDeckImageUrls } from "../../src/engine/imageService";
import { SAMPLE_DECKS } from "../../src/engine/sampleDecks";

const options = { prompt: "网关", aspectRatio: "16:9" as const, idempotencyKey: "one", pollIntervalMs: 0 };
it("询价、生成、仅存图片标识和重签", async () => {
  const host = createStandaloneMockClient();
  expect(await fetchImagePricing(host)).toMatchObject({ estimatedCU: 0, remainingCU: 250 });
  const { image, previewUrl, billedCU } = await requestSlideImage(host, options);
  expect(billedCU).toBe(0);
  expect(image).toEqual({ r2Key: expect.any(String), prompt: options.prompt, aspectRatio: "16:9" });
  const deck = structuredClone(SAMPLE_DECKS[0]);
  deck.slides.forEach(s => s.image = image);
  const resign = vi.spyOn(host, "imageResign");
  expect((await resolveDeckImageUrls(host, deck))[deck.slides[0].id]).toBe(previewUrl);
  expect(resign).toHaveBeenCalledExactlyOnceWith([image.r2Key]);
});
it("轮询上限", async () => {
  const host = createStandaloneMockClient();
  const poll = vi.spyOn(host, "imageGetJob").mockResolvedValue({ jobId: "job-1", state: "queued", images: [] });
  await expect(requestSlideImage(host, options)).rejects.toThrow("超时");
  expect(poll).toHaveBeenCalledTimes(30);
});
