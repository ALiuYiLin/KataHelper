/**
 * 对局详情页（设计稿帧 `i2bLtq` / `BHGgT`）的本地类型。
 *
 * 时间线的结构 LCU 没有 DTO 定义，这里按**实测返回**声明：
 * `GET /lol-match-history/v1/game-timelines/{gameId}` → `{ frames: [...] }`，
 * 每帧一分钟，帧内是 `participantFrames`（每人 totalGold / minionsKilled / level…）
 * 和 `events`（实测 21 局里只出现过 CHAMPION_KILL / ELITE_MONSTER_KILL / BUILDING_KILL，
 * **没有** SKILL_LEVEL_UP / ITEM_PURCHASED，所以技能加点与购买时间拿不到）。
 *
 * 这些类型只属于本页面，放在 views/match/ 里，不动 `types/`。
 */

/** 时间线帧里的一名玩家（实测字段） */
export interface TimelineFrameParticipant {
  participantId: number
  totalGold: number
  currentGold: number
  level: number
  /** 补刀（不含野怪） */
  minionsKilled: number
  /** 野怪击杀 */
  jungleMinionsKilled: number
  xp: number
  position?: { x: number; y: number }
}

/** 时间线事件（实测字段；不同类型只填各自的字段） */
export interface TimelineEvent {
  type: string
  timestamp: number
  killerId?: number
  victimId?: number
  assistingParticipantIds?: number[]
  /** CHAMPION_KILL 实测恒为 0；BUILDING_KILL 是**被推一方**的 teamId */
  teamId?: number
  monsterType?: string
  monsterSubType?: string
  buildingType?: string
  towerType?: string
  laneType?: string
}

export interface TimelineFrame {
  timestamp: number
  events: TimelineEvent[]
  participantFrames: Record<string, TimelineFrameParticipant>
}

export interface GameTimeline {
  frames: TimelineFrame[]
}

/** 回放（GET /lol-replays/v1/configuration，实测字段） */
export interface ReplayConfiguration {
  gameVersion?: string
  isLoggedIn?: boolean
  isPlayingGame?: boolean
  isPlayingReplay?: boolean
  isReplaysEnabled?: boolean
  isReplaysForEndOfGameEnabled?: boolean
  isReplaysForMatchHistoryEnabled?: boolean
  minutesUntilReplayConsideredLost?: number
}

/** 回放元数据（GET /lol-replays/v1/metadata/{gameId}，实测 `{gameId,state,downloadProgress}`） */
export interface ReplayMetadata {
  gameId?: number
  /** 实测见过 `download`；也可能是 available / lost / incompatible 等 */
  state?: string
  downloadProgress?: number
}

/* ------------------------------------------------------------------ 视图模型 */

/** 一个符文/符文系的展示信息；tone 是 tokens.css 里的颜色变量 */
export interface RuneVisual {
  name: string
  icon: string
  tone: string
}

export interface PlayerBadge {
  label: string
  icon: string
  background: string
  color: string
  iconColor?: string
}

export interface ScoreboardPlayer {
  participantId: number
  /** 点这一行要跳去看 TA 的战绩，所以带上 puuid */
  puuid: string
  teamId: number
  isMe: boolean
  name: string
  championId: number
  championName: string
  championIcon: string
  initial: string
  level: number
  spellIcons: string[]
  primaryRune: RuneVisual | null
  keystoneRune: RuneVisual | null
  subRune: RuneVisual | null
  /** 段位文案（真实：GET /lol-ranked/v2/tiers；查不到是 '—'） */
  rank: string
  badges: PlayerBadge[]
  kda: string
  participation: number
  damage: number
  damageText: string
  /** 相对全场最高伤害的百分比，用来画对比条 */
  damagePercent: number
  /** 承受伤害（设计稿概览的伤害第二条） */
  damageTaken: number
  damageTakenText: string
  damageTakenPercent: number
  /** 经济与分均（设计稿概览的 GoldCell） */
  gold: number
  goldText: string
  goldPerMin: string
  cs: number
  csPerMin: string
  vision: number
  /** 6 件装备图标（空格子为 null） */
  items: (string | null)[]
  trinket: string | null
}

/** 战略点（设计稿概览的 Objectives 行）：图标 + 数量 */
export interface ObjectiveCell {
  /** AppIcon 的名字（castle / gem / flame / crown / bug / shield） */
  icon: string
  label: string
  count: number
}

