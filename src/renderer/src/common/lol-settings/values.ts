/**
 * 设置值的本地化：开关 / 画质档位 / 百分比 / 小数。
 *
 * 抽出来是因为标签表（`labels.ts`）只需要引用 `value` 函数，不需要知道实现。
 */

export interface SettingMeta {
  label: string
  /** 值的翻译（不返回就用原值） */
  value?: (raw: string) => string
}

export const onOff = (raw: string): string => (raw === '1' || raw === 'true' ? '开' : '关')

export const QUALITY: Record<string, string> = {
  '1': '很低',
  '2': '低',
  '3': '中',
  '4': '高',
  '5': '极高'
}

export const quality = (raw: string): string => QUALITY[raw] ?? raw

export const percent = (raw: string): string => {
  const value = Number(raw)
  return Number.isFinite(value) ? `${Math.round(value * 100)}%` : raw
}

/** 小数：`0.7200000286102295` → `0.72`（LCU 回读的是 float32，直接显示会拖一串 0） */
export const decimal = (raw: string): string => {
  const value = Number(raw)
  if (!Number.isFinite(value)) return raw
  const rounded = Math.round(value * 1000) / 1000
  return String(rounded)
}
