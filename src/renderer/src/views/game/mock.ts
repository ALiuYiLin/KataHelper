/**
 * 对局助手 · 选人阶段（设计稿帧 FdsFG）里**确实没有数据源**的假数据。
 *
 * 选人会话、双方阵容、玩家名字/头像/段位、英雄名与图标、我的熟练度、推荐符文、
 * 推荐出装都已经换成真实 LCU / DDragon 数据（见 ./useChampSelect.ts）。
 * 剩下的几块 LCU、DDragon 与本地对局历史里都没有对应接口，只能保留设计稿文案。
 */

/** 设计稿 MatchStatus.Steps 的四个阶段（当前进行到第几步由 session.timer.phase 真实推导） */
export const PHASE_STEPS = ['禁用英雄', '选用英雄', '符文调整', '进入对局'] as const

/* ------------------------------------------------------------------ 开黑组队 v2 */

// TODO(数据源): LCU 选人会话不提供开黑分组
// `/lol-champ-select/v1/session` 的 ChampSelectPlayer 只有 cellId / puuid / summonerId / assignedPosition，
// 没有任何 party 字段；`/lol-lobby/v2/lobby/members` 只在**进入对局前的大厅**可用，选人阶段拿不到。
// **可能的真数据源**：`GET /lol-premade-voice/v1/participants` —— 实测不在队伍里时返回 `200 []`
// （不是 404），看着就是"当前开黑队伍成员"；但没进过队伍，非空时的字段名没实测过，按约定不猜字段名。
// 以后真组队进一次选人、打一次那个接口拿到字段，就能把下面这块换成真数据（详见 docs/lcu-api-opportunities.md §6）。
// 所以下面整块编组只能用 mock：优先按名字对上真实玩家，对不上按槽位顺序，接不到真实分组前不要删。

/**
 * 组队（开黑）编组方案 —— 设计稿 `DESIGN/todo.md` §7（对局助手 = 头像左上角角标 + 整行组队色打底）。
 *
 * - 角标底色 `var(--party-N-solid)`（实底，白字）：设计稿的 `PartyBadge` 引用的是 `$party-N-solid`，
 *   但 `.pen` 的 variables 里**没有定义这四个变量**（悬空引用，节点上拿到的是字面量
 *   `#5B6EF5` / `#33AE93` / `#9B5CF0` / `#D08F24`），已按 `DESIGN/todo.md` §四 补进 `styles/tokens.css`。
 * - 整行打底 `var(--party-N-bg)`（半透明那档）：设计稿 Player 节点的 `$party-N-bg`。
 * - **编组人数**：蓝 2+2+1 / 红 3+1+1；「无标记」的玩家不拿角标、不打底。
 */
export type PartySide = 'blue' | 'red'

/** 一个开黑小组的展示信息 */
export interface PartyAssignment {
  /** 第几组，直接显示在角标上 */
  id: number
  /** 角标底色，tokens.css 的 --party-N-solid（实底） */
  solid: string
  /** 整行打底色，tokens.css 的 --party-N-bg（半透明） */
  bg: string
}

/** 第 1..4 组的实底色变量名（设计稿 `$party-N-solid`，值见 tokens.css；4 组为预留） */
export const PARTY_SOLID_VAR = [
  'var(--party-1-solid)',
  'var(--party-2-solid)',
  'var(--party-3-solid)',
  'var(--party-4-solid)'
] as const

/** 组号 → 配色；超出 4 组循环复用（与 `components/ui/badge.ts` 的 partyColor 同一约定） */
export function partyAssignment(partyId: number): PartyAssignment {
  const index = ((Math.max(1, partyId) - 1) % 4) + 1
  return {
    id: partyId,
    solid: PARTY_SOLID_VAR[index - 1],
    bg: `var(--party-${index}-bg)`
  }
}

/**
 * 编组方案：**优先按名字匹配**（真实会话里玩家名字对得上，就用真实的那几个人）；
 * 一队名字全部对不上时，改用 `PARTY_SLOT_MOCK` 的槽位顺序兜底（蓝 2+2+1 / 红 3+1+1）。
 */
export const PARTY_NAME_MOCK: Record<string, { side: PartySide; group: number }> = {
  // 蓝色方 · 组队1（靛蓝）
  Nightfall: { side: 'blue', group: 1 },
  小怪兽阿布: { side: 'blue', group: 1 },
  // 蓝色方 · 组队2（青绿）
  RiftWalker: { side: 'blue', group: 2 },
  沉默的羔羊: { side: 'blue', group: 2 },
  // Hide on bush = 你（单排，无标记）
  // 红色方 · 组队3（紫罗兰）
  一只小狐狸: { side: 'red', group: 3 },
  K1lljoy: { side: 'red', group: 3 },
  月下独狼: { side: 'red', group: 3 }
  // DarkPhoenix / Seraphine = 无标记
}