export interface TeamBan {
  championId: number
  name: string
  icon: string
}

export interface TeamBlock {
  teamId: number
  name: string
  win: boolean
  kills: number
  deaths: number
  assists: number
  gold: number
  goldText: string
  towerKills: number
  /** 六个战略点（塔 / 水晶 / 小龙 / 大龙 / 巢虫 / 先锋），顺序对齐设计稿 */
  objectives: ObjectiveCell[]
  /** "先拿：防御塔 · 巨龙"；没有先拿记录时是空串 */
  firstText: string
  bans: TeamBan[]
  players: ScoreboardPlayer[]
}

export interface GoldCurvePoint {
  minute: number
  blue: number
  red: number
  /** 蓝色方 - 红色方 */
  diff: number
}

/**
 * 时间线的 5 种数据类型（设计稿 `gSxRz` 的 Side「数据类型」）。
 * 前 3 种 LCU 的每分钟帧就有；后 2 种只有 SGP 的 `damageStats` 有。
 */
export type MetricKey = 'gold' | 'cs' | 'xp' | 'damageDealt' | 'damageTaken'

/** 某一种数据类型在某一分钟的双方数值（团队合计） */
export interface MetricPoint {
  minute: number
  blue: number
  red: number
  diff: number
}

export type MetricCurves = Record<MetricKey, MetricPoint[]>

/** 「详尽」表的一列（一个玩家）+ 摊平后的取值 */
export interface DetailPlayer {
  participantId: number
  puuid: string
  name: string
  championIcon: string
  initial: string
  /** 字段名 → 值（LCU stats + SGP participant + 我们自己补的 akariScore 等） */
  values: Record<string, unknown>
}

export interface DamagePart {
  label: string
  percent: number
  text: string
  tone: string
}

export interface DamageSummary {
  totalText: string
  parts: DamagePart[]
  mineText: string
  theirsText: string
  minePercent: number
}

export interface MyPerformance {
  /** 评分（拿不到，见 mock.ts） */
  rating: string
  /** 伤害占比（真实：我对队伍伤害的占比） */
  sharePercent: number
  damageRank: number
  kda: string
  kdaRatio: string
  participation: number
  vision: number
  cs: number
  csPerMin: string
  note: string
}

export interface CompareRow {
  label: string
  aText: string
  bText: string
  aPercent: number
  bPercent: number
}

export interface EventRow {
  time: string
  text: string
  /** 蓝 = 100 / 红 = 200 / 0 = 判不出来 */
  teamId: number
  tone: 'win' | 'loss' | 'muted'
  /** 概览卡只列「一血 + 中立资源 + 推塔」这类目标事件 */
  objective: boolean
  /**
   * 事件标签（设计稿 `z56QY8` 每行右侧的 Tags）：
   * 一血 / 双杀 / 三杀 / 四杀 / 五杀 / 团灭 —— 全部从时间线事件流推算
   */
  tags?: string[]
}

export interface LaneSide {
  participantId: number
  name: string
  championIcon: string
  initial: string
}

export interface LaneRow {
  position: string
  mine: LaneSide | null
  enemy: LaneSide | null
  /** 15 分钟口径的经济差（我方 - 对方）；拿不到时间线是 null */
  goldDiff: number | null
  csDiff: number | null
  goldText: string
  csText: string
  /** 这一行是不是我 */
  isMe: boolean
}

export interface BuildRow {
  key: string
  /** 购买时间：SGP 的 ITEM_PURCHASED；拿不到时是 '—' */
  time: string
  icon: string
  name: string
  gold: number
  isTrinket: boolean
}

/** 构建 tab 的一步（一次「成品装」购买） */
export interface BuildStep {
  key: string
  itemId: number
  icon: string
  name: string
  gold: number
  /** "12:34"；SGP 没给就是 '—' */
  time: string
  /** 排序用（毫秒）；没有时间的排在最后 */
  order: number
  isTrinket: boolean
}

export interface RuneRow {
  participantId: number
  isMe: boolean
  name: string
  championIcon: string
  initial: string
  primary: RuneVisual | null
  keystone: RuneVisual | null
  sub: RuneVisual | null
  /** 主/副系里全部符文的名称，用作 tooltip */
  detail: string
}
