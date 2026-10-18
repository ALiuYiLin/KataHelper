/**
 * 装备 id → 中文名（用于「伤害明细」里装备来源的显示）。
 *
 * 为什么不复用 `getLcuItems()`：那是给对局助手页用的完整物品表（含属性/价格），
 * 这里只要 id → name，一次请求就够，而且要用响应式缓存让弹层能自动更新。
 *
 * 数据源：LCU 的 `lol-game-data/assets/v1/items.json`（zh_CN，与客户端一致）。
 */
import { ref } from 'vue'

const names = ref<Record<number, string>>({})
let requested = false
const pending: Promise<void>[] = []

/** 触发一次加载；已经加载过就立即返回 */
export function primeItemNames(): Promise<void> {
  if (requested) return pending[0] ?? Promise.resolve()
  requested = true
  const task = (async () => {
    try {
      const result = await window.api.lcuGet('/lol-game-data/assets/v1/items.json')
      const list = (result.data ?? []) as { id?: number; name?: string }[]
      const next: Record<number, string> = {}
      for (const item of Array.isArray(list) ? list : []) {
        if (item?.id && item.name) next[Number(item.id)] = String(item.name)
      }
      names.value = next
    } catch {
      // 拿不到就退回显示「装备」，不影响伤害数字
      requested = false
    }
  })()
  pending.push(task)
  return task
}

/** 同步取名字；未加载时返回空串 */
export function getItemName(itemId?: number): string {
  if (!itemId) return ''
  return names.value[itemId] ?? ''
}
