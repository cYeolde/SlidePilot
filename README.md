# SlidePilot — 面向技术演示的 AI 幻灯片工作台（Anna App）

> 把 RFC、PRD、架构设计文档、代码片段或事故记录，在 1 分钟内转化为带 **Mermaid 架构图、语法高亮代码块、KPI 指标卡、方案对比矩阵与演说备注** 的舞台级技术幻灯片。

- **平台形态**：Anna App `schema: 4` 纯静态 SPA（零独立后端、零外链 CDN、零 API Key 配置）
- **核心理念**：**Slide-as-Data（幻灯片即结构化数据）**，兼顾强约束版式美感与 `freeform` 自由画布手工精修
- **Anna 商店标识**：App Name `SlidePilot` · Slug `slidepilot` · `v1.0.0`（Staging `app_id: 411`）

---

## 运行界面预览

### 1. 启动台：本地多格式文档导入（0 CU）与场景预设
支持拖拽或上传 `PDF / DOCX / PPTX / MD / TXT / HTML / 代码` 纯前端本地解析（0 CU），支持 4 种技术演示场景、5 套主题、页数控制与「从空白手工创建」。

![SlidePilot 启动台与文档导入](./docs/screenshots/01-launcher.jpg)

### 2. 双栏工作台：代码讲解版式、画布直改与单页 AI 精修
左侧大纲/字段表单与右侧 `1280×720` 等比画布实时同步；支持单击画布文字直改、一键转为自由画布，以及仅传「标题 + 当前页 JSON」的低成本单页 AI 微调（支持一键 Undo）。

![SlidePilot 工作台与单页 AI 微调](./docs/screenshots/02-workspace-code-refine.jpg)

### 3. 多形态交付：原生可编辑 `.pptx` / Markdown 导出与一键公开分享
`pptxgenjs` 导出原生可编辑 PowerPoint（Mermaid 图表自动离屏光栅化为 2× 高清 PNG 嵌入），同时支持 `.md` 导出、全屏演说提词模式与 `anna.share.publish` 公网分享链接。

![SlidePilot 导出弹窗](./docs/screenshots/03-export-pptx.jpg)

---

## 核心特性

1. **本地多格式文档解析（0 CU）**
   - 纯浏览器端解析 `.pdf`（内置 `pdfjs-dist` 主线程 Worker，无外部 CDN / Blob Worker，完全满足严格 CSP）、`.docx`、`.pptx`（`jszip`）、`.md`、`.txt`、`.html` 及常见源码文件。
   - 超过 12,000 字自动头尾智能截断，防止超长上下文浪费 CU。
2. **两阶段可控 AI Workflow + 实时 CU 透明观测**
   - **阶段 1（结构化大纲）**：流式生成大纲后先由用户增删页、改标题、调顺序、选版式，避免黑盒返工；`maxTokens` 按页数弹性受限，配合容错清洗与截断恢复机制。
   - **阶段 2（流式逐页上屏）**：NDJSON 流式解析，每收完一页即时渲染；支持中途停止并保留已完成页面。
   - **单页局部精修**：仅携带 `deckTitle + 当前 1 页 JSON`，每次微调仅约 `0.08 CU`，内置 4 个快捷胶囊并支持 **撤销微调（Undo）**。
   - **成本护栏**：所有 LLM 调用显式传入 `maxTokens` 与 `thinking: false`；禁用 `catch` 静默无限重试；顶栏实时显示本次消耗 CU 与调用明细。
3. **8 种技术版式 + 5 套精密极客主题**
   - **7 种工程化结构版式**：`cover`（封面）、`bullets`（要点卡片）、`architecture`（Mermaid 架构图 + 语法错误降级与一键修复）、`code`（Prism.js 语法高亮 + 行高亮）、`metrics`（KPI 指标卡）、`comparison`（双栏 Trade-off 对比）、`timeline`（路线图/事故时间轴）。
   - **第 8 种 `freeform` 自由画布**：支持添加文本、卡片、形状、本地图片（0 CU），8px 吸附拖拽、四角缩放、图层排序，结构化页支持一键「转为自由画布」，并与 `.pptx` / 公开分享页保持 1:1 坐标同步。
   - **5 套主题**：Obsidian Code、Blueprint、Swiss Paper、Terminal Amber、Linear Slate。
