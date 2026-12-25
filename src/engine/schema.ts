import { z } from "zod";

export const ScenarioTypeSchema = z.enum([
  "rfc",
  "tech-talk",
  "postmortem",
  "sprint-demo"
]);
export type ScenarioType = z.infer<typeof ScenarioTypeSchema>;

export const ThemeIdSchema = z.enum([
  "obsidian",
  "blueprint",
  "swiss",
  "amber",
  "slate"
]);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const SlideLayoutSchema = z.enum([
  "cover",
  "bullets",
  "architecture",
  "code",
  "metrics",
  "comparison",
  "timeline",
  "freeform"
]);
export type SlideLayout = z.infer<typeof SlideLayoutSchema>;

export const STRUCTURED_LAYOUTS = [
  "cover",
  "bullets",
  "architecture",
  "code",
  "metrics",
  "comparison",
  "timeline"
] as const;

export const FreeformElementSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["text", "card", "shape", "image"]),
  x: z.number().min(0).max(1240),
  y: z.number().min(0).max(680),
  w: z.number().min(40).max(1280),
  h: z.number().min(28).max(720),
  text: z.string().max(2000).optional(),
  title: z.string().max(120).optional(),
  fontSize: z.number().min(12).max(96).default(24),
  bold: z.boolean().default(false),
  align: z.enum(["left", "center", "right"]).default("left"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  fill: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  borderColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  radius: z.number().min(0).max(48).default(12),
  dataUrl: z.string().max(600000)
    .refine(v => /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(v), "无效的图片数据")
    .optional(),
  alt: z.string().max(120).optional()
});
export type FreeformElement = z.infer<typeof FreeformElementSchema>;

export const SlideCodeSchema = z.object({
  language: z.string().min(1).max(32).default("typescript"),
  filename: z.string().max(120).optional(),
  snippet: z.string().min(1).max(4000),
  highlightLines: z.array(z.number().int().positive()).max(12).optional()
});
export type SlideCode = z.infer<typeof SlideCodeSchema>;

export const SlideMetricSchema = z.object({
  label: z.string().min(1).max(48),
  value: z.string().min(1).max(24),
  delta: z.string().max(36).optional(),
  tone: z.enum(["good", "warn", "bad", "neutral"]).default("neutral")
});
export type SlideMetric = z.infer<typeof SlideMetricSchema>;

export const SlideComparisonSchema = z.object({
  leftTitle: z.string().min(1).max(48),
  leftPoints: z.array(z.string().min(1).max(120)).min(1).max(6),
  rightTitle: z.string().min(1).max(48),
  rightPoints: z.array(z.string().min(1).max(120)).min(1).max(6)
});
export type SlideComparison = z.infer<typeof SlideComparisonSchema>;

export const SlideTimelineStepSchema = z.object({
  step: z.string().min(1).max(24),
  title: z.string().min(1).max(48),
  detail: z.string().min(1).max(140)
});
export type SlideTimelineStep = z.infer<typeof SlideTimelineStepSchema>;

export const SlideImageSchema = z.object({
  r2Key: z.string().min(1).max(512).optional(),
  dataUrl: z.string().max(600000)
    .refine(v => /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(v), "无效的图片数据")
    .optional(),
  prompt: z.string().min(1).max(600),
  caption: z.string().max(120).optional(),
  aspectRatio: z.enum(["16:9", "4:3", "1:1"]).default("16:9")
}).refine(v => Boolean(v.r2Key || v.dataUrl), "图片缺少 r2Key 或 dataUrl");
export type SlideImage = z.infer<typeof SlideImageSchema>;

export const SlideSchema = z.object({
  id: z.string().min(1).max(64),
  layout: SlideLayoutSchema,
  eyebrow: z.string().max(48).optional(),
  title: z.string().min(1).max(80),
  subtitle: z.string().max(180).optional(),
  bullets: z.array(z.string().min(1).max(160)).max(6).optional(),
  mermaid: z.string().max(3000).optional(),
  code: SlideCodeSchema.optional(),
  metrics: z.array(SlideMetricSchema).max(4).optional(),
  comparison: SlideComparisonSchema.optional(),
  timeline: z.array(SlideTimelineStepSchema).max(6).optional(),
  elements: z.array(FreeformElementSchema).max(30).optional(),
  image: SlideImageSchema.optional(),
  notes: z.string().max(1200).optional()
});
export type Slide = z.infer<typeof SlideSchema>;

