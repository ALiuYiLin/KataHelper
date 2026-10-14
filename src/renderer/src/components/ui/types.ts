/** 复用组件的视图模型类型（`<script setup>` 里不能 export，统一放这里） */

/** 战绩行视图模型：页面负责把 LCU 数据映射成它 */
export interface MatchRowData {
  win: boolean
  championName: string
  championIcon?: string
  position?: string
  queue?: string
  /** 形如 "8 / 2 / 12" */
  kda?: string
  /** 形如 "KDA 10.0" */
  kdaRatio?: string
  cs?: number
  /** 形如 "6.2 /分" */
  csPerMin?: string
  /** 已解析好的装备图标 URL，空槽位传 undefined/null */
  items?: (string | null | undefined)[]
  duration?: string
  timeAgo?: string
}

export interface SegmentOption {
  label: string
  value: string | number
}

export interface MiniBar {
  /** 0-100 相对高度 */
  height: number
  tone?: 'win' | 'loss' | 'accent'
  label?: string
}
