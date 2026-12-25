# SlidePilot — 技术架构与工程规范（SPEC）

- **架构形态**：Anna App `schema: 4` Pure Static SPA（零独立后端、零自建数据库、零 Executa 强依赖）
- **核心技术栈**：React 18 + TypeScript (Strict) + Vite 6 + Tailwind CSS + Zod + Prism.js + Mermaid 11 + PptxGenJS 4 + Vitest
- **Anna 宿主协议**：`/static/anna-apps/_sdk/latest/index.js` (`AnnaAppRuntime.connect()`)

---

## 1. 架构决策与平台契约

### 1.1 为什么采用「Pure SPA + Host API」而非 Executa？
依据 Anna 官方指南 [`Host API vs Executa`](/developers/apps/host-api-vs-executa)：
1. **零运行门槛**：Executa 依赖用户在线的本地/云端 Anna Agent 节点；Pure SPA 仅依赖浏览器与 Anna Nexus，面试官在 staging 安装即可秒开，稳定性 100%。
2. **原生身份与计费合规**：`anna.llm.*`、`anna.storage.*`、`anna.files.*`、`anna.share.*`、`anna.image.*` 均自动绑定当前登录用户的身份与 CU 配额，无开发者私密 Key 泄漏风险。
3. **跨端与状态同步**：所有数据持久化在平台 APS / R2，支持刷新恢复与跨标签同步。

### 1.2 系统分层与目录结构

```text
.
├── manifest.json                 # Anna App schema: 4 清单（views, host_api.share, fullscreen）
├── app.json                      # 商店列表元数据（name, slug, category, tagline, description）
├── docs/
│   ├── PRD.md                    # 产品需求文档
│   ├── SPEC.md                   # 本文档：架构、Schema、Prompt、Host API 与导出规范
│   └── DESIGN.md                 # 视觉系统、Token、8 种版式线框与 Claude 交接规范
├── AGENTS.md                     # 多 Agent 协作规范、250 CU 护栏与分阶段验收门禁
├── fixtures/
│   └── replies.jsonl             # anna-app dev --llm mock 使用的确定性 Mock 数据
├── src/
│   ├── main.tsx                  # React 挂载入口（包含 AnnaAppRuntime 初始化与 Standalone 降级模式）
│   ├── app/                      # 顶层状态机与路由（Workspace / Presenter / Launcher）
│   ├── engine/                   # 【纯 TS 业务逻辑层 — 零 React 依赖，100% 可单测】
│   │   ├── schema.ts             # Deck / Outline / Slide Zod Schema 与类型定义
│   │   ├── prompts.ts            # 两阶段生成 + 单页微调的系统与用户 Prompt 构造器
│   │   ├── parser.ts             # 流式增量解析与容错 JSON 清洗器（去 fence、修尾逗号、Zod 兜底）
│   │   ├── workflow.ts           # AI Workflow 状态机（大纲生成、流式造页、单页微调、取消锁、CU 统计）
│   │   ├── hostClient.ts         # Anna SDK 薄封装（统一错误处理、超时、Standalone Mock Adapter）
│   │   ├── storageRepo.ts        # 基于 anna.storage.* 的多项目 CRUD 仓储层
│   │   ├── documentParser.ts     # 本地多格式文档解析器（PDF/DOCX/PPTX/MD/HTML/代码，0 CU 零外链）
│   │   ├── pptxExporter.ts       # 1280×720 → 10×5.625in PPTX 导出器 + Mermaid SVG→2x PNG 光栅化
│   │   ├── shareBuilder.ts       # 自包含离线演示 HTML 生成 + files.* 上传 + share.publish
│   │   ├── imageService.ts       # [P1] 可选生图服务（llm.catalog 询价 → image.generateAsync → image.resign）
│   │   └── sampleDecks.ts        # 3 套零 CU 内置高质量示例 Deck
│   ├── components/               # UI 组件（严格遵守 DESIGN.md Token 与 1280×720 缩放规范）
│   │   ├── slides/               # 8 种版式渲染组件（含 freeform 自由画布与直改）+ ScaledStage (1280×720 等比缩放容器)
│   │   ├── editor/               # 左侧大纲、表单编辑器、单页 AI 微调胶囊
│   │   ├── presenter/            # 全屏演说视图、提词器抽屉、倒计时器
│   │   └── chrome/               # 顶部栏、CU 仪表盘、导出/分享弹窗、启动台
│   └── styles/
│       └── themes.css            # 5 套极客主题 CSS 变量（纯本地打包，满足严格 CSP）
└── tests/
    ├── unit/                     # Vitest 纯单元测试（parser / schema / prompts / pptx / share）
    └── bundle/                   # @anna-ai/cli/test mountBundle 集成测试（Host API 调用链）
```

