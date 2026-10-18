/**
 * 英雄技能图标（Q/W/E/R）。
 *
 * 来源见 [docs/image-resources.md](../../../docs/image-resources.md) §4.5：
 * `champion/{别名}.json` → `spells[0..3].image.full` → `cdn/{version}/img/spell/{fileName}`。
 *
 * 文件名**不能靠别名拼**（173 个英雄里只有 111 个能拼对），所以必须查详情 JSON；
 * 每个 10~30 KB，这里按别名做进程内缓存（和 useMatchDetail 的 itemCache 一个模式）。
 */
import { getChampionDetail } from '@renderer/api/ddragon'
import { useGameStore } from '@renderer/store/game'

type AbilityKey = 'Q' | 'W' | 'E' | 'R'

const SLOT_INDEX: Record<AbilityKey, number> = { Q: 0, W: 1, E: 2, R: 3 }

interface ChampionDetailPayload {
  data?: Record<string, { spells?: { image?: { full?: string } }[] }>
}

/** alias → 四个技能的文件名 */
const spellFiles = new Map<string, Partial<Record<AbilityKey, string>>>()
/** 已经发过请求的别名（失败也记，避免每次重试打接口） */
const requested = new Set<string>()

/**
 * 预取某个英雄的技能图标文件名。
 * 拿不到（无版本号 / 接口失败 / 该英雄没有 spells）时静默降级，调用方退回键位字母。
 */
export async function primeAbilityIcons(alias: string): Promise<void> {
  if (!alias || requested.has(alias)) return
  requested.add(alias)
  try {
    const payload = await getChampionDetail<ChampionDetailPayload>(alias)
    const entry = payload?.data?.[alias]
    const spells = entry?.spells ?? []
    const files: Partial<Record<AbilityKey, string>> = {}
    for (const key of Object.keys(SLOT_INDEX) as AbilityKey[]) {
      const full = spells[SLOT_INDEX[key]]?.image?.full
      if (full) files[key] = full
    }
    spellFiles.set(alias, files)
  } catch {
    // 拉不到就保持空表
    spellFiles.set(alias, {})
  }
}

/** 该别名是否已经问过接口（用于 UI 决定要不要等一拍） */
export function abilityIconsReady(alias: string): boolean {
  return requested.has(alias)
}

/** 取某个技能的图标 URL；还没预取/没有数据时返回空串 */
export function getAbilityIconUrl(alias: string, key: AbilityKey): string {
  const gameStore = useGameStore()
  const version = gameStore.version
  if (!version || !alias) return ''
  const file = spellFiles.get(alias)?.[key]
  return file ? `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${file}` : ''
}
