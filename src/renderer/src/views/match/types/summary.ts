/**
 * 对局详情的类型：伤害构成 / 我的表现 / 队伍对比 / 详尽表。
 *
 * 从 `views/match/types.ts`（307 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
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

export interface DetailPlayer {
  participantId: number
  puuid: string
  name: string
  championIcon: string
  initial: string
  /** 字段名 → 值（LCU stats + SGP participant + 我们自己补的 akariScore 等） */
  values: Record<string, unknown>
}