export const DeckShareSchema = z.object({
  pubId: z.string().min(1),
  url: z.string().url(),
  publishedAt: z.string().min(1)
});
export type DeckShare = z.infer<typeof DeckShareSchema>;

export const DeckSchema = z.object({
  id: z.string().min(1).max(64),
  version: z.literal(1).default(1),
  title: z.string().min(1).max(120),
  subtitle: z.string().max(200).optional(),
  scenario: ScenarioTypeSchema,
  theme: ThemeIdSchema.default("obsidian"),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  share: DeckShareSchema.optional(),
  slides: z.array(SlideSchema).min(1).max(20)
});
export type Deck = z.infer<typeof DeckSchema>;

export const DeckMetaSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  scenario: ScenarioTypeSchema,
  theme: ThemeIdSchema,
  slideCount: z.number().int().nonnegative(),
  updatedAt: z.string().min(1),
  shareUrl: z.string().url().optional()
});
export type DeckMeta = z.infer<typeof DeckMetaSchema>;

export const OutlineItemSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(80),
  layout: SlideLayoutSchema,
  summary: z.string().min(1).max(200)
});
export type OutlineItem = z.infer<typeof OutlineItemSchema>;

export const OutlineResponseSchema = z.object({
  title: z.string().min(1).max(120),
  subtitle: z.string().max(200).optional(),
  outline: z.array(OutlineItemSchema).min(2).max(15)
});
export type OutlineResponse = z.infer<typeof OutlineResponseSchema>;

export const EntryPayloadSchema = z.object({
  topic: z.string().max(200).optional(),
  rawInput: z.string().max(12000).optional(),
  scenario: ScenarioTypeSchema.optional(),
  slideCount: z.number().int().min(4).max(12).optional(),
  theme: ThemeIdSchema.optional()
});
export type EntryPayload = z.infer<typeof EntryPayloadSchema>;

export interface ThemeTokens {
  id: ThemeId;
  name: string;
  tagline: string;
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  fg: string;
  muted: string;
  accent: string;
  accentSoft: string;
  codeBg: string;
  good: string;
  warn: string;
  bad: string;
}

export const THEME_TOKENS: Record<ThemeId, ThemeTokens> = {
  obsidian: {
    id: "obsidian",
    name: "Obsidian Code",
    tagline: "暗黑极客 · 默认推荐",
    isDark: true,
    bg: "#0D1117",
    surface: "#161B22",
    surfaceAlt: "#1D2430",
    border: "#2B3340",
    fg: "#F0F6FC",
    muted: "#8B949E",
    accent: "#58A6FF",
    accentSoft: "rgba(88, 166, 255, 0.14)",
    codeBg: "#090D13",
    good: "#3FB950",
    warn: "#D29922",
    bad: "#F85149"
  },
  blueprint: {
    id: "blueprint",
    name: "Blueprint",
    tagline: "工程蓝图 · 架构评审",
    isDark: true,
    bg: "#0A192F",
    surface: "#112240",
    surfaceAlt: "#172E52",
    border: "#233B63",
    fg: "#E6F1FF",
    muted: "#8892B0",
    accent: "#64FFDA",
    accentSoft: "rgba(100, 255, 218, 0.12)",
    codeBg: "#071324",
    good: "#64FFDA",
    warn: "#FBBF24",
    bad: "#FB7185"
  },
  swiss: {
    id: "swiss",
    name: "Swiss Paper",
    tagline: "瑞士白纸 · 亮色出版",
    isDark: false,
    bg: "#FAF9F6",
    surface: "#FFFFFF",
    surfaceAlt: "#F2F0EA",
    border: "#E4E2DC",
    fg: "#141413",
    muted: "#5C5A54",
    accent: "#D9480F",
    accentSoft: "rgba(217, 72, 15, 0.10)",
    codeBg: "#18181B",
    good: "#15803D",
    warn: "#B45309",
    bad: "#B91C1C"
  },
  amber: {
    id: "amber",
    name: "Terminal Amber",
    tagline: "暖黑终端 · 技术分享",
    isDark: true,
    bg: "#12110E",
    surface: "#1C1A16",
    surfaceAlt: "#26231D",
    border: "#332F27",
    fg: "#F5EFE6",
    muted: "#A39A8C",
    accent: "#F59E0B",
    accentSoft: "rgba(245, 158, 11, 0.14)",
    codeBg: "#0C0B09",
    good: "#4ADE80",
    warn: "#F59E0B",
    bad: "#F87171"
  },
  slate: {
    id: "slate",
    name: "Linear Slate",
    tagline: "现代灰蓝 · 产品迭代",
    isDark: true,
    bg: "#0F172A",
    surface: "#1E293B",
    surfaceAlt: "#273549",
    border: "#334155",
    fg: "#F8FAFC",
    muted: "#94A3B8",
    accent: "#38BDF8",
    accentSoft: "rgba(56, 189, 248, 0.14)",
    codeBg: "#0B1120",
    good: "#34D399",
    warn: "#FBBF24",
    bad: "#FB7185"
  }
};

