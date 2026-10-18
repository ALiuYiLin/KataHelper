/**
 * 对局详情的类型：出装顺序 / 技能加点 / 符文行。
 *
 * 从 `views/match/types.ts`（307 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
import type { RuneVisual } from './scoreboard'

export interface BuildRow {
  key: string
  /** 购买时间：SGP 的 ITEM_PURCHASED；拿不到时是 '—' */
  time: string
  icon: string
  name: string
  gold: number
  isTrinket: boolean
}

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
