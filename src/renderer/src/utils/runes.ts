import { computed } from 'vue'
import { getPRuneIconUrl, useGameStore } from '@renderer/store'
import type { PRune, Rune } from '@renderer/types/runes'

/**
 * 符文的「id → 图标/名字/所属系」索引。
 *
 * 为什么需要它：DDragon 的 `runesReforged.json` 是**按系（style）分组**的
 * （`pRunes` 里每项是一个系，`slots[].runes[]` 才是符文），而 store 里的
 * `getPRuneIconUrl(perkId)` 只按**系 id** 查，传单个符文的 id 查不到。
 * 所以这里把系里的符文摊平，做成 `符文 id → 视觉信息`。
 *
 * ⚠️ 已知问题：`getPRuneIconUrl` 现在只能拿到「系」的图标（见
 * [`docs/image-resources.md`](../../../docs/image-resources.md) 的已知问题清单），
 * 符文本身的图标要走这里。
 */

export interface RuneInfo {
  id: number
  name: string
  /** DDragon 的相对路径，如 `perk-images/Styles/Sorcery/SummonAery/SummonAery.png` */
  icon: string
  /** 属于哪个系 */
  styleId: number
  styleName: string
}

/** 符文图标 URL（DDragon 的 `cdn/img/{icon}` 不带版本号） */
export function runeIconUrl(iconPath: string): string {
  if (!iconPath) return ''
  return `https://ddragon.leagueoflegends.com/cdn/img/${iconPath}`
}

/** 摊平 `pRunes`：符文 id → 信息 */
export function buildRuneIndex(styles: PRune[]): Map<number, RuneInfo> {
  const index = new Map<number, RuneInfo>()
  for (const style of styles ?? []) {
    for (const slot of style.slots ?? []) {
      for (const rune of slot.runes ?? []) {
        index.set(rune.id, {
          id: rune.id,
          name: rune.name,
          icon: rune.icon,
          styleId: style.id,
          styleName: style.name
        })
      }
    }
  }
  return index
}

/**
 * 组件里直接用这个（内部读 store）。
 *
 * 注意**必须每次现查**：`pRunes` 是 DDragon 异步加载进来的，如果在这里做成快照，
 * 首帧就拿到空数组，之后符文名/图标会一直是空的（小窗就踩过这个坑）。
 * 重建一次约 60 条，可忽略。
 */
export function useRuneIndex(): {
  index: Map<number, RuneInfo>
  styles: PRune[]
  styleById: (id: number) => PRune | undefined
  runeById: (id: number) => RuneInfo | undefined
  iconOf: (perkId: number) => string
  styleIconUrl: (styleId: number) => string
} {
  const gameStore = useGameStore()
  const styles = computed<PRune[]>(() => (gameStore.pRunes ?? []) as PRune[])
  const index = computed(() => buildRuneIndex(styles.value))
  const iconIndex = computed(() => {
    const map = new Map<number, string>()
    for (const [id, info] of index.value) map.set(id, runeIconUrl(info.icon))
    return map
  })

  return {
    get index() {
      return index.value
    },
    get styles() {
      return styles.value
    },
    styleById: (id) => styles.value.find((style) => style.id === id),
    runeById: (id) => index.value.get(id),
    iconOf: (perkId) => iconIndex.value.get(perkId) ?? '',
    /** 系图标：store 里那套是按系 id 查的，能用 */
    styleIconUrl: (styleId) => getPRuneIconUrl(styleId)
  }
}

/**
 * 从 101 的 `perkIds`（4 主系 + 2 副系 + 3 属性碎片）里反推主/副系 id。
 * 主系 = 基石符文所在的系；副系 = 第 5 个符文（perkIds[4]）所在的系。
 */
export function resolveStyles(
  perkIds: number[],
  index: Map<number, RuneInfo>
): { primaryStyleId: number; subStyleId: number } {
  const primary = index.get(perkIds[0])?.styleId ?? 0
  const secondary = index.get(perkIds[4])?.styleId ?? index.get(perkIds[5])?.styleId ?? 0
  return { primaryStyleId: primary, subStyleId: secondary }
}

/** 属性碎片（第 7~9 个）没有图标，用文字描述 */
export function shardLabel(runeId: number): string {
  const SHARDS: Record<number, string> = {
    5001: '生命值成长',
    5002: '护甲',
    5003: '魔抗',
    5005: '攻速',
    5007: '技能急速',
    5008: '适应之力',
    5010: '移速',
    5011: '生命值',
    5013: '韧性与减速抵抗'
  }
  return SHARDS[runeId] ?? `碎片 ${runeId}`
}

/** 只保留真符文（去掉 5001 这类属性碎片） */
export function isShard(runeId: number): boolean {
  return runeId >= 5000 && runeId < 5100
}

export type { Rune }
