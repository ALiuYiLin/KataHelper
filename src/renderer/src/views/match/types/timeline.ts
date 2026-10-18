/**
 * 对局详情的类型：时间线 / 曲线 / 对线差 / 事件。
 *
 * 从 `views/match/types.ts`（307 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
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
  /** 事件发生点（峡谷世界坐标 0~15000）；三类事件实测都有 */
  position?: { x: number; y: number }
}

export interface TimelineFrame {
  timestamp: number
  events: TimelineEvent[]
  participantFrames: Record<string, TimelineFrameParticipant>
}

export interface GameTimeline {
  frames: TimelineFrame[]
}

export interface GoldCurvePoint {
  minute: number
  blue: number
  red: number
  /** 蓝色方 - 红色方 */
  diff: number
}

export type MetricKey = 'gold' | 'cs' | 'xp' | 'damageDealt' | 'damageTaken'

export interface MetricPoint {
  minute: number
  blue: number
  red: number
  /** 蓝队 5 人平均（设计稿 gSxRz「显示」里的「蓝队平均」） */
  blueAvg?: number
  /** 红队 5 人平均（「红队平均」） */
  redAvg?: number
  diff: number
}

export type MetricCurves = Record<MetricKey, MetricPoint[]>

/** 单个玩家的某个指标序列（设计稿 gSxRz「玩家（可多选对比曲线）」用） */
export interface PlayerMetricSeries {
  participantId: number
  name: string
  championIcon: string
  /** 该玩家在主色系里的区分色 */
  color: string
  points: { minute: number; value: number }[]
}

/** participantId → 5 种指标各自的序列 */
export type PlayerMetricMap = Record<MetricKey, PlayerMetricSeries[]>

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

/** 事件里的一位英雄（击杀者 / 受害者 / 助攻） */
export interface EventActor {
  participantId: number
  name: string
  championIcon: string
  initial: string
}

/** 一次击杀里「某个参与者用某个技能打出的伤害」（SGP victimDamageDealt 的一条） */
/**
 * 伤害来源分类。实测规则（SGP `victimDamageDealt/Received`）：
 *
 * - `item`     ：spellName 形如 `6631active` —— **装备 id + active**（6631 = 挺进破坏者）
 * - `summoner` ：spellName 以 `summoner` 开头（summonerdot / summonersnowball / summonersmite…）
 * - `basic`    ：basic 标记，或 spellSlot 63/64/65/73
 * - `ability`  ：spellSlot 0..3（Q/W/E/R）或 spellName 能与英雄技能对上
 * - `minion` / `monster` / `turret`：name 是 HA_*Minion* / SRU_* / Turret_*
 * - `other`    ：其余（多数是装备或符文的持续特效，SGP 不给名字）
 */
export type DamageSourceKind =
  | 'ability'
  | 'basic'
  | 'item'
  | 'summoner'
  | 'minion'
  | 'monster'
  | 'turret'
  | 'other'

export interface EventDamageHit {
  participantId: number
  /** 英雄 id（前端用它查 DDragon 别名 → 技能图标 / 中文名） */
  championId: number
  name: string
  championIcon: string
  /** SGP 给的技能内部名（小写，如 kaisaq / summonerdot） */
  spellName: string
  /** 技能槽：0..3 = Q/W/E/R，63 = 普攻，-1/缺省 = 装备或其它来源 */
  slot?: number
  /** 是否普攻（SGP 的 basic 标记） */
  basic?: boolean
  /** 来源分类（实测规则见 detailEvents.classifyHit） */
  kind?: DamageSourceKind
  /** 装备 id：spellName 形如 `6631active` 时解析出来 */
  itemId?: number
  /** SGP 的 name 字段原值（英雄别名 / 小兵 / 野怪 / 建筑 名） */
  sourceName?: string
  physical: number
  magic: number
  trueDamage: number
  total: number
  /** 主伤害类型（三段里最大的那个），UI 用彩色圆点表示 */
  type: 'physical' | 'magic' | 'true'
}

/** 按参与者分组的伤害明细（设计稿 f8EI4S 的 Group 行） */
export interface EventDamageGroup {
  participantId: number
  name: string
  championIcon: string
  total: number
  /** 占总伤害百分比（整数 0~100） */
  percent: number
  hits: EventDamageHit[]
}

/** 一次击杀的伤害构成（设计稿 f8EI4S「伤害明细」弹层） */
export interface EventDamage {
  total: number
  physical: number
  magic: number
  trueDamage: number
  /** 平坦的技能命中列表（按参与者 + 技能聚合） */
  hits: EventDamageHit[]
  /** 按参与者分组，伤害高的在前 */
  groups: EventDamageGroup[]
}

export interface EventRow {
  time: string
  text: string
  /** 事件类型：击杀 / 中立资源 / 建筑（设计稿 z56QY8 的行结构按它分支） */
  kind: 'kill' | 'monster' | 'building' | 'other'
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
  /** 击杀者（只有 CHAMPION_KILL 有） */
  killer?: EventActor
  /** 受害者 */
  victim?: EventActor
  /** 助攻者（LCU 的 assistingParticipantIds，实测 0~4 个） */
  assists?: EventActor[]
  /** 伤害明细（只有 CHAMPION_KILL 有；数据来自 SGP，LCU 没有） */
  damage?: EventDamage
  /** 事件发生点（峡谷世界坐标，0~15000；三类事件都有） */
  position?: { x: number; y: number }
}