4. **Anna 平台原生能力全链路集成**
   - `anna.llm.stream` / `complete`（含自动降级与 48 KB 终结帧拼接容错）
   - `anna.storage.*`（APS 多项目自动防抖持久化与刷新恢复）
   - `anna.files.*` + `anna.files.download` + `anna.share.publish` / `revoke`
   - `anna.entryPayload` / `anna.on('entry_payload')`（支持 Anna 聊天框 `#slidepilot` 传参唤起）
   - `[P1]` 可选按需 AI 配图（先调 `llm.catalog` 展示单价与余额，经用户二次确认后调用 `image.generateAsync`，仅持久化 `r2Key` 并用免费 `image.resign` 刷新预览）

---

## 技术栈与项目结构

- **前端与构建**：React 18 · TypeScript (Strict) · Vite 6 · Tailwind CSS
- **渲染与导出**：Zod · Prism.js · Mermaid 11 · PptxGenJS 4 · PDF.js · JSZip
- **测试与平台门禁**：Vitest · `@anna-ai/cli` (`mountBundle` / `validate --strict`)

```text
.
├── manifest.json             # Anna App schema: 4 清单（权限、窗口规格、聊天联动提示词）
├── app.json                  # Anna Store 商店元数据（About 文案、Logo、截图列表）
├── docs/
│   ├── PRD.md                # 产品需求文档、差异化定位与预算规划
│   ├── SPEC.md               # 系统架构、Zod Schema、Prompt 协议与导出规范
│   ├── DESIGN.md             # 视觉体系、5 套主题 Token 与 8 种版式规范
│   ├── assets/logo.svg       # 商店图标
│   └── screenshots/          # Staging 实机运行截图
├── AGENTS.md                 # 工程协作规范、250 CU 护栏与分阶段验收门禁
├── fixtures/replies.jsonl    # 本地 0 CU Mock LLM 确定性响应集
├── src/
│   ├── engine/               # 纯 TS 核心引擎（零 React 依赖，可毫秒级单测）
│   ├── app/                  # 顶层状态机与 Deck Actions
│   ├── components/           # 工作台外壳、编辑器、8 种 1280×720 版式与全屏演说
│   └── styles/               # 5 套纯本地主题 CSS（严格 CSP 零外链）
└── tests/
    ├── unit/                 # 单元测试（Schema / Parser / Prompts / Workflow / PPTX / Share / DocParser）
    └── bundle/               # mountBundle 宿主集成测试
```

---

## 快速开始（全程 0 CU）

```bash
# 1. 安装依赖
npm install

# 2. 类型检查与全量自动化测试（41 项单元 + 宿主集成测试，0 CU）
npm run typecheck
npm test

# 3. 生产构建（输出到 ./bundle）与 Anna 严格清单校验
npm run build
npm run validate

# 4. 启动本地 Anna Mock 调试环境（0 CU）
npm run anna:dev:mock
```

### Staging 联调与发布命令

```bash
# 推送工作草稿至 Staging（需先完成 anna-app login）
npm run anna:push

# 同步商店元数据（About 介绍、Logo 与截图）
npx anna-app apps sync-meta

# 切出不可变版本并提交审核
npx anna-app apps cut 1.0.0
npx anna-app apps submit-review
```

---

## 工程文档索引

| 文档 | 内容说明 |
| --- | --- |
| [docs/PRD.md](./docs/PRD.md) | 产品背景、与通用工具差异化定位、P0/P1/P2 范围与 250 CU 预算 |
| [docs/SPEC.md](./docs/SPEC.md) | Pure SPA + Host API 架构、Slide JSON Schema、流式解析、PPTX/分享流水线与测试策略 |
| [docs/DESIGN.md](./docs/DESIGN.md) | 精密工程视觉语言、5 套主题 Token、8 种 `1280×720` 版式与交互规格 |
| [AGENTS.md](./AGENTS.md) | 多 Agent 协作边界、250 CU 红线、Git 规范与 Phase 0–5 分阶段验收记录 |
