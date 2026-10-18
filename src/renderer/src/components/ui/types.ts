import type { MatchTag } from './matchTags'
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
  /**
   * 战绩标签（设计稿 `Badge1–4`，最多 4 个）。
   * 计数式写法如 `单杀x5`，样式表按 `x\d+$` 剥后缀匹配。
   */
  badges?: string[]
  /**
   * 开黑组队：`id` 是第几组（决定组队色），`size` 是这一组的人数，
   * 会画在头像左下角的角标上（设计稿 `DuoBadge`）。
   */
  party?: { id: number; size?: number }

  /* ---- 设计稿 MatchRow（L08CcY）三段式里新增的几块 ---- */
  /** L1 的 Config：两个召唤师技能图标 */
  spells?: (string | null | undefined)[]
  /** L1 的 Config：基石 + 主系 + 副系 图标 */
  runes?: { keystone?: string; primary?: string; secondary?: string }
  /** L1 的 DmgCol：队伍伤害占比（0~100）+ 已格式化的伤害值（如 32.4K） */
  damage?: { pct?: number; value?: string }
  /** L3 的地图名（中文） */
  map?: string
  /** 右侧 Roster：整局 10 人（蓝 5 + 红 5） */
  roster?: MatchRowRoster

  /* ---- 设计稿（当前版）新增 ---- */
  /** 参团率（0~100），KdaCol 第二行显示成 `KDA 10.0 · 参团 45%` */
  killParticipation?: number
  /** 战绩列表项标签（多杀 / 全场·队内第一 / 单杀…），优先于 badges */
  matchTags?: MatchTag[]
}

export interface MatchRowRoster {
  blue: { icon?: string; name: string }[]
  red: { icon?: string; name: string }[]
}

export interface SegmentOption {
  label: string
  value: string | number
  /** 设计稿的 tab 是「图标 + 文字」（对局详情的 5 个 tab 就是这样） */
  icon?: string
}

export interface MiniBar {
  /** 0-100 相对高度 */
  height: number
  tone?: 'win' | 'loss' | 'accent'
  label?: string
}

/**
 * 系统状态（设计稿 `D6h8C` 要求每个数据界面都支持四种非成功态）
 * - loading 骨架屏 · empty 空 · error 错误 · disconnected 未连接
 */
export type StatusKind = 'loading' | 'empty' | 'error' | 'disconnected'
