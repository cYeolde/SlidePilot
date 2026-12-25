import { buildOutlinePrompt, buildSlidesPrompt, buildRefineSlidePrompt,
  type OutlineInput, type SlidesInput, type RefineInput } from "./prompts";
import { parseOutlineResponse, createNdjsonSlideParser, parseSingleSlide } from "./parser";
import type { AnnaHostClient } from "./hostClient";
import type { Slide } from "./schema";

export interface CuUsageSnapshot {
  totalCU: number;
  entries: { id: string; label: string; cu: number }[];
}

export class SlidePilotWorkflow {
  usage: CuUsageSnapshot = { totalCU: 0, entries: [] };
  private busy = false;
  private cancelled = false;
  constructor(private host: AnnaHostClient, private onUsage?: (usage: CuUsageSnapshot, mock: boolean) => void) {}

  cancel() {
    if (this.busy) this.cancelled = true;
  }

  private async run(label: string, content: string, maxTokens: number, onToken?: (token: string) => void) {
    if (this.busy) throw new Error("已有生成任务进行中");
    this.busy = true;
    this.cancelled = false;
    try {
      const result = await this.host.llmStream({
        messages: [{ role: "user", content }], maxTokens, thinking: false,
        temperature: onToken ? 0.35 : 0.3
      }, token => {
        if (!this.cancelled) onToken?.(token);
      });
      const cu = result._meta?.quotaConsumed ?? 0;
      const entry = { id: String(this.usage.entries.length + 1), label, cu };
      this.usage = { totalCU: this.usage.totalCU + cu, entries: [...this.usage.entries, entry] };
      this.onUsage?.(this.usage, result.model === "mock-model" || this.host.mode === "standalone");
      return result;
    } finally {
      this.busy = false;
    }
  }

  async generateOutline(input: OutlineInput) {
    const maxTokens = Math.min(2400, Math.max(1200, input.slideCount * 220));
    const result = await this.run("生成大纲", buildOutlinePrompt(input), maxTokens);
    if (this.cancelled) throw new Error("已停止");
    try {
      return parseOutlineResponse(result.text, input.topic);
    } catch (error) {
      if (result.stopReason === "maxTokens") {
        throw new Error("大纲输出过长被截断，请适当减少页数后重试");
      }
      throw error;
    }
  }

  async generateSlides(input: SlidesInput, onSlide?: (slide: Slide) => void) {
    const parser = createNdjsonSlideParser();
    const slides: Slide[] = [];
    const remaining = new Set(input.outline.map(item => item.id));
    const accept = (pages: Slide[]) => {
      for (const page of pages) {
        if (this.cancelled || slides.length >= input.outline.length) break;
        const id = remaining.has(page.id) ? page.id : remaining.values().next().value;
        if (!id) break;
        remaining.delete(id);
        const slide = { ...page, id };
        slides.push(slide);
        onSlide?.(slide);
      }
    };
    const result = await this.run("生成幻灯片", buildSlidesPrompt(input),
      input.outline.length > 8 ? 4800 : 3600, token => accept(parser.push(token)));
    accept(parser.flush());
    return { slides, cancelled: this.cancelled, truncated: result.stopReason === "maxTokens" };
  }

  async refineSlide(input: RefineInput) {
    const result = await this.run("单页微调", buildRefineSlidePrompt(input), 1400);
    if (this.cancelled) throw new Error("已停止");
    return { ...parseSingleSlide(result.text, input.slide.id), id: input.slide.id };
  }
}
