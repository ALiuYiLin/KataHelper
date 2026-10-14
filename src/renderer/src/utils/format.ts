/** 数值/时间格式化，设计稿里用到的展示文案统一走这里 */

/** KDA 比值：0 死亡按完美处理 */
export function kdaRatio(kills = 0, deaths = 0, assists = 0): number {
  if (deaths === 0) return kills + assists
  return Math.round(((kills + assists) / deaths) * 100) / 100
}

export function kdaText(kills = 0, deaths = 0, assists = 0): string {
  return `${kills} / ${deaths} / ${assists}`
}

/** 秒 -> 32:15 */
export function formatDuration(seconds = 0): string {
  const total = Math.max(0, Math.floor(seconds))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** 分均补刀 */
export function perMinute(value = 0, seconds = 0): number {
  if (!seconds) return 0
  return Math.round((value / (seconds / 60)) * 10) / 10
}

/** 时间戳 -> 3 小时前 / 昨天 / 2 天前 */
export function timeAgo(timestamp?: number | string): string {
  if (!timestamp) return ''
  const ms = typeof timestamp === 'string' ? Date.parse(timestamp) : timestamp
  if (Number.isNaN(ms)) return ''
  const diff = Date.now() - ms
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return '刚刚'
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`
  if (diff < 2 * day) return '昨天'
  if (diff < 30 * day) return `${Math.floor(diff / day)} 天前`
  return `${Math.floor(diff / (30 * day))} 个月前`
}

/** 千分位 */
export function groupNumber(value = 0): string {
  return value.toLocaleString('en-US')
}

/** LCU timeline.lane + role -> 中文位置 */
export function laneName(lane?: string | null, role?: string | null): string {
  if (!lane) return ''
  const l = lane.toUpperCase()
  const r = (role ?? '').toUpperCase()
  if (l === 'TOP') return '上单'
  if (l === 'JUNGLE') return '打野'
  if (l === 'MIDDLE' || l === 'MID') return '中单'
  if (l === 'BOTTOM' || l === 'BOT') {
    // 实测 LCU 的 role 是 SUPPORT（不是 DUO_SUPPORT）
    return r === 'DUO_SUPPORT' || r === 'SUPPORT' ? '辅助' : '射手'
  }
  if (l === 'UTILITY') return '辅助'
  return ''
}
