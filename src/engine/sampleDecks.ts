import { DeckSchema, type Deck } from "./schema";

const RAW_SAMPLE_DECKS: Deck[] = [
  {
    id: "sample-rfc-order-gateway",
    version: 1,
    title: "高并发订单网关架构演进（RFC-042）",
    subtitle: "从同步直写到异步削峰 + 幂等分片，支撑 50k QPS 大促峰值",
    scenario: "rfc",
    theme: "blueprint",
    createdAt: "2026-12-20T09:00:00.000Z",
    updatedAt: "2026-12-24T10:30:00.000Z",
    slides: [
      {
        id: "rfc-s1",
        layout: "cover",
        eyebrow: "RFC-042 · ARCHITECTURE REVIEW",
        title: "高并发订单网关架构演进",
        subtitle: "异步削峰、分布式幂等与无损灰度的生产级落地方案",
        notes:
          "开场 30 秒交代背景：上次大促峰值 14k QPS 时订单入口出现明显毛刺，本次 RFC 目标是在不增加 2 倍数据库成本的前提下把峰值容量提升到 50k QPS。"
      },
      {
        id: "rfc-s2",
        layout: "metrics",
        eyebrow: "01 · BOTTLENECK & TARGETS",
        title: "现状瓶颈与本次改造核心 SLA 目标",
        metrics: [
          { label: "峰值吞吐目标", value: "50k QPS", delta: "较现状 +3.5x", tone: "good" },
          { label: "下单接口 P99", value: "< 65ms", delta: "现状 480ms", tone: "good" },
          { label: "重复扣单率", value: "0.00%", delta: "强幂等保障", tone: "good" },
          { label: "DB 写入峰值", value: "-72%", delta: "队列削峰平滑", tone: "good" }
        ],
        bullets: [
          "现状核心瓶颈：网关同步等待库存、优惠券与主库事务提交，长尾请求迅速打满工作线程",
          "本次非目标（Non-Goals）：不改动下游财务清结算表结构，保持外部 OpenAPI 契约 100% 兼容"
        ],
        notes:
          "重点强调 Non-Goals，避免评审会上发散到清结算改造。480ms 到 65ms 的收益主要来自把非强一致步骤移出同步路径。"
      },
      {
        id: "rfc-s3",
        layout: "architecture",
        eyebrow: "02 · TARGET TOPOLOGY",
        title: "目标架构：网关预检 + 令牌桶 + 异步落单",
        mermaid:
          'flowchart LR\n  C["App / Web Client"] --> GW["Order Edge Gateway"]\n  GW --> RL["Redis 令牌桶 + 幂等锁"]\n  GW -->|同步快速 ACK| MQ[("Kafka Order Topic")]\n  MQ --> W1["Order Worker 分片池"]\n  W1 --> DB[("PostgreSQL 分片库")]\n  W1 --> INV["库存与风控异步校验"]',
        bullets: [
          "入口层仅做鉴权、签名校验、Redis 幂等去重与 Kafka 持久化，耗时稳定 < 25ms",
          "按 userId % 64 分区保证单用户订单严格有序，避免并发状态覆盖",
          "Worker 消费端按主库水位动态调节拉取速率，彻底隔离数据库突发抖动"
        ],
        notes:
          "指着图讲清楚同步边界：客户端拿到 ACCEPTED + orderId 后通过轻量轮询/SSE 获取最终状态，感知延迟极低但系统抗压能力质变。"
      },
      {
        id: "rfc-s4",
        layout: "code",
        eyebrow: "03 · IDEMPOTENCY GUARD",
        title: "核心实现：分布式幂等与令牌桶准入",
        code: {
          language: "typescript",
          filename: "gateway/src/idempotency.ts",
          snippet:
            "export async function acceptOrder(req: OrderReq, redis: RedisClient) {\n  const key = `idem:order:${req.userId}:${req.clientNonce}`;\n  const locked = await redis.set(key, 'PENDING', 'NX', 'EX', 300);\n  if (!locked) {\n    return { status: 'DUPLICATE', orderId: await redis.get(key) };\n  }\n  const orderId = generateSnowflakeId();\n  await kafka.publish('orders.v2', { key: req.userId, value: { orderId, ...req } });\n  await redis.set(key, orderId, 'XX', 'EX', 3600);\n  return { status: 'ACCEPTED', orderId };\n}",
          highlightLines: [3, 8, 9]
        },
        bullets: [
          "第 3 行：SET NX EX 原子抢占幂等键，防止弱网连点触发重复下单",
          "第 8 行：以 userId 作为 Kafka 分区键，保证同用户操作顺序一致",
          "第 9 行：落队列后回填真实 orderId，重试请求直接返回原单号"
        ],
        notes:
          "如果评审问 Redis 写完 PENDING 后 Kafka 挂了怎么办：catch 中显式 DEL key 并返回 503，客户端可安全重试。"
      },
      {
        id: "rfc-s5",
        layout: "comparison",
        eyebrow: "04 · TRADE-OFF ANALYSIS",
        title: "关键权衡：同步直写 vs 异步削峰",
        comparison: {
          leftTitle: "方案 A：维持同步直写 + 数据库垂直扩容",
          leftPoints: [
            "改动成本低，无需前端适配终态查询",
            "主库连接数受硬件上限约束，峰值仍会雪崩",
            "年度 RDS 硬件成本预计上升 2.8 倍",
            "下游风控抖动会直接拖垮全站下单"
          ],
          rightTitle: "方案 B：异步削峰 + 幂等分片（推荐）",
          rightPoints: [
            "入口与主库解耦，实测可扛 50k QPS 突发脉冲",
            "数据库成本零新增，资源利用率从 18% 提至 62%",
            "代价：需补齐 200ms 内终态查询体验与死信补偿",
            "具备完整灰度开关，异常 30 秒内切回同步链路"
          ]
        },
        notes:
          "主动把方案 B 的代价摆在台面上：前端需要增加一个短暂的「订单确认中」状态，但换来的是 3.5 倍容量与零额外硬件预算。"
      },
      {
        id: "rfc-s6",
        layout: "timeline",
        eyebrow: "05 · ROLLOUT PLAN",
        title: "四阶段无损灰度与一键回滚计划",
        timeline: [
          { step: "W1", title: "影子流量双写", detail: "10% 线上请求旁路演练，比对新旧链路字段差异率 = 0" },
          { step: "W2", title: "内部白名单放量", detail: "员工账号 + 压测机全链路回归，验证死信队列告警" },
          { step: "W3", title: "5% → 50% 灰度", detail: "按地域分批切流，严守 P99 < 65ms 与错误率 < 0.02%" },
          { step: "W4", title: "100% 切换", detail: "保留旧链路只读热备 14 天，异常一键回滚" }
        ],
        notes:
          "强调 W1 的影子流量阶段不会影响任何真实用户，所有回滚通过配置中心动态开关完成，无需重新发版。"
      },
      {
        id: "rfc-s7",
        layout: "bullets",
        eyebrow: "06 · DECISIONS NEEDED",
        title: "本次评审需要敲定的 3 项结论",
        bullets: [
          "确认采用方案 B（异步削峰 + Redis 幂等），批准 Kafka 64 分区集群配额申请",
          "确认客户端适配方案：优先 SSE 推送订单确认事件，降级 500ms 短轮询",
          "确认排期：下周一启动 W1 影子验证，月底前完成大促全链路压测验收"
        ],
        notes:
          "留出 5 分钟 Q&A，当场记录评审签字人与遗留风险跟踪单号。"
      }
    ]
  },
  {
    id: "sample-postmortem-payment",
    version: 1,
    title: "12·18 支付回调延迟 P1 事故深度复盘",
    subtitle: "无退避重试风暴引发的连接池雪崩：根因、修复与长期防呆",
    scenario: "postmortem",
    theme: "obsidian",
    createdAt: "2026-12-19T14:00:00.000Z",
    updatedAt: "2026-12-23T18:15:00.000Z",
    slides: [
      {
        id: "pm-s1",
        layout: "cover",
        eyebrow: "INCIDENT POSTMORTEM · SEV-1",
        title: "12·18 支付回调延迟事故复盘",
        subtitle: "Blameless Postmortem：一次 28 分钟连接池耗尽事件的根因拆解",
        notes:
          "开场先声明无指责复盘原则（Blameless）：我们关注的是系统为什么允许这次雪崩发生，而不是谁合入了哪行代码。"
      },
      {
        id: "pm-s2",
        layout: "metrics",
        eyebrow: "01 · IMPACT SUMMARY",
        title: "影响面定量评估：零资损，28 分钟恢复",
        metrics: [
          { label: "故障持续时长", value: "28 min", delta: "14:12 - 14:40", tone: "warn" },
          { label: "延迟订单占比", value: "0.42%", delta: "1,284 笔回调延迟", tone: "bad" },
          { label: "资金对账差异", value: "¥0.00", delta: "事后全量核对一致", tone: "good" },
          { label: "自动补偿率", value: "100%", delta: "14:52 积压清空", tone: "good" }
        ],
        bullets: [
          "用户侧现象：支付成功后页面停留「确认中」约 3~8 分钟，刷新后恢复正常",
          "核心底线守住：支付网关幂等校验正常，未出现任何重复入账或丢单"
        ],
        notes:
          "先给业务方和管理层吃定心丸：零资损、100% 自动补齐，但 28 分钟内告警噪音与响应链路有明显优化空间。"
      },
      {
        id: "pm-s3",
        layout: "timeline",
        eyebrow: "02 · INCIDENT TIMELINE",
        title: "关键时间线回放（UTC+8）",
        timeline: [
          { step: "14:12", title: "渠道响应毛刺", detail: "第三方银行通道偶发 3s 超时，触发回调消费者批量失败" },
          { step: "14:15", title: "重试风暴爆发", detail: "消费者 0ms 立即重入队，回调 QPS 在 90 秒内放大 11 倍" },
          { step: "14:21", title: "DB 连接池打满", detail: "支付库 active connections 飙至 100%，正常写入被阻塞" },
          { step: "14:28", title: "执行应急止血", detail: "开启重试限流阈值 + 临时切分独立读库，连接池回落" },
          { step: "14:40", title: "核心链路恢复", detail: "P99 恢复至 38ms，积压消息按 200/s 平稳泄洪完成" }
        ],
        notes:
          "注意 14:15 到 14:21 只有 6 分钟，靠人工介入几乎来不及，这证明必须把退避和熔断做进代码默认行为里。"
      },
      {
        id: "pm-s4",
        layout: "architecture",
        eyebrow: "03 · ROOT CAUSE CHAIN",
        title: "根因链条：无退避重试如何击穿数据库",
        mermaid:
          'sequenceDiagram\n  participant Bank as "外部支付通道"\n  participant Worker as "回调 Worker"\n  participant DB as "Payment DB"\n  Bank--xWorker: "偶发 3s 超时"\n  loop "0ms 无退避立即重试 x11"\n    Worker->>DB: "SELECT FOR UPDATE 锁定订单"\n    DB-->>Worker: "连接池等待队列耗尽"\n  end\n  Note over Worker,DB: "级联阻塞：正常首单回调也全部超时"',
        bullets: [
          "直接原因：上月重构移除了重试延迟配置，失败消息被立即投回队首",
          "深层原因：回调写入与状态查询共用同一 200 连接池，缺少舱壁隔离"
        ],
        notes:
          "这张时序图一眼就能看出为什么一个外部小毛刺会被我们自己放大成内部 P1 雪崩。"
      },
      {
        id: "pm-s5",
        layout: "code",
        eyebrow: "04 · FIX IMPLEMENTATION",
        title: "代码修复：带抖动指数退避 + 熔断保护",
        code: {
          language: "go",
          filename: "payment/worker/retry_policy.go",
          snippet:
            "func NextBackoff(attempt int) time.Duration {\n  if attempt > 6 {\n    return 0 // 转入死信队列并触发人工巡检\n  }\n  base := time.Second * time.Duration(1<<attempt)\n  jitter := time.Duration(rand.Int63n(int64(base / 2)))\n  return min(base+jitter, 60*time.Second)\n}",
          highlightLines: [2, 5, 6]
        },
        bullets: [
          "指数退避（2s → 4s → 8s → … ≤ 60s）强制拉平突发重试尖峰",
          "加入 50% 随机 Jitter，避免成千上万个消费者在同一毫秒齐步重打数据库",
          "超过 6 次自动路由至 DLQ，杜绝毒丸消息永久占用消费槽位"
        ],
        notes:
          "补丁已于 12·19 凌晨通过混沌压测上线，模拟外部通道 50% 超时时数据库 CPU 仍稳定在 35% 以下。"
      },
      {
        id: "pm-s6",
        layout: "bullets",
        eyebrow: "05 · ACTION ITEMS",
        title: "长期防呆与组织级改进（4 项闭环）",
        bullets: [
          "[已完成] 全量支付消费者强制接入指数退避 SDK + 最大重试上限静态 Lint 检查",
          "[本周五] 拆分支付核心写入与异步对账连接池（Bulkhead 隔离），互不影响",
          "[下周三] 新增「重试放大倍数 > 2x」前置告警，在连接池打满前 5 分钟预警",
          "[每月演练] 将「上游通道超时注入」纳入月度 GameDay 混沌测试基线"
        ],
        notes:
          "每条 Action Item 都绑定明确 DDL 和可验证标准，下周技术周会统一复查勾选状态。"
      }
    ]
  },
  {
    id: "sample-techtalk-ai-workflow",
    version: 1,
    title: "用 AI Native 工作流重构技术文档与演示",
    subtitle: "为什么「结构化 Schema + 可控分步流」远胜一次性黑盒生成",
    scenario: "tech-talk",
    theme: "swiss",
    createdAt: "2026-12-22T11:00:00.000Z",
    updatedAt: "2026-12-24T12:00:00.000Z",
    slides: [
      {
        id: "tt-s1",
        layout: "cover",
        eyebrow: "ENGINEERING TECH TALK",
        title: "AI Native 工作流工程实践",
        subtitle: "从「抽卡式 Prompt」到「确定性 Schema + 透明可控 UX」",
        notes:
          "今天分享的不是玄学提示词技巧，而是我们在 Anna 平台上构建 AI 原生应用时总结出的四条工程化范式。"
      },
      {
        id: "tt-s2",
        layout: "bullets",
        eyebrow: "01 · THE SHIFT",
        title: "AI App 与传统 CRUD 应用的三个本质差异",
        bullets: [
          "输出是非确定性的：必须用 Zod / JSON Schema 在边界层做强校验与降级兜底",
          "延迟是秒级的：不能让用户干等 30 秒，必须靠分阶段审批 + 流式增量上屏重塑体感",
          "Token 与 CU 即成本：每一次盲目全量重试和冗余上下文，都是真金白银的账单"
        ],
        notes:
          "这三点直接决定了 AI App 是「玩具 Demo」还是「工程师每天真正在用的生产工具」。"
      },
      {
        id: "tt-s3",
        layout: "architecture",
        eyebrow: "02 · CONTROLLABLE PIPELINE",
        title: "两阶段可控 Workflow：先审大纲，再流式出页",
        mermaid:
          'flowchart TD\n  IN["输入 RFC / Markdown"] --> S1["Step 1: 大纲生成 maxTokens=900"]\n  S1 --> GATE{"用户审阅 / 增删改"}\n  GATE -->|确认| S2["Step 2: NDJSON 流式造页"]\n  S2 --> PARSE["增量清洗 + Zod 校验"]\n  PARSE --> UI["1280x720 画布实时渲染"]\n  UI --> EDIT["单页局部精修（仅传 1 页上下文）"]',
        bullets: [
          "人类在环（Human-in-the-loop）：大纲阶段用极低成本把方向锁死",
          "NDJSON 逐行解析：每完成 1 页立即上屏，即便尾页截断也不丢失前序成果",
          "单页微调隔离上下文：输入 Token 锐减 80%，支持一键 Undo 回退"
        ],
        notes:
          "这就是我们正在运行的 SlidePilot 自身采用的架构——把不可控的大任务拆成边界清晰的小状态机。"
      },
      {
        id: "tt-s4",
        layout: "code",
        eyebrow: "03 · RESILIENT PARSING",
        title: "工程细节：流式增量提取 NDJSON 对象",
        code: {
          language: "typescript",
          filename: "src/engine/parser.ts",
          snippet:
            "export function extractCompleteLines(buffer: string) {\n  const lines = buffer.split('\\n');\n  const remainder = lines.pop() ?? '';\n  const slides: Slide[] = [];\n  for (const line of lines) {\n    const clean = stripCodeFence(line).trim();\n    if (!clean.startsWith('{')) continue;\n    slides.push(sanitizeSlide(JSON.parse(clean), crypto.randomUUID()));\n  }\n  return { slides, remainder };\n}",
          highlightLines: [3, 6, 8]
        },
        bullets: [
          "保留未闭合的最后一行作为 remainder，等待下一帧 token 拼接",
          "自动剥离模型偶尔夹带的 ```json 代码围栏，避免整批失败",
          "单页校验失败走字段级降级（sanitizeSlide），绝不阻塞页面渲染"
        ],
        notes:
          "真实生产环境里 LLM 总会偶尔多输出一句解释或代码围栏，把容错做在解析器里比把 Prompt 写到 2000 字更稳健。"
      },
      {
        id: "tt-s5",
        layout: "comparison",
        eyebrow: "04 · ARCHITECTURE COMPARISON",
        title: "一次性吐 HTML vs 结构化 Slide-as-Data",
        comparison: {
          leftTitle: "黑盒直出 HTML / CSS",
          leftPoints: [
            "单页动辄 1,200+ output tokens，费用高且慢",
            "小屏窗口或长文本极易重叠、裁切、崩版",
            "难以双向表单编辑，更难导出原生可编辑 .pptx",
            "换一套主题等于把整套 PPT 重新生成一遍"
          ],
          rightTitle: "结构化 JSON + 本地版式引擎",
          rightPoints: [
            "只输出纯语义数据，Token 消耗降低约 78%",
            "1280×720 固定基准缩放，全视口零错位",
            "天然支持表单直改、单页 AI 精修与 1:1 PPTX 导出",
            "5 套主题毫秒级热切换，0 额外模型调用"
          ]
        },
        notes:
          "把确定性的视觉排版交给前端工程，把发散性的提炼总结交给大模型，各司其职才是最优雅的解法。"
      },
      {
        id: "tt-s6",
        layout: "metrics",
        eyebrow: "05 · REAL-WORLD RESULTS",
        title: "工程化落地效果：又快、又稳、又省额度",
        metrics: [
          { label: "Token 成本降幅", value: "-78%", delta: "结构化 JSON 输出", tone: "good" },
          { label: "首页可见时间", value: "2.3s", delta: "NDJSON 流式渲染", tone: "good" },
          { label: "单测覆盖核心", value: "100%", delta: "engine/ 零 UI 耦合", tone: "good" },
          { label: "整套演练预算", value: "< 35 CU", delta: "250 额度留余 >85%", tone: "good" }
        ],
        bullets: [
          "所有核心业务逻辑沉淀在纯 TS 引擎层，脱离浏览器毫秒级跑完 Vitest 与 mountBundle 回归",
          "感谢聆听！欢迎使用右上角「分享链接」或导出「.pptx」直接带走本套演示"
        ],
        notes:
          "收尾呼吁现场观众直接扫码/点分享链接体验，用产品本身证明工程方案的说服力。"
      }
    ]
  }
];

export const SAMPLE_DECKS: readonly Deck[] = RAW_SAMPLE_DECKS.map((deck) =>
  DeckSchema.parse(deck)
);

export function cloneSampleDeck(sampleId: string, newId?: string): Deck {
  const found =
    SAMPLE_DECKS.find((d) => d.id === sampleId) ?? SAMPLE_DECKS[0];
  const now = new Date().toISOString();
  return {
    ...structuredClone(found),
    id: newId ?? `${found.id}-${Date.now()}`,
    createdAt: now,
    updatedAt: now,
    share: undefined
  };
}