export interface ScenarioMeta {
  id: ScenarioType;
  label: string;
  englishLabel: string;
  description: string;
  defaultTheme: ThemeId;
  recommendedSlideCount: number;
}

export const SCENARIO_META: Record<ScenarioType, ScenarioMeta> = {
  rfc: {
    id: "rfc",
    label: "架构评审",
    englishLabel: "RFC Review",
    description: "背景痛点、系统架构图、核心代码、方案 Trade-off 与灰度里程碑",
    defaultTheme: "blueprint",
    recommendedSlideCount: 7
  },
  "tech-talk": {
    id: "tech-talk",
    label: "技术分享",
    englishLabel: "Tech Talk",
    description: "问题引入、原理解析、代码实战、性能对比与最佳实践",
    defaultTheme: "obsidian",
    recommendedSlideCount: 6
  },
  postmortem: {
    id: "postmortem",
    label: "事故复盘",
    englishLabel: "Postmortem",
    description: "影响指标、故障时间线、根因调用链、修复代码与防呆行动项",
    defaultTheme: "amber",
    recommendedSlideCount: 6
  },
  "sprint-demo": {
    id: "sprint-demo",
    label: "迭代演示",
    englishLabel: "Sprint Demo",
    description: "周期交付 KPI、能力升级、关键改动与下期规划",
    defaultTheme: "slate",
    recommendedSlideCount: 5
  }
};

export interface LayoutMeta {
  id: SlideLayout;
  label: string;
  shortLabel: string;
  description: string;
}

export const LAYOUT_META: Record<SlideLayout, LayoutMeta> = {
  cover: {
    id: "cover",
    label: "封面页",
    shortLabel: "Cover",
    description: "主标题、副标题、场景标签与元信息"
  },
  bullets: {
    id: "bullets",
    label: "要点卡片",
    shortLabel: "Bullets",
    description: "结构化编号卡片，自动适配单列或双列 Bento 网格"
  },
  architecture: {
    id: "architecture",
    label: "架构图表",
    shortLabel: "Diagram",
    description: "Mermaid 架构图/时序图 + 右侧核心设计说明"
  },
  code: {
    id: "code",
    label: "代码讲解",
    shortLabel: "Code",
    description: "语法高亮终端代码框（支持行高亮）+ 右侧逐条解读"
  },
  metrics: {
    id: "metrics",
    label: "核心指标",
    shortLabel: "Metrics",
    description: "2~4 个大数字 KPI 指标卡 + 变化趋势与归因结论"
  },
  comparison: {
    id: "comparison",
    label: "方案对比",
    shortLabel: "Compare",
    description: "左右双栏 Trade-off / Before-After 结构对比"
  },
  timeline: {
    id: "timeline",
    label: "时间轴",
    shortLabel: "Timeline",
    description: "多阶段路线图、发布节奏或故障时间线"
  },
  freeform: {
    id: "freeform",
    label: "自由画布",
    shortLabel: "Canvas",
    description: "自由添加文本、卡片、形状与本地图片，支持拖拽定位与缩放"
  }
};

export function deckToMeta(deck: Deck): DeckMeta {
  return {
    id: deck.id,
    title: deck.title,
    scenario: deck.scenario,
    theme: deck.theme,
    slideCount: deck.slides.length,
    updatedAt: deck.updatedAt,
    shareUrl: deck.share?.url
  };
}

