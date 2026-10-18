/**
 * LCU 类型：英雄 / 熟练度 / 装备 / 符文页。
 *
 * 从 `types/lcu.ts`（398 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
export interface LolChampionMastery {
  championId: number
  championLevel: number
  championPoints: number
  championPointsSinceLastLevel: number
  championPointsUntilNextLevel: number
  championSeasonMilestone: number
  /** 最高评分，如 "S+" */
  highestGrade: string
  /** 毫秒时间戳 */
  lastPlayTime: number
  markRequiredForNextLevel: number
  milestoneGrades: string[]
  puuid: string
  tokensEarned: number
}

export interface LcuChampionSummary {
  id: number
  /** 中文名，如「黑暗之女」 */
  name: string
  /** 描述/称号 */
  description: string
  /** 英文别名，如 "Annie"（DDragon 用它拼图标） */
  alias: string
  contentId: string
  squarePortraitPath: string
  roles: string[]
  /** 选人网格里才有：熟练度等 */
  masteryLevel?: number
  masteryPoints?: number
  freeToPlay?: boolean
  disabled?: boolean
}

export interface LcuItem {
  id: number
  name: string
  description: string
  active: boolean
  inStore: boolean
  from: number[]
  to: number[]
  categories: string[]
  /** 单价 */
  price: number
  /** 合成总价 */
  priceTotal: number
  iconPath: string
}

export interface LolPerkPage {
  id: number
  name: string
  current: boolean
  isActive: boolean
  isDeletable: boolean
  isEditable: boolean
  isValid?: boolean
  primaryStyleId: number
  subStyleId: number
  selectedPerkIds: number[]
  autoModifiedSelections?: number[]
  order?: number
}

export interface RecommendedPerkPage {
  championId?: number
  position: string
  primaryPerkStyleId: number
  subPerkStyleId?: number
  keystone?: { id?: number; name?: string; iconPath?: string } | number
  perks?: unknown[]
  primaryRecommendationAttribute?: string
  isDefaultPosition?: boolean
  isRecommendationOverride?: boolean
  recommendationChampionId?: number
  [key: string]: unknown
}