/** 名字对不上时的槽位兜底（下标 = 队伍内第几个人，null = 该槽位无标记） */
export const PARTY_SLOT_MOCK: Record<PartySide, (number | null)[]> = {
  blue: [1, 1, 2, 2, null],
  red: [null, 3, 3, 3, null]
}

/** 归一化后的组队名单 key → 组号（避免每次遍历） */
const PARTY_LOOKUP: Record<PartySide, Map<string, number>> = {
  blue: new Map(),
  red: new Map()
}
for (const [mockName, entry] of Object.entries(PARTY_NAME_MOCK)) {
  PARTY_LOOKUP[entry.side].set(mockName.trim().toLowerCase(), entry.group)
}

/** 名字只按名字匹配（**不做槽位兜底**）：命中 = 真实会话里这位玩家确实属于设计稿那一组 */
export function matchPartyGroup(side: PartySide, name: string): PartyAssignment | null {
  const group = PARTY_LOOKUP[side].get((name ?? '').trim().toLowerCase())
  return group === undefined ? null : partyAssignment(group)
}

/**
 * 槽位兜底：真实会话里**一个名字都对不上**（例如国服名字与设计稿不同）时，
 * 按设计稿的编组方案给槽位顺序分组（蓝 2+2+1 / 红 3+1+1）。
 *
 * 只在「该队名字全部对不上」时使用 —— 否则设计稿里明确无标记的 DarkPhoenix / Seraphine
 * 会被槽位吞进组队3。
 */
export function slotPartyGroup(side: PartySide, slot: number): PartyAssignment | null {
  const fallback = PARTY_SLOT_MOCK[side]?.[slot]
  return typeof fallback === 'number' ? partyAssignment(fallback) : null
}

/** 我的选择面板 Background（设计稿 Showcase 的渐变） */
// TODO(数据源): LCU / DDragon 都没有「英雄主题色」字段（champion-summary 只有 squarePortraitPath），
// 皮肤原画在 LCU 端口上而 index.html 的 CSP 只放行 DDragon 图片，先保留设计稿渐变。
export const SHOWCASE_GRADIENT = 'linear-gradient(160deg, #584179 0%, #1a2230 100%)'

/** 队列名与副标题（设计稿 MatchStatus 的左侧） */
// TODO(数据源): 队列 id 要 /lol-gameflow/v1/session 的 gameData.queue（不在选人时返回 404，
// 本机没进过选人状态、字段无法实测），大区名要 /lol-platform-config 或 configStore.platformId，
// 「队列中 N 位好友」要 /lol-chat/v1/friends。三样都拿到后再替换这段文案。
export const QUEUE_MOCK = {
  queue: '单双排位 · 征召模式',
  sub: '艾欧尼亚 · 队列中 2 位好友'
}

/** 阵容分析（己方五人伤害构成 + 三项能力） */
// TODO(数据源): LCU 与 DDragon 都没有阵容分析 / 伤害构成 / 控制与团战能力接口。
// 只能自己长期统计对局：/lol-match-history/v1/game-timelines/{gameId} 有分均经济与伤害，
// 但目前没有封装，也没有英雄定位评分表，先保留设计稿文案。
export const COMPOSITION_MOCK = {
  sub: '己方五人伤害构成',
  damage: [
    { pct: '42%', label: '物理伤害', width: 27, color: 'var(--loss)' },
    { pct: '38%', label: '魔法伤害', width: 24, color: 'var(--blade-strong)' },
    { pct: '20%', label: '真实伤害', width: 13, color: 'var(--blade-gold)' }
  ],
  metrics: [
    { label: '控制能力', value: '强', tone: 'win' },
    { label: '团战能力', value: '均衡', tone: 'blade' },
    { label: '分推压力', value: '中等', tone: 'gold' }
  ]
}

/** 对局预测（双方胜率条） */
// TODO(数据源): LCU 没有胜负预测接口。可用的原料是双方段位（v2/tiers，已接）
// 与双方近期战绩（products/lol/{puuid}/matches，敌人 puuid 常常是 obfuscated 拿不到），
// 也没有现成的胜率模型，先保留设计稿数值。
export const PREDICTION_MOCK = {
  sub: '基于近 30 日数据',
  blue: 54,
  red: 46,
  left: '蓝色方 略占优势',
  right: '红色方 46%'
}
