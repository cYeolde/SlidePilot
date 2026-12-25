# AGENTS.md — SlidePilot 工程协作与分阶段验收规范

本文档面向参与本仓库开发的所有人类工程师与 AI Coding Agent（包括架构/核心引擎 Agent 与负责前端视觉与交互精修的 Claude Agent），规定工程红线、250 CU 成本护栏、Git 规范与分阶段验收门禁。

---

## 1. 角色分工与文档源头

| 文件 | 权威职责 | 修改原则 |
| --- | --- | --- |
| `docs/PRD.md` | 产品定位、功能边界（P0/P1/P2）、目标场景与预算 | 需求变更先改 PRD 再动代码 |
| `docs/SPEC.md` | 数据模型、Prompt Workflow、Anna Host API 契约、导出架构与测试策略 | 接口/Schema 变动必须同步更新 |
| `docs/DESIGN.md` | 视觉规范、5 套主题 Token、8 种版式规格（7 结构化 + `freeform` 自由画布）、Claude 前端交接契约 | 前端视觉深化直接在此迭代 |
| `manifest.json` / `app.json` | Anna 平台 `schema: 4` 声明与商店元数据 | 每次修改后必须跑 `anna-app validate --strict` |

### 推荐协作边界
- **核心引擎 & 平台契约（`src/engine/**`, `tests/**`, `fixtures/**`, `manifest.json`）**：负责 Zod Schema、NDJSON 流式容错解析、Prompt Workflow、Anna Host API 封装、APS 持久化、PPTX 导出、公开分享、可选生图与自动化测试。
- **前端设计与交互层（`src/components/**`, `src/styles/**`, `src/app/**`）**：可由擅长前端美学的 **Claude** 深度设计与精修，严格消费 `src/engine/` 暴露的类型、Hook 与状态机，不绕过 `hostClient.ts` 直接散落调用 `anna.*`。

---

## 2. 铁律：250 CU 额度保护与平台安全红线

1. **开发期严格 0 CU**：
   - 本地开发、样式调试、单元测试与集成测试**必须**使用 `npm test` 或 `npm run anna:dev:mock`（基于 `fixtures/replies.jsonl`）。
   - 未经用户明确同意，**禁止**运行 `--llm real`、`anna-app apps push` 或任何会消耗真实 staging CU 的命令。
2. **LLM 调用硬约束**：
   - 所有 `anna.llm.stream` / `anna.llm.complete` 必须显式传 `maxTokens` 与 `thinking: false`。
   - 严禁在 `catch` 块里做自动无限重试（避免 Bug 烧光 250 CU）；错误必须清晰反馈到 UI 由用户决定是否重试。
   - 单页微调只传 `deckTitle + 当前 1 页 JSON`，禁止把整套 Deck 历史全文反复传入。
3. **生图功能硬约束（P1 可选）**：
   - 绝不在主生成链路自动调用 `anna.image.generate*`。
   - 必须先查 `anna.llm.catalog({ serviceType: 'image_gen' })` 展示预估 CU 与余额，经用户明确二次确认后才提交任务；存储仅保存 `r2Key`，展示时调用免费 `image.resign`。
4. **Anna 沙盒合规红线**：
   - 严禁引入外部 CDN（Google Fonts / unpkg / jsDelivr 等）。
   - 严禁以 `localStorage` 作为生产环境持久化存储（生产统一走 `anna.storage.*`）。
   - `manifest.json` 的 `views[0].min_size` 保持 `w ≤ 1024, h ≤ 600`。

---

## 3. 代码质量与 Git 版本管理规范

### 3.1 编码标准
- TypeScript `strict: true`，禁止新增 `@ts-ignore` 或无理由 `any`。
- 所有外部输入（LLM 返回、APS 读取、`entry_payload`）必须过 Zod 校验。
- `src/engine/` 严禁导入 React DOM 组件，确保所有核心逻辑可在 Node/Vitest 下毫秒级单测。

### 3.2 Git 工作流与提交规范
- 默认主分支：`main`。建议按阶段在特性分支开发或按里程碑清晰提交：
  - `feat/phase-1-design-ui`
  - `feat/phase-2-ai-workflow`
  - `feat/phase-3-export-share`
  - `feat/phase-4-staging-e2e`
- **Conventional Commits**：
  - `docs: ...` / `feat: ...` / `fix: ...` / `refactor: ...` / `test: ...` / `chore: ...`
- **绝对禁止提交的文件**（已在 `.gitignore` 配置）：
  - `.anna/`（CLI 缓存身份）、`.env*`、`node_modules/`、`bundle/`、`dist/`。
- **Agent 操作约束**：未经用户明确授权，Agent 不得擅自执行 `git commit`、`git push`、`git reset --hard` 或删除未提交改动。

---

## 4. 分阶段验收门禁（Phase Gates）

每个阶段完成时，必须逐条核对以下验收标准，全部通过后再进入下一阶段：

### Phase 0 — 项目初始化与文档基线
- [x] Git 仓库已初始化（`main` 分支）且 `.gitignore` 正确屏蔽构建产物与凭据
- [x] `manifest.json`（`schema: 4`）、`app.json`、`package.json`、`README.md` 齐备
- [x] `docs/PRD.md`、`docs/SPEC.md`、`docs/DESIGN.md`、`AGENTS.md` 完整一致
- [x] 经用户确认后打基线提交（`cc389f0`: `chore: initialize SpecDeck scaffold and engineering docs`）

