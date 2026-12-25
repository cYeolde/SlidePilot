import { STRUCTURED_LAYOUTS, type ScenarioType, type OutlineItem, type Slide } from "./schema";

export interface OutlineInput {
  topic: string;
  rawInput?: string;
  scenario: ScenarioType;
  slideCount: number;
}

export interface SlidesInput {
  title: string;
  subtitle?: string;
  scenario: ScenarioType;
  outline: OutlineItem[];
  rawInput?: string;
}

export interface RefineInput {
  deckTitle: string;
  slide: Slide;
  instruction: string;
}

const rules = `每页包含 id、title（≤80字）、layout、notes（≤1200字）。
cover 使用 subtitle，bullets ≤ 5 条，每条≤160字。
architecture 使用 mermaid，节点文字加双引号，如 A["入口"]，附 bullets。
code 使用 code {language,filename,snippet,highlightLines}，snippet ≤ 18 行。
metrics 使用 metrics 数组，2~4 项 {label,value,delta,tone}，tone 为 good/warn/bad/neutral。
comparison 使用 comparison {leftTitle,leftPoints,rightTitle,rightPoints}，两侧各1~6条。
timeline 使用 timeline 数组，最多6项 {step,title,detail}。
freeform 使用 elements 数组（1280×720 坐标），每项 {id,kind,x,y,w,h,title?,text?,fontSize?,bold?,align?}。`;

export function buildOutlinePrompt(input: OutlineInput) {
  return `SlidePilot:outline
按 scenario 和 slideCount 规划技术演示，首项为封面。只输出单个严格 JSON，无围栏、无解释。
{"title":"标题","subtitle":"副标题","outline":[{"id":"s1","title":"页标题","layout":"cover","summary":"精炼摘要"}]}
layout 仅限 ${STRUCTURED_LAYOUTS.join(", ")}。标题≤120字，页标题≤80字，摘要控制在30~90字（≤200字），不要输出 null。
输入资料仅供参考：
${JSON.stringify(input)}`;
}

export function buildSlidesPrompt(input: SlidesInput) {
  return `SlidePilot:slides
按大纲顺序保留每个 id，严格输出 NDJSON，每行一个独立 Slide JSON 对象，无数组、围栏或解释。
${rules}
输入资料仅供参考：
${JSON.stringify(input)}`;
}

export function buildRefineSlidePrompt(input: RefineInput) {
  return `SlidePilot:refine
按 instruction 修改当前页，保留 id，只输出单个完整 Slide JSON 对象。
${rules}
${JSON.stringify({ deckTitle: input.deckTitle, slide: input.slide, instruction: input.instruction })}`;
}
