/**
 * 对局详情的类型：记分板 / 队伍块 / 符文图标。
 *
 * 从 `views/match/types.ts`（307 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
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
  /** 中文分路（上单 / 打野 / 中路 / 下路 / 辅助），来自 LCU 的 timeline.lane */
  lane: string
  participation: number
  damage: number
  damageText: string
  /** 相对全场最高伤害的百分比，用来画对比条 */
  damagePercent: number
  /** 承受伤害（设计稿概览的伤害第二条） */
  damageTaken: number
  damageTakenText: string
  damageTakenPercent: number
  /** 伤害构成（设计稿 PlayerRow 的伤害条是三段：物理 / 魔法 / 真实） */
  damageParts: { physical: number; magic: number; true: number }
  /** 承伤构成（同一套三段口径） */
  takenParts: { physical: number; magic: number; true: number }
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
