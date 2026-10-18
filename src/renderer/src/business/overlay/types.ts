/** 悬浮小窗（符文 / 出装）的共享类型。 */

/** LCU 返回的一条符文方案 */
export interface RuneOption {
  /** 基石符文 id（= perkIds[0]，页面里单独取出来方便渲染） */
  keystone?: number
  /** 主系基石 + 三个小符文 + 副系 + 三个属性碎片的 perk id 列表 */
  perkIds: number[]
  winRate: number
  pickRate: number
}

/** 出装的一个阶段（出门 / 核心 / 成型） */
export interface BuildPhaseView {
  label: string
  winRate: number
  pickRate: number
  items: { id: number; icon?: string }[]
}

/** 符文 id 拆分结果 */
export interface PerkParts {
  primary: number[]
  secondary: number[]
  shards: number[]
}
