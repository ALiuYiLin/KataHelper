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
// 以后真组队进一次选人、打一次那个接口拿到字段，就能把下面这块换成真数据（详见 docs/archive/lcu-api-opportunities.md §6）。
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

/*
 * 原来的「按名字匹配设计稿名单 + 槽位兜底（蓝 2+2+1 / 红 3+1+1）」编组方案已经删掉：
 * 真实对局里它会显示**根本不存在**的开黑分组，比不显示更糟。
 *
 * 现在只保留一种真实标记：`partyAssignment(1)` = 「和我一起排队的人」，
 * 数据来自大厅 `GET /lol-lobby/v2/lobby` 的 members（见 useChampSelect.ts 的 captureLobby）。
 * 会话拿到的是哪个组、敌人有没有开黑，LCU 都不暴露，所以认不出来就不标。
 */

/** 我的选择面板 Background（设计稿 Showcase 的渐变） */
// TODO(数据源): LCU / DDragon 都没有「英雄主题色」字段（champion-summary 只有 squarePortraitPath），
// 皮肤原画在 LCU 端口上而 index.html 的 CSP 只放行 DDragon 图片，先保留设计稿渐变。
export const SHOWCASE_GRADIENT = 'linear-gradient(160deg, #584179 0%, #1a2230 100%)'

/*
 * QUEUE_MOCK / COMPOSITION_MOCK / PREDICTION_MOCK 已经删掉，改成真实数据：
 * - 队列名 / 副标题 → 会话的 `queueId`（官方 schema 确认）+ 静态队列表 + 大厅开黑人数
 * - 阵容分析 → 按 DDragon 英雄定位统计我方物理/魔法倾向与职能人数（百分比 = 人数占比）
 * - 对局预测 → 双方**平均段位**对比（LCU 没有胜负预测接口，所以不编胜率）
 * 见 useChampSelect.ts 的 queueLabel / queueSub / composition / prediction。
 */
