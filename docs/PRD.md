# SlidePilot — 产品需求文档（PRD）

- **项目名称**：SlidePilot（Tech Slide Studio for Anna）
- **目标平台**：Anna Staging Platform (`https://staging.anna.partners`, `schema: 4` Anna App)
- **文档版本**：v1.0
- **当前阶段**：v1.0.0 已切版提审（`app_id: 411`，`status: pending_review`）

---

## 1. 背景、定位与 JD 贴合策略

### 1.1 题目目标与差异化定位
本题要求基于 Anna staging 平台开发并交付一款「用 AI 制作 PPT 的 Anna App」。平台官方已有通用旗舰产品 `@anna/anna-deck`（v2.1.25，主打联网调研、全格式文档导入、通用拖拽画布与多密度排版）。

为避免低配复刻、体现产品判断力与工程深度，**SlidePilot** 选择**垂直切入「技术与工程演示」赛道**：
- **一句话定位**：把杂乱的 RFC、架构设计文档、代码片段或事故记录，在 1 分钟内转化为带 **Mermaid 架构图、语法高亮代码块、指标对比卡片与演说备注** 的舞台级技术幻灯片。
- **核心理念**：Slide-as-Data（幻灯片即结构化数据），而不是不可控的自由画布或易崩版的纯 HTML。

### 1.2 与岗位 JD 的能力映射
本项目设计紧扣「全栈工程实习生（Anna AI 新一代 AI App 平台）」核心考察维度：

| JD 核心职责 / 优先项 | SlidePilot 中的落地体现 |
| --- | --- |
| **AI App 前端与交互界面开发（React / TS）** | IDE 风格双栏实时工作台、1280×720 等比缩放画布、5 套极客主题、全屏演说提词器与键盘导航 |
| **AI Workflow / Agent 执行流程与 Prompt UX 优化** | 透明可控的两阶段生成流（大纲确认 → 流式结构化生成）、单页局部精修胶囊、增量 JSON 容错修复、实时 Token/CU 透明观测 |
| **Tool / Skill / App 产品化能力实现** | 严格遵循 Anna `schema: 4` 规范：原生接入 `llm.stream`/`complete`、`storage.*` (APS)、`files.*` + `files.download`、`share.publish`、可选 `image.generateAsync`/`resign`，以及 `#slidepilot` 聊天 `open_app_view` 联动 |
| **扎实软件工程基础与自动化测试** | 模块化分层（`engine/` 纯逻辑与 UI 解耦）、Zod 运行时校验、Vitest 单元测 + `@anna-ai/cli/test` (`mountBundle`) 集成测 + `anna-app validate --strict` + 清晰 Git 分阶段管理 |

---

## 2. 目标用户与核心场景

### 2.1 目标用户
软件工程师、系统架构师、技术负责人（Tech Lead）、技术型产品经理（TPM）。

### 2.2 四大预设场景（Scenario Templates）
1. **架构评审（`rfc`）**：背景痛点 → 目标与非目标 → 系统架构图（Mermaid）→ 核心接口/代码 → 方案 Trade-off 对比 → 风险与里程碑。
2. **技术分享（`tech-talk`）**：问题引入 → 原理解析（流程图）→ 代码实战（高亮/Diff）→ 性能指标对比 → 最佳实践总结。
3. **事故复盘（`postmortem`）**：影响范围指标（MTTR/错误率）→ 故障时间线（Timeline）→ 根因链条（Mermaid）→ 修复代码 Diff → 长期防呆 Action Items。
4. **迭代演示（`sprint-demo`）**：本周期交付 KPI → 关键能力架构升级 → 核心代码/交互演示 → 遗留风险与下期规划。

---

## 3. 核心用户旅程

```text
[入口 A: Dashboard 打开] 或 [入口 B: 聊天框 #slidepilot 传参 open_app_view]
   │
   ▼
1. 启动台（输入主题 / 粘贴 Markdown·RFC·代码 / 选场景·页数·主题 / 或点内置示例一键体验）
   │
   ▼
2. 阶段 1 · 结构化大纲工作流（AI 流式生成大纲 → 用户增删页、改标题、拖拽调序、改建议版式）
   │
   ▼
3. 阶段 2 · 幻灯片流式生成（逐页解析 JSON 实时上屏，顶栏实时显示本次消耗 CU）
   │
   ▼
4. 实时编辑 & 单页 AI 精修（左栏表单直改 + 右栏 16:9 实时预览；单页 AI 快捷胶囊；可选按需生成单页配图）
   │
   ▼
5. 多形态交付（全屏演说提词模式 / 导出原生可编辑 .pptx / 一键生成公开分享页 shares.anna.page）
```

