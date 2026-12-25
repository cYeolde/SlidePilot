# SlidePilot — 面向技术演示的 AI 幻灯片工作台（Anna App）

> 把 RFC、PRD、架构设计文档、代码片段或事故记录，转化为带 **Mermaid 架构图、语法高亮代码块、KPI 指标卡、方案对比矩阵与演说备注** 的舞台级技术幻灯片。

---

## 运行界面预览

### 1. 启动台：本地多格式文档导入与场景预设

![SlidePilot 启动台与文档导入](./docs/screenshots/01-launcher.jpg)

### 2. 双栏工作台：代码讲解版式、画布直改与单页 AI 精修

![SlidePilot 工作台与单页 AI 微调](./docs/screenshots/02-workspace-code-refine.jpg)

### 3. 多形态交付：原生可编辑 `.pptx` / Markdown 导出与一键公开分享

![SlidePilot 导出弹窗](./docs/screenshots/03-export-pptx.jpg)

---

## 技术栈与项目结构

- **前端与构建**：React 18 · TypeScript (Strict) · Vite 6 · Tailwind CSS
- **渲染与导出**：Zod · Prism.js · Mermaid 11 · PptxGenJS 4 · PDF.js · JSZip
- **测试与平台门禁**：Vitest · `@anna-ai/cli` (`mountBundle` / `validate --strict`)

```text
.
├── manifest.json             # Anna App schema: 4 清单（权限、窗口规格、聊天联动提示词）
├── app.json                  # Anna Store 商店元数据（About 文案、Logo、截图列表）
├── assets/logo.png           # 商店图标
├── docs/
│   ├── PRD.md                # 产品需求文档、差异化定位与预算规划
│   ├── SPEC.md               # 系统架构、Zod Schema、Prompt 协议与导出规范
│   ├── DESIGN.md             # 视觉体系、5 套主题 Token 与 8 种版式规范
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