---

## 2. 核心数据模型（Zod Schema）

所有 LLM 输出、APS 存储读取与外部导入均经过 `src/engine/schema.ts` 的 Zod 校验。

```ts
export type ScenarioType = "rfc" | "tech-talk" | "postmortem" | "sprint-demo";
export type ThemeId = "obsidian" | "blueprint" | "swiss" | "amber" | "slate";
export type SlideLayout =
  | "cover"
  | "bullets"
  | "architecture"
  | "code"
  | "metrics"
  | "comparison"
  | "timeline"
  | "freeform";

export interface FreeformElement {
  id: string;
  kind: "text" | "card" | "shape" | "image";
  x: number; y: number; w: number; h: number; // 1280×720 基准坐标（1 in = 128 px）
  text?: string;
  title?: string;
  fontSize: number;
  bold: boolean;
  align: "left" | "center" | "right";
  color?: string;
  fill?: string;
  borderColor?: string;
  radius: number;
  dataUrl?: string;       // 本地压缩后的 PNG/JPEG dataUrl
  alt?: string;
}

export interface OutlineItem {
  id: string;
  title: string;
  layout: SlideLayout;
  summary: string;
}

export interface SlideImage {
  r2Key?: string;         // AI 生图持久化保存 r2Key（展示时调用免费 image.resign）
  dataUrl?: string;       // 本地上传图片经前端压缩后的 PNG/JPEG dataUrl（0 CU）
  prompt: string;
  caption?: string;
  aspectRatio?: "16:9" | "4:3" | "1:1";
}

export interface Slide {
  id: string;
  layout: SlideLayout;
  eyebrow?: string;       // 如 "02 · SYSTEM ARCHITECTURE"
  title: string;          // 建议 ≤ 36 字符
  subtitle?: string;      // cover 或过渡说明
  bullets?: string[];     // 最多 5 条，每条 ≤ 60 字符
  mermaid?: string;       // architecture / timeline 专用；限制标准 flowchart / sequenceDiagram / stateDiagram-v2
  code?: {
    language: string;     // ts | js | py | go | sql | bash | json | yaml | diff
    filename?: string;
    snippet: string;      // 建议 ≤ 18 行，避免演示字号过小
    highlightLines?: number[];
  };
  metrics?: Array<{
    label: string;
    value: string;
    delta?: string;
    tone?: "good" | "warn" | "bad" | "neutral";
  }>;
  comparison?: {
    leftTitle: string;
    leftPoints: string[];
    rightTitle: string;
    rightPoints: string[];
  };
  timeline?: Array<{
    step: string;         // 如 "T+00m" / "Phase 1"
    title: string;
    detail: string;
  }>;
  elements?: FreeformElement[]; // freeform 自由画布元素（最多 30 项）
  image?: SlideImage;     // 本地上传插图（dataUrl）或 [P1] 可选按需 AI 配图（r2Key）
  notes?: string;         // 演说者备注（Speaker Notes）
}

export interface Deck {
  id: string;
  version: 1;
  title: string;
  subtitle?: string;
  scenario: ScenarioType;
  theme: ThemeId;
  createdAt: string;
  updatedAt: string;
  share?: {
    pubId: string;
    url: string;
    publishedAt: string;
  };
  slides: Slide[];
}
```

---

## 3. Anna Host API 集成契约

所有 Host API 调用通过 `src/engine/hostClient.ts` 统一封装，同时提供 `StandaloneLocalAdapter`（便于在脱离 `anna-app dev` 的纯 Vite 预览模式下正常调试 UI）。

### 3.1 LLM 调用规范（`anna.llm.stream` / `anna.llm.complete`）
- **优先流式**：调用 `anna.llm.stream`，消费 `{ event: 'model_token', text }` 与终结帧 `{ event: 'complete', content, usage, _meta }`；若旧宿主返回 `-32601` 则自动降级到 `anna.llm.complete`。
- **注意 48 KB 截断规则**：官方文档注明终结帧累计文本超过 ~48 KB 时会省略 `content.text`（`_meta.textOmitted: true`），因此前端必须自行拼接所有 `model_token` 帧作为权威输出。
- **硬性额度参数**：
  - 所有调用显式传入 `thinking: false` 与紧凑受限的 `maxTokens`：
    - 大纲生成：`Math.min(2400, Math.max(1200, slideCount * 220))`（5 页 `1200` / 8 页 `1760` / 10 页 `2200`）, `temperature: 0.3`
    - 整套幻灯片生成：`maxTokens: 3600`（5~8 页）或 `4800`（9~12 页）, `temperature: 0.35`
    - 单页微调：`maxTokens: 1400`, `temperature: 0.3`
  - 若 `stopReason === 'maxTokens'`，在 UI 明确提示已截断并提供「仅补全缺失页」按钮，**严禁自动静默循环重试**。
