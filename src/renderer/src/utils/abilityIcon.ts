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
  data?: Record<
    string,
    {
      spells?: { id?: string; name?: string; image?: { full?: string } }[]
      passive?: { name?: string; image?: { full?: string } }
    }
  >
}

/** alias → 四个技能的文件名 */
const spellFiles = new Map<string, Partial<Record<AbilityKey, string>>>()
/** alias → 完整 spell 列表（id + 文件名），供「按技能名查图标」用（伤害明细） */
const spellList = new Map<string, { id: string; file: string; name: string }[]>()
/** alias → 被动（文件名在 img/passive/ 下，不是 img/spell/） */
const passiveMap = new Map<string, { file: string; name: string }>()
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
    // 拉空了（英雄详情缺 spells / 接口 404）就允许下次重试，
    // 否则这个英雄会被永久标记为「已问过」，之后再也拿不到技能图标与中文名
    if (!files.Q && !files.W && !files.E && !files.R) requested.delete(alias)
    spellFiles.set(alias, files)
    // 被动：`passive.image.full` 在 img/passive/ 目录（塞进 img/spell/ 会 403，见脚本注释）
    const passive = payload?.data?.[alias]?.passive
    if (passive?.image?.full) {
      passiveMap.set(alias, { file: String(passive.image.full), name: String(passive.name ?? '') })
    }
    spellList.set(
      alias,
      spells
        .map((spell) => ({
          id: String((spell as { id?: string }).id ?? ''),
          file: String(spell?.image?.full ?? ''),
          name: String((spell as { name?: string }).name ?? '')
        }))
        .filter((spell) => spell.id && spell.file)
    )
  } catch {
    // 拉不到就保持空表
    spellFiles.set(alias, {})
  }
}

/** 该别名是否已经问过接口（用于 UI 决定要不要等一拍） */
export function abilityIconsReady(alias: string): boolean {
  return requested.has(alias)
}

/**
 * 按 **技能内部名** 取图标（伤害明细用）。
 *
 * SGP 的 `spellName` 是小写内部名（`kaisaq`、`xerathbasicattack`），
 * DDragon 的 `spells[].id` 是 `KaisaQ` / `XerathArcanopulseChargeUp` —— 大小写不一致，
 * 所以这里做**大小写无关**匹配。
 * 普攻（`*basicattack`）在 DDragon 里没有对应 spell，返回空串由 UI 降级。
 */
export function getSpellIconByName(alias: string, spellName: string): string {
  const gameStore = useGameStore()
  const version = gameStore.version
  if (!version || !alias || !spellName) return ''
  const list = spellList.get(alias) ?? []
  const target = spellName.toLowerCase()
  const hit = list.find((spell) => spell.id.toLowerCase() === target)
  return hit ? `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${hit.file}` : ''
}

/**
 * 按技能名取「图标 URL + 中文名」（伤害明细用）。
 * SGP 的 spellName 是小写内部名，DDragon 的 spells[].id 是 `KaisaQ` 这种，所以大小写无关匹配。
 * 普攻（`*basicattack`）在 DDragon 没有对应 spell，返回空。
 */
/**
 * 按技能槽位取图标（0..3 = Q/W/E/R）。
 *
 * 用途：SGP 有些技能名与 DDragon 的 `spells[].id` 对不上（例如泽拉斯的
 * `xerathrmissilewrapper`），但槽位是可靠的，DDragon 的 `spells` 数组就是 Q/W/E/R 顺序，
 * 所以可以用槽位兜底出图标和中文名。
 */
export function getSpellMetaBySlot(alias: string, slot: number): { icon: string; name: string } {
  const gameStore = useGameStore()
  const version = gameStore.version
  const list = spellList.get(alias) ?? []
  const hit = list[slot]
  if (!version || !hit) return { icon: '', name: '' }
  return {
    icon: `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${hit.file}`,
    name: hit.name || ''
  }
}

export function getSpellMetaByName(
  alias: string,
  spellName: string
): { icon: string; name: string } {
  const gameStore = useGameStore()
  const version = gameStore.version
  if (!version || !alias || !spellName) return { icon: '', name: '' }
  const target = spellName.toLowerCase()
  // 被动：SGP 里是 `kaisapassive` 这种，DDragon 在 passive.image.full / img/passive/
  if (target.endsWith('passive')) {
    const passive = passiveMap.get(alias)
    if (passive) {
      return {
        icon: `https://ddragon.leagueoflegends.com/cdn/${version}/img/passive/${passive.file}`,
        name: passive.name || '被动'
      }
    }
  }
  const hit = (spellList.get(alias) ?? []).find((spell) => spell.id.toLowerCase() === target)
  if (!hit) return { icon: '', name: '' }
  return {
    icon: `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${hit.file}`,
    name: hit.name
  }
}

/** 取某个技能的图标 URL；还没预取/没有数据时返回空串 */
export function getAbilityIconUrl(alias: string, key: AbilityKey): string {
  const gameStore = useGameStore()
  const version = gameStore.version
  if (!version || !alias) return ''
  const file = spellFiles.get(alias)?.[key]
  return file ? `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${file}` : ''
}