---

## 4. 功能范围矩阵（P0 / P1 / P2）

### P0 — 必须完整交付且高完成度（MVP 闭环）
1. **启动与项目工作区**
   - 新建 Deck：主题/制作要求输入 + 原始素材粘贴区 + **多格式本地文档上传与拖拽导入（PDF / DOCX / PPTX / Markdown / TXT / HTML / 代码，纯前端本地解析 0 CU，超 12,000 字自动头尾智能截断控费）** + **「从空白手工创建」（0 CU 一键新建封面 + 自由画布起始页）** + 4 种场景模板 + 页数控制（5 / 8 / 10 页）+ 主题预设。
   - **3 个零成本内置示例 Deck**：无需消耗任何 CU，点一下即可完整体验 7 种版式、编辑、演说与导出（方便面试官快速预览功能）。
   - 多项目管理：基于 Anna APS (`anna.storage.*`) 保存项目列表与草稿，支持新建、切换、重命名、删除、刷新恢复。
2. **两阶段可控 AI Workflow**
   - Step 1：流式生成结构化大纲（标题 + 推荐版式 + 核心要点），支持增删、改写、上下移动后再确认生成。
   - Step 2：根据确认后的大纲，流式生成完整 Slide JSON，支持进度指示、单页实时渲染、取消中断与 JSON 容错清洗。
   - 聊天联动：监听 `anna.entryPayload` 与 `anna.on('entry_payload')`，当用户在 Anna 对话里 `#slidepilot` 带主题唤起时，自动预填并进入大纲生成流程。
3. **8 种版式渲染引擎（7 种工程化结构版式 + 1 种自由画布，1280×720 基准）**
   - `cover`：封面（主标题、副标题、场景标签、元信息）
   - `bullets`：结构化要点（带序号/图标卡片，严控字数防溢出）
   - `architecture`：左/上 Mermaid 架构图或时序图 + 右/下关键设计说明（带语法错误降级提示与一键修复入口）
   - `code`：语法高亮代码块（Prism.js）+ 支持高亮指定行 + 右侧逐条原理解读
   - `metrics`：2~4 个大数字 KPI 指标卡（含趋势变化 delta）+ 结论摘要
   - `comparison`：双栏方案对比 / Trade-off 矩阵（如 方案 A vs 方案 B）
   - `timeline`：里程碑路线图 / 事故复盘时间线
   - `freeform`：自由画布（可手工添加文本、卡片、形状与本地图片，支持 8px 吸附拖拽、四角缩放、图层管理、字号/对齐/配色调节，并与 `.pptx` / 公开分享 1:1 坐标同步）
4. **双向实时编辑、画布直改、本地插图与单页 AI 微调**
   - 左侧编辑表单修改任何字段、或**在右侧 16:9 画布中双击文字就地直改**，毫秒级同步，支持切换 8 种版式（结构化页转 `freeform` 自动转为可拖拽元素）与 5 套极客主题。
   - 本地图片上传（0 CU）：任意结构化页与自由画布均支持上传本地 PNG/JPG/WebP/GIF（前端等比压缩至 APS 友好体积，原生导出到 `.pptx` 与公开分享页）。
   - 单页 AI 微调：仅携带「Deck 标题 + 当前页 JSON」发起低成本调用；提供 4 个快捷胶囊（`精简为要点`、`转为 Mermaid 图`、`补充代码示例`、`生成演说备注`）+ 自定义指令输入。
   - 演说备注（Speaker Notes）：每页独立编辑和展示。
5. **三种交付输出**
   - **全屏演说模式**：调用浏览器 Fullscreen API（manifest 已声明），支持 `←`/`→`/`Space`/`Esc`、页码进度条、演说备注抽屉、正/倒计时器。
   - **原生 `.pptx` 导出**：前端 `pptxgenjs` 导出可编辑 PowerPoint（文字/代码/指标为原生元素；Mermaid SVG 离屏光栅化为 2x 高清 PNG 嵌入），并通过本地 Blob 下载 + `anna.files.download` 沙盒兜底。
   - **一键公开分享链接**：打包生成自包含单文件 HTML 幻灯片 → 上传至 `anna.files.*` → 调用 `anna.share.publish` 输出可复制/可撤销的公网 URL。