export function createEmptySlide(layout: SlideLayout, id: string): Slide {
  const base: Slide = {
    id,
    layout,
    eyebrow: LAYOUT_META[layout].shortLabel.toUpperCase(),
    title: "未命名幻灯片",
    notes: ""
  };

  switch (layout) {
    case "cover":
      return {
        ...base,
        eyebrow: "TECHNICAL DECK",
        title: "在这里输入演示主题",
        subtitle: "一句话概括本次架构评审或技术分享的核心目标"
      };
    case "bullets":
      return {
        ...base,
        bullets: ["核心论点 01：明确问题边界", "核心论点 02：给出可落地解法", "核心论点 03：量化验收指标"]
      };
    case "architecture":
      return {
        ...base,
        mermaid: "flowchart LR\n  Client[\"Client\"] --> Gateway[\"API Gateway\"]\n  Gateway --> Service[\"Core Service\"]\n  Service --> DB[(\"Primary DB\")]",
        bullets: ["入口层统一鉴权与限流", "核心服务无状态水平扩展"]
      };
    case "code":
      return {
        ...base,
        code: {
          language: "typescript",
          filename: "src/example.ts",
          snippet: "export function handleRequest(id: string) {\n  if (!id) throw new Error('invalid id');\n  return { ok: true, id };\n}",
          highlightLines: [2]
        },
        bullets: ["前置参数校验，快速失败", "返回结构化结果对象"]
      };
    case "metrics":
      return {
        ...base,
        metrics: [
          { label: "P99 Latency", value: "42ms", delta: "-68%", tone: "good" },
          { label: "Peak QPS", value: "18.5k", delta: "+3.2x", tone: "good" },
          { label: "Error Rate", value: "0.01%", delta: "-94%", tone: "good" }
        ],
        bullets: ["核心链路压测达标，满足大促峰值冗余要求"]
      };
    case "comparison":
      return {
        ...base,
        comparison: {
          leftTitle: "旧方案（现状）",
          leftPoints: ["同步阻塞写入，长尾延迟高", "强耦合下游，容错能力弱"],
          rightTitle: "新方案（目标）",
          rightPoints: ["异步队列削峰，吞吐翻倍", "幂等重试 + 熔断隔离"]
        }
      };
    case "timeline":
      return {
        ...base,
        timeline: [
          { step: "Phase 1", title: "双写与影子验证", detail: "流量镜像对比结果一致性" },
          { step: "Phase 2", title: "10% 灰度放量", detail: "监控 P99 延迟与错误率" },
          { step: "Phase 3", title: "全量切换与下线旧链路", detail: "保留 7 天一键回滚开关" }
        ]
      };
    case "freeform":
      return {
        ...base,
        title: "自由画布页",
        elements: [
          {
            id: `${id}-el-1`,
            kind: "text",
            x: 72,
            y: 64,
            w: 920,
            h: 72,
            text: "双击任意文字直接编辑",
            fontSize: 44,
            bold: true,
            align: "left",
            radius: 8
          },
          {
            id: `${id}-el-2`,
            kind: "card",
            x: 72,
            y: 176,
            w: 540,
            h: 240,
            title: "自由模块 01",
            text: "拖拽卡片移动位置，拖住四角调整大小；点击上方工具栏可随时添加文本、卡片、形状或本地图片。",
            fontSize: 20,
            bold: false,
            align: "left",
            radius: 14
          },
          {
            id: `${id}-el-3`,
            kind: "card",
            x: 656,
            y: 176,
            w: 552,
            h: 240,
            title: "1:1 导出同步",
            text: "所有元素的精确坐标与样式会同步导出到原生可编辑 .pptx 和公开分享页。",
            fontSize: 20,
            bold: false,
            align: "left",
            radius: 14
          }
        ]
      };
  }
}