- **CU 统计**：读取 `_meta.quotaConsumed`，按调用项实时累加到当前 Session 的成本仪表盘（顶栏胶囊展开可查看每次调用的标签与 CU 消耗）。

### 3.2 APS 持久化仓储（`anna.storage.*`）
- Key 命名严格遵守 `validate_kv_key` 规范（无前导 `/`、无 `..`）：
  - `decks/index`：`DeckMeta[]`（按 `updatedAt` 倒序，含 `id, title, scenario, theme, slideCount, updatedAt, shareUrl`）
  - `decks/<deckId>`：单个完整 `Deck` JSON（典型大小 8~25 KB）
  - `prefs/ui`：用户默认主题、上次打开的 `deckId`
- **兼容性处理**：
  - 区分空值与不存在时必须判断 `res.exists`，不能只判断 `res.value`。
  - 写入使用防抖（800ms）与串行写队列；窗口关闭或切换项目前立即 flush；保存/读取失败时友好提示并保留当前会话草稿，避免数据静默丢失。

### 3.3 文件上传与公开分享（`anna.files.*` + `anna.share.*`）
- **公开分享流水线**：
  1. `shareBuilder.ts` 将当前 Deck 渲染为**单个自包含 HTML**（内联当前主题 CSS、预渲染好的 Mermaid SVG 字符串、高亮后的代码 HTML、以及轻量键盘翻页 JS；**零外部 URL、零网络请求**，完美适配 `share.*` 沙盒 `connect-src 'none'`）。
  2. 两阶段上传到 APS Object Storage：
     - `anna.files.upload_init({ path: 'shares/<deckId>/index.html', content_type: 'text/html', size })`
     - `fetch(upload_url, { method: 'PUT', headers: { 'Content-Type': 'text/html' }, body: htmlBlob })`
     - `anna.files.upload_finalize({ path: 'shares/<deckId>/index.html' })`
  3. 调用 `anna.share.publish({ paths: ['shares/<deckId>/index.html'], entry: 'shares/<deckId>/index.html', title: deck.title, description: deck.subtitle, pub_id: deck.share?.pubId })`（若已分享过传 `pub_id` 实现同链接原子更新）。
  4. 支持在弹窗内一键复制链接或调用 `anna.share.revoke({ pub_id })` 撤销。
- **`.pptx` 沙盒安全下载**：
  - 优先生成 Blob 触发下载；同时提供「通过 Anna 安全保存」路径（或检测下载受限时自动走 `files.upload_init → PUT → upload_finalize → anna.files.download({ path, filename })`），确保在严格 `<iframe sandbox>` 中 100% 可下载。

### 3.4 可选按需生图（`anna.llm.catalog` + `anna.image.*`，P1）
1. 打开配图弹窗时调用 `anna.llm.catalog({ serviceType: 'image_gen' })`，展示当前路由模型名称、分辨率选项、单价（CU）与用户 `quota.remainingCU`。
2. 用户显式点击「确认生成（预计消耗 X CU）」后，调用 `anna.image.generateAsync({ prompt, n: 1, aspect_ratio: '16:9', idempotencyKey })` 并轮询 `image.getJob`。
3. 成功后**只将 `r2Key` 存入 `Slide.image.r2Key`**；后续重新加载 Deck 时调用免费方法 `anna.image.resign({ r2Keys })` 换取有效 URL（7 天内免费重签，彻底避免 30 分钟裂图）。

### 3.5 聊天联动（`entry_payload`）
- 初始化时读取 `anna.entryPayload`，并注册 `anna.on('entry_payload', handler)`。
- 当收到 `{ topic, rawInput?, scenario? }` 时，自动切换至启动台并预填参数，等待用户确认后再触发 Step 1 大纲生成（避免误触自动消耗 CU）。

---

## 4. Prompt Workflow 与容错解析规范

### 4.1 输出格式策略（NDJSON / 严格 JSON）
- **Step 1（大纲）**：输出单个紧凑 JSON 对象 `{ "title": "...", "subtitle": "...", "outline": [{ "title", "layout", "summary" }] }`。
- **Step 2（整套幻灯片）**：采用 **NDJSON（每行一个独立 Slide JSON 对象）**！
  - **巨大工程优势**：
    1. 真正实现**逐页流式渲染**：每收到一个 `\n` 换行符即可解析并渲染 1 页，首屏出页延迟从 20s 降到 2~3s！
    2. **局部容错**：即使第 6 页 JSON 偶发格式问题或被 `maxTokens` 截断，前 5 页依然完整保留可用！