### Phase 1 — 前端设计深化与静态原型验收（Claude 主导视觉）
- [x] 基于 `docs/DESIGN.md` 完成 5 套主题 CSS 与 7 种 `1280×720` 版式组件
- [x] 内置 3 套示例 Deck 可直接浏览、实时编辑表单、切换版式与主题、全屏演说（含备注与计时器）
- [x] 在 `840×560` 与 `1200×720` 视口下无横向溢出、无文字裁切、无外部 CDN 请求（Headless Chrome 截图实测）
- [x] 验证命令：`npm run typecheck && npm run build` 退出码均为 `0`（已合入 `main`: `50c639f`）

### Phase 2 — 核心 AI Workflow 与持久化引擎验收（0 CU）
- [x] `src/engine/` 完成 `schema.ts`、`prompts.ts`、`parser.ts`、`workflow.ts`、`hostClient.ts`、`storageRepo.ts`
- [x] `fixtures/replies.jsonl` 覆盖大纲生成、流式造页、单页微调、异常/截断场景
- [x] 顶栏实时展示 Mock/真实 CU 消耗、单页微调支持 Undo、监听 `entry_payload` 联动
- [x] 验证命令：`npm test`（Vitest 单元 + `mountBundle` 集成测，33/33 通过）与 `npm run anna:dev:mock` 已实跑验收（`uv 0.14.0` + `anna-app doctor` 通过；iframe 宿主挂载、legacy `storage.get` 解包、`.pptx` 导出与 `llm.stream` mock 流式大纲已实测验证；注：`@anna-ai/cli` v0.1.77 `dispatchMock` 存在上游 `String(messages)` 匹配缺陷，多路由 fixture 已由 `mountBundle` 完整覆盖）

### Phase 3 — 导出、分享与可选生图闭环验收（0 CU）
- [x] `.pptx` 导出（原生可编辑文本/代码/指标 + Mermaid 2x PNG + `files.download` 沙盒兜底）已通过自动化测试与 Staging 真机导出验收（实测导出 309 KB / 8 页 `.pptx`，内含 2 张 Mermaid 2× PNG `image-3-1.png`、`image-5-1.png` 与原生可编辑文本/演讲备注）
- [x] 公开分享（自包含 HTML → `files.*` → `share.publish` / `revoke`）在 Mock 环境下完整跑通
- [x] `[P1]` 可选按需生图弹窗完成（`llm.catalog` 询价 + 二次确认 + `r2Key` 持久化 + `image.resign`），Mock 通过
- [x] 验证命令：`npm run build && npm test && npm run validate`（`anna-app validate --strict` 零错误；当前 41/41 自动化测试全通过）

### Phase 4 — Staging 真实联调冒烟验收（预算 ≤ 15 CU）
- [x] 完成 staging 账号邮箱验证（250 CU）、激活 Verified Developer、配置 `developer_handle`（`yeolde` / `app_id: 411`）
- [x] 执行 `anna-app login --host https://staging.anna.partners`（`anna-app whoami` 已验证登录有效，`scopes: aps:dev`）
- [x] 在 Staging Dashboard（`app_id: 411` 草稿 `rev 6`）完成真实端到端联调：导入 `PRD.md`（0 CU 本地解析）→ 8 页大纲与流式造页 → 单页 AI 微调为 `CODE` 高亮页（支持 Undo）→ `.pptx` 真机导出 → APS 刷新恢复与 `files.upload_init`/`llm.catalog` 契约对齐
- [x] 记录真实 CU 消耗并核对剩余额度（单次 5 页生成约 `0.2 CU`、8 页完整生成 + 单页微调累计约 `1.4 CU`、单页微调约 `0.08 CU`/次，远低于 15 CU 阶段预算，总剩余额度稳居 200 CU 以上）

### Phase 5 — 平台发布与最终交付验收（预算 ≤ 15 CU）
- [x] 补全商店 Logo（`docs/assets/logo.svg`）、3 张真实运行截图（`docs/screenshots/*.jpg`）与完整 About Listing 介绍（`app.json`），并通过 `anna-app apps sync-meta` 同步至平台
- [x] 执行 `anna-app apps push`（更新至 `rev 6`）→ 在 staging Dashboard 安装工作草稿端到端验收通过（叠加本地多格式文档导入 PDF/DOCX/PPTX/MD/代码、空白手工创建、画布单击直改、本地插图、`freeform` 自由画布与大纲弹性 `maxTokens`/截断容错修复，41/41 自动化测试通过）
- [ ] `[可选 P1]` 实测 1 次真实扣费按需 AI 配图（已通过 Mock 与 `llm.catalog` 契约测试，为保留高 CU 余额暂跳过真实付费生图）
- [x] 执行 `anna-app apps cut 1.0.0`（`version_id=1200`）→ `anna-app apps submit-review`（当前状态：`pending_review`，持续跟踪审核至 `PUBLISHED`）
- [x] 推送干净代码与中文版 `README.md` 到 GitHub（`https://github.com/cYeolde/SlidePilot`），整理交付物：GitHub URL + App Name (`SlidePilot`) + Slug (`slidepilot`) + 截图与验收文档
