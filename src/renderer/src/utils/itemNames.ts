import { lcu } from '@10coding/kata-lcu/renderer'
/**
 * 装备 id → 中文名 / 图标（用于「伤害明细」里装备来源的显示）。
 *
 * 为什么自带版本号：`getItemIconUrl()` 依赖 `gameStore.version`，在事件流这条
 * 渲染路径里可能还没赋值，结果名字出来了、图标是空的。这里自己拉一次
 * `api/versions.json` 并缓存，彻底摆脱这个耦合。
 *
 * 名字来源：LCU 的 `lol-game-data/assets/v1/items.json`（zh_CN，与客户端一致）。
 */
import { ref } from 'vue'
import { useGameStore } from '@renderer/store/game'

const names = ref<Record<number, string>>({})
const iconBase = ref('')
let pending: Promise<void> | null = null

export function primeItemNames(): Promise<void> {
  if (pending) return pending
  pending = (async () => {
    try {
      // 版本号：DDragon 的 versions.json（不带版本号拿不到 img/item）
      if (!iconBase.value) {
        // 1) 应用里已经有 DDragon 版本号就直接用（最省事）
        const known = useGameStore().version
        let version = known
        // 2) 没有就走主进程请求（渲染层的 fetch 会被 CSP 拦掉）
        if (!version) {
          const res = await window.api.request({
            baseURL: 'https://ddragon.leagueoflegends.com',
            url: '/api/versions.json',
            method: 'get'
          })
          version = Array.isArray(res) ? String(res[0] ?? '') : ''
        }
        if (version) iconBase.value = `https://ddragon.leagueoflegends.com/cdn/${version}/img/item/`
      }
    } catch {
      // 版本拿不到：图标留空，名字照常
    }
    try {
      const result = await lcu.get('/lol-game-data/assets/v1/items.json')
      const list = (result.data ?? []) as { id?: number; name?: string }[]
      const next: Record<number, string> = {}
      for (const item of Array.isArray(list) ? list : []) {
        if (item?.id && item.name) next[Number(item.id)] = String(item.name)
      }
      names.value = next
    } catch {
      // 拿不到名字：显示「装备」即可
    }
  })()
  return pending
}

export function getItemName(itemId?: number): string {
  if (!itemId) return ''
  return names.value[itemId] ?? ''
}

/** 装备图标 URL；未加载完返回空串（调用方按「没有图标」处理） */
export function getItemIcon(itemId?: number): string {
  if (!itemId || !iconBase.value) return ''
  return `${iconBase.value}${itemId}.png`
}