- **Step 3（单页微调）**：仅传入 `deckTitle + currentSlideJson + userInstruction`，要求输出单个更新后的 `Slide` JSON 对象。

### 4.2 `parser.ts` 容错机制
1. 剥离可能出现的 ```` ```json ```` / ```` ``` ```` 代码围栏与前后解释文字。
2. 对 NDJSON 逐行增量扫描（跟踪大括号深度与字符串转义状态，兼容模型把单个对象多行缩进输出的情况）。
3. 大纲解析（`parseOutlineResponse`）支持 `null` 副标题清洗、超长标题/摘要自动截断、版式别名归一化（如 `diagram` → `architecture`、`roadmap` → `timeline`），以及在 `maxTokens` 尾部截断时回收已完成的大纲项。
4. 单页 Zod 校验失败时，执行字段级安全兜底（如缺 `id` 自动补 UUID、非法 `layout` 降级为 `bullets`、`bullets` 截断到 5 条），绝不整页白屏崩溃。
5. Mermaid 语法校验：渲染前调用 `mermaid.parse()` 预检；若语法非法，画布优雅展示结构化降级卡片 +「查看源码 / 1 键让 AI 修复语法」按钮（手动触发，不自动重试烧额度）。

---

## 5. `.pptx` 导出映射规范（`pptxgenjs`）

- 幻灯片尺寸：`LAYOUT_16x9`（`10 × 5.625 inch`），与前端 `1280 × 720 px` 保持精确线性比例 `1 in = 128 px`。
- 主题同步：导出器直接读取当前 `ThemeTokens` 的十六进制背景色、主文字色、强调色、卡片底色与代码块配色。
- 元素映射：
  - 文本 / 标题 / 要点 / 指标卡片 / 对比双栏 / 时间线 → 原生可编辑 `slide.addText` + `slide.addShape`（在 PowerPoint / Keynote / WPS 中均可直接二次编辑）。
  - 代码块 → 等宽字体（`Menlo` / `Consolas`）深色圆角代码框 + 文件名标题条。
  - Mermaid 图表 → 离屏将渲染后的 `<svg>` 绘制到 `2×` 高清 `<canvas>` 转 PNG DataURL，调用 `slide.addImage` 等比居中嵌入，清晰不糊。
  - 自由画布（`freeform`）→ 按 `1 in = 128 px` 精确坐标 1:1 映射 `elements` 中的 `shape`、`card`、`text` 与本地 `image`；公开分享页按精确百分比定位渲染。
  - Speaker Notes → 写入原生 `slide.addNotes(slide.notes)`！

---

## 6. CSP 与安全约束（Anna Iframe 必过红线）

- **零外部 CDN**：禁止加载 Google Fonts、unpkg、jsDelivr；字体全部使用精心编排的系统高颜值字体栈（无衬线 UI + 等宽代码字体）或本地打包 `.woff2`。
- **零 `eval` / 零内联脚本**：所有 JS/CSS 由 Vite 打包为 `./bundle` 下的静态文件；Prism.js 替代需 WASM 的 Shiki，彻底避开 `wasm-unsafe-eval` 风险。
- **严禁使用 `localStorage` 作为主持久化**：仅在脱离 Anna 宿主的纯本地 Standalone 预览适配器里做降级；在 Anna 环境中 100% 走 `anna.storage.*`。
- **XSS 防护**：Mermaid 配置 `securityLevel: 'strict'`；公开分享页构建时对所有用户文本执行 HTML 转义。

---

## 7. 质量与测试策略

| 层级 | 工具 | 覆盖范围 | CU 消耗 |
| --- | --- | --- | --- |
| 单元测试 | `vitest` (`tests/unit/*.test.ts`) | `schema.ts`、`parser.ts`（含残缺/乱格式 NDJSON）、`prompts.ts`、`pptxExporter.ts`、`shareBuilder.ts` | 0 CU |
| 宿主集成测 | `vitest` + `@anna-ai/cli/test` (`mountBundle`) | `workflow.ts`、`storageRepo.ts`、`share` 流程、`entry_payload` 联动、并发防重锁、Quota 累加 | 0 CU |
| 清单与静态门禁 | `anna-app validate --strict` + `tsc --noEmit` | Manifest Schema 4、bundle 入口、Host API 调用合法性校验 | 0 CU |
| 本地 Mock 联调 | `anna-app dev --llm mock --mock-llm fixtures/replies.jsonl` | 完整 UI 交互、Mermaid/Prism 渲染、全屏演说、`.pptx` 下载 | 0 CU |
| Staging 真实冒烟 | `anna-app dev --llm real --storage aps` + staging 线上安装 | 真实 LLM 流式输出、APS 持久化、公网 `share.publish`、可选 1 次生图 | ≤ 35 CU |