export function slideToFreeformElements(
  slide: Slide,
  extra?: { mermaidPng?: string; theme?: ThemeTokens }
): FreeformElement[] {
  const out: FreeformElement[] = [];
  const isCover = slide.layout === "cover";
  out.push({
    id: `${slide.id}-ff-title`,
    kind: "text",
    x: 72,
    y: isCover ? 200 : 48,
    w: 1136,
    h: isCover ? 112 : 68,
    text: slide.title,
    fontSize: isCover ? 56 : 40,
    bold: true,
    align: "left",
    radius: 8
  });

  if (slide.subtitle) {
    out.push({
      id: `${slide.id}-ff-sub`,
      kind: "text",
      x: 72,
      y: isCover ? 336 : 120,
      w: 1080,
      h: 52,
      text: slide.subtitle,
      fontSize: isCover ? 24 : 20,
      bold: false,
      align: "left",
      radius: 8
    });
  }

  if (slide.layout === "metrics" && slide.metrics?.length) {
    const items = slide.metrics.slice(0, 4);
    const gap = 20;
    const cardW = Math.floor((1136 - gap * (items.length - 1)) / items.length);
    items.forEach((m, i) => {
      out.push({
        id: `${slide.id}-ff-m${i + 1}`,
        kind: "card",
        x: 72 + i * (cardW + gap),
        y: 192,
        w: cardW,
        h: 220,
        title: m.label,
        text: m.delta ? `${m.value}\n${m.delta}` : m.value,
        fontSize: 32,
        bold: true,
        align: "left",
        radius: 14
      });
    });
    const notes = (slide.bullets ?? []).filter(b => b.trim());
    if (notes.length) {
      out.push({
        id: `${slide.id}-ff-concl`,
        kind: "card",
        x: 72,
        y: 440,
        w: 1136,
        h: 196,
        title: "核心结论",
        text: notes.map(n => `• ${n}`).join("\n"),
        fontSize: 20,
        bold: false,
        align: "left",
        radius: 14
      });
    }
  } else if (slide.layout === "comparison" && slide.comparison) {
    const c = slide.comparison;
    out.push({
      id: `${slide.id}-ff-left`,
      kind: "card",
      x: 72,
      y: 192,
      w: 552,
      h: 448,
      title: c.leftTitle,
      text: c.leftPoints.map(p => `• ${p}`).join("\n\n"),
      fontSize: 20,
      bold: false,
      align: "left",
      radius: 14
    });
    out.push({
      id: `${slide.id}-ff-right`,
      kind: "card",
      x: 656,
      y: 192,
      w: 552,
      h: 448,
      title: c.rightTitle,
      text: c.rightPoints.map(p => `✓ ${p}`).join("\n\n"),
      fontSize: 20,
      bold: false,
      align: "left",
      radius: 14
    });
  } else if (slide.layout === "timeline" && slide.timeline?.length) {
    const steps = slide.timeline.slice(0, 6);
    const cols = steps.length <= 4 ? steps.length : Math.ceil(steps.length / 2);
    const rows = Math.ceil(steps.length / cols);
    const gap = 20;
    const cardW = Math.floor((1136 - gap * (cols - 1)) / cols);
    const cardH = rows === 1 ? 360 : 208;
    steps.forEach((step, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      out.push({
        id: `${slide.id}-ff-t${i + 1}`,
        kind: "card",
        x: 72 + col * (cardW + gap),
        y: 192 + row * (cardH + gap),
        w: cardW,
        h: cardH,
        title: `${step.step} · ${step.title}`,
        text: step.detail,
        fontSize: 18,
        bold: false,
        align: "left",
        radius: 14
      });
    });
  } else if (slide.layout === "code" && slide.code) {
    const bullets = (slide.bullets ?? []).filter(b => b.trim()).slice(0, 4);
    out.push({
      id: `${slide.id}-ff-code`,
      kind: "card",
      x: 72,
      y: 184,
      w: bullets.length ? 680 : 1136,
      h: 464,
      title: slide.code.filename || slide.code.language.toUpperCase(),
      text: slide.code.snippet,
      fontSize: 15,
      bold: false,
      align: "left",
      fill: extra?.theme?.codeBg ?? "#0A0E14",
      radius: 12
    });
    const codeCardH = bullets.length ? Math.max(108, Math.floor((464 - 16 * (bullets.length - 1)) / bullets.length)) : 120;
    bullets.forEach((text, i) => {
      out.push({
        id: `${slide.id}-ff-anno${i + 1}`,
        kind: "card",
        x: 776,
        y: 184 + i * (codeCardH + 16),
        w: 432,
        h: codeCardH,
        title: `解读 ${String(i + 1).padStart(2, "0")}`,
        text,
        fontSize: 16,
        bold: false,
        align: "left",
        radius: 12
      });
    });
  } else if (slide.layout === "architecture") {
    const bullets = (slide.bullets ?? []).filter(b => b.trim()).slice(0, 4);
    if (extra?.mermaidPng) {
      out.push({
        id: `${slide.id}-ff-diagram`,
        kind: "image",
        x: 72,
        y: 184,
        w: bullets.length ? 688 : 1136,
        h: 464,
        dataUrl: extra.mermaidPng,
        alt: "Mermaid 架构图",
        fontSize: 18,
        bold: false,
        align: "left",
        radius: 12
      });
    } else if (slide.mermaid) {
      out.push({
        id: `${slide.id}-ff-mermaid`,
        kind: "card",
        x: 72,
        y: 184,
        w: bullets.length ? 688 : 1136,
        h: 464,
        title: "Mermaid 架构源码",
        text: slide.mermaid,
        fontSize: 16,
        bold: false,
        align: "left",
        radius: 12
      });
    }
    const archCardH = bullets.length ? Math.max(108, Math.floor((464 - 16 * (bullets.length - 1)) / bullets.length)) : 120;
    bullets.forEach((text, i) => {
      out.push({
        id: `${slide.id}-ff-arch${i + 1}`,
        kind: "card",
        x: 784,
        y: 184 + i * (archCardH + 16),
        w: 424,
        h: archCardH,
        title: `设计要点 ${String(i + 1).padStart(2, "0")}`,
        text,
        fontSize: 16,
        bold: false,
        align: "left",
        radius: 12
      });
    });
  } else {
    const bullets = (slide.bullets ?? []).filter(b => b.trim());
    const cols = bullets.length <= 3 ? 1 : 2;
    bullets.slice(0, 6).forEach((text, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cardW = cols === 1 ? 1136 : 552;
      const cardH = cols === 1 ? 132 : 176;
      out.push({
        id: `${slide.id}-ff-b${i + 1}`,
        kind: "card",
        x: 72 + col * 584,
        y: 192 + row * (cardH + 20),
        w: cardW,
        h: cardH,
        title: `要点 ${String(i + 1).padStart(2, "0")}`,
        text,
        fontSize: 20,
        bold: false,
        align: "left",
        radius: 14
      });
    });
  }

  if (slide.image?.dataUrl) {
    out.push({
      id: `${slide.id}-ff-img`,
      kind: "image",
      x: 840,
      y: 48,
      w: 360,
      h: 210,
      dataUrl: slide.image.dataUrl,
      alt: slide.image.caption ?? "图片",
      fontSize: 18,
      bold: false,
      align: "left",
      radius: 12
    });
  }
  return out;
}