6. **CU 成本透明化**
   - 顶栏显示当前会话累计消耗的 CU（读取 `_meta.quotaConsumed`）及按次调用消耗明细（点击 CU 胶囊展开）。

### P1 — 弹性增强特性（按核心闭环验收后余额决定真测范围）
1. **可选按需 AI 配图（On-Demand Slide Illustration）**
   - 默认不自动生图，保障极低 CU 消耗。
   - 在单页编辑器提供「✨ 为本页生成概念配图（可选）」入口：
     - 先调 `anna.llm.catalog({ serviceType: 'image_gen' })` 查询可用模型、真实单价（CU）与用户剩余余额；
     - 弹窗明确展示**预估 CU 消耗**与风格提示词，需用户二次点击确认后才调用 `anna.image.generateAsync`；
     - 持久化保存 `r2Key`（绝不直接存 30 分钟过期的 presigned URL），重新打开时调用免费接口 `anna.image.resign` 刷新预览。
   - 开发阶段通过 Mock 完整实现并单测；真机 staging 验收时视剩余 CU 决定是否执行 1 次真实生图冒烟。
2. **联网调研增强（`anna.web.*`）**
   - 新建 Deck 时可选勾选「联网检索最新资料」（仅在输入较短主题时开启），先用 `anna.web.search` 获取 2~3 条摘要注入大纲上下文。
3. **Markdown 导入 / 导出**
   - 支持将整套 Deck 导出为标准 `.md`（含 Mermaid 与代码块）供 Git 存档或粘贴到文档库。

### P2 — 明确不做（防范围蔓延）
- 不做重型图形矢量编辑器（贝塞尔曲线、任意角度旋转、蒙版布尔运算等；`freeform` 保持聚焦于 16:9 演示常用的文本/卡片/形状/图片矩形定位与缩放，确保 1:1 稳定导出 `.pptx`）。
- 不做自定义 Python/Node Executa 后端插件（坚持纯 SPA + Host API 架构，确保所有 staging 用户零 Agent 依赖开箱即用）。
- 不做多人实时协同编辑（CRDT / WebSocket）。
- 不做视频/音乐生成（`video.*` / `music.*` 单次消耗过高）。

---

## 5. 250 CU 额度预算目标

| 阶段 | 活动内容 | 目标消耗 |
| --- | --- | --- |
| Phase 0–3（开发 & 测试） | 全程 `--llm mock` + Vitest + `mountBundle` 跑通所有功能与 UI | **0 CU** |
| Phase 4（本地真实联调） | `anna-app dev --llm real --storage aps` 跑 2 次短 Deck + 2 次单页微调 + 1 次 share | **10–15 CU** |
| Phase 5（Staging 线上验收） | 发布后按面试官视角跑 1~2 次完整全流程（含 `.pptx` 与分享） | **10–15 CU** |
| 可选 P1（1 次按需生图验证） | 仅当上述完成后余额 > 200 CU 时，选 0.5K/低成本档实测 1 张图 | **12–16 CU（可选）** |
| **总计目标** | **交付完成时账号剩余 > 200 CU（> 80%）** | **≤ 35–50 CU** |

---

## 6. 分阶段验收里程碑（总览）

- **Phase 0（基线）**：Git 初始化、工程骨架、`manifest.json` / `app.json`、`PRD.md` / `SPEC.md` / `DESIGN.md` / `AGENTS.md` 齐备。
- **Phase 1（视觉与原型设计）**：Claude 基于 `DESIGN.md` 深化前端设计方案并落地完整静态 UI 原型（基于内置示例 Deck 可完整浏览 7 种版式、切换 5 套主题、全屏演说）。
- **Phase 2（核心引擎与 AI Workflow）**：完成 Zod Schema、增量 JSON 容错解析、Mock LLM 两阶段生成、单页微调、APS 持久化与 Vitest + `mountBundle` 测试全绿。
- **Phase 3（交付能力闭环）**：完成 `.pptx` 导出（含 Mermaid PNG 光栅化）、自包含 HTML 公开分享（`files.*` + `share.publish`）、可选生图接口（Mock 跑通）与 `anna-app validate --strict` 通过。
- **Phase 4（真实联调）**：注册 staging 账号（250 CU）、`anna-app login`、`--llm real --storage aps` 小额度冒烟验收。
- **Phase 5（发布与交付）**：`apps push → apps cut 1.0.0 → apps submit-review`，在 staging 完成真机验收并整理 GitHub 仓库与 App name / slug 提交。