export function sanitizeSlide(raw: unknown, fallbackId: string): Slide {
  const parsed = SlideSchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data;
  }

  const record =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawLayout = SlideLayoutSchema.safeParse(record.layout);
  const layout: SlideLayout = rawLayout.success ? rawLayout.data : "bullets";
  const id =
    typeof record.id === "string" && record.id.trim().length > 0
      ? record.id.trim().slice(0, 64)
      : fallbackId;
  const title =
    typeof record.title === "string" && record.title.trim().length > 0
      ? record.title.trim().slice(0, 80)
      : "未命名幻灯片";

  const bullets = Array.isArray(record.bullets)
    ? record.bullets
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim().slice(0, 160))
        .slice(0, 6)
    : undefined;

  const fallback: Slide = {
    id,
    layout,
    title,
    eyebrow:
      typeof record.eyebrow === "string"
        ? record.eyebrow.trim().slice(0, 48)
        : undefined,
    subtitle:
      typeof record.subtitle === "string"
        ? record.subtitle.trim().slice(0, 180)
        : undefined,
    bullets: bullets && bullets.length > 0 ? bullets : undefined,
    mermaid:
      typeof record.mermaid === "string" && record.mermaid.trim().length > 0
        ? record.mermaid.trim().slice(0, 3000)
        : undefined,
    notes:
      typeof record.notes === "string"
        ? record.notes.trim().slice(0, 1200)
        : undefined
  };

  const codeParsed = SlideCodeSchema.safeParse(record.code);
  if (codeParsed.success) fallback.code = codeParsed.data;

  const metricsParsed = z.array(SlideMetricSchema).max(4).safeParse(record.metrics);
  if (metricsParsed.success && metricsParsed.data.length > 0) {
    fallback.metrics = metricsParsed.data;
  }

  const comparisonParsed = SlideComparisonSchema.safeParse(record.comparison);
  if (comparisonParsed.success) fallback.comparison = comparisonParsed.data;

  const timelineParsed = z
    .array(SlideTimelineStepSchema)
    .max(6)
    .safeParse(record.timeline);
  if (timelineParsed.success && timelineParsed.data.length > 0) {
    fallback.timeline = timelineParsed.data;
  }

  const imageParsed = SlideImageSchema.safeParse(record.image);
  if (imageParsed.success) fallback.image = imageParsed.data;

  const elementsParsed = z.array(FreeformElementSchema).max(30).safeParse(record.elements);
  if (elementsParsed.success && elementsParsed.data.length > 0) {
    fallback.elements = elementsParsed.data;
  }

  return SlideSchema.parse(fallback);
}
