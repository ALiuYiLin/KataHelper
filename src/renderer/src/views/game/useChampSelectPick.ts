/**
 * 选人助手的「我的选择」面板数据：我的英雄 / 分路 / 熟练度 / 召唤师技能。
 *
 * 从 `useChampSelect.ts` 抽出来（原来约 76 行）。
 *
 * 我的英雄判定顺序（保持不变）：已锁定 → 本轮 hover 的 pick 动作 → 预选意图。
 */
import { computed, type ComputedRef, type Ref } from 'vue'
import { getSpellIconUrl } from '@renderer/store'
import type {
  ChampSelectPlayer,
  ChampSelectSession,
  LcuChampionSummary,
  LolChampionMastery
} from '@renderer/types/lcu'
import { useGameStore } from '@renderer/store/game'
import { groupNumber } from '@renderer/utils/format'
import type { Spell } from '@renderer/types'
import { POSITION_LABEL, num, str } from './champSelectMeta'
import type { ChampView, MyPickView, SpellView } from './types'

export interface UseChampSelectPickOptions {
  session: Ref<ChampSelectSession | null>
  localPlayer: ComputedRef<ChampSelectPlayer | undefined>
  myCellId: ComputedRef<number>
  /** 选人网格（带 masteryLevel / masteryPoints，只在选人期间可用） */
  grid: Ref<Record<number, LcuChampionSummary>>
  /** LCU 的本地熟练度（任何时候都能用） */
  masteries: Ref<Record<number, LolChampionMastery>>
  champView: (id: number) => ChampView | undefined
  ddragonEntry: (id: number) => { name?: string; title?: string; key?: string } | undefined
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useChampSelectPick(options: UseChampSelectPickOptions) {
  const gameStore = useGameStore()

  /** 我的英雄：已锁定 > 本轮 hover 的动作 > 预选 */
  const myChampionId = computed(() => {
    const player = options.localPlayer.value
    const locked = num(player?.championId)
    if (locked > 0) return locked
    const hovered = (options.session.value?.actions ?? [])
      .flat()
      .find(
        (action) =>
          str(action?.type) === 'pick' &&
          num(action?.actorCellId) === options.myCellId.value &&
          num(action?.championId) > 0
      )
    if (hovered) return num(hovered.championId)
    return num(player?.championPickIntent)
  })

  const myPosition = computed(() => str(options.localPlayer.value?.assignedPosition).toUpperCase())

  const positionLabel = computed(() => POSITION_LABEL[myPosition.value] || '待分配')

  const masteryText = computed(() => {
    const entry = options.grid.value[myChampionId.value]
    const local = options.masteries.value[myChampionId.value]
    /*
     * 熟练度优先用选人网格（它带 masteryLevel/masteryPoints），但**网格接口只在选人期间可用** ——
     * 页面在进选人之前挂载时它是空的，所以回落到 `/lol-champion-mastery/v1/local-player/champion-mastery`
     * （这个接口任何时候都能用，实测 Syndra 5 级 / 26147 点）。
     */
    const level = num(entry?.masteryLevel) || num(local?.championLevel)
    const points = num(entry?.masteryPoints) || num(local?.championPoints)
    if (!level && !points) return '暂无该英雄熟练度'
    const parts = [`熟练度 ${level} 级`, `${groupNumber(points)} 点`]
    const grade = str(local?.highestGrade)
    if (grade) parts.push(`最高评分 ${grade}`)
    return parts.join(' · ')
  })

  /** DDragon 的召唤师技能数据（gameStore.summoner）取名字/图标，拿不到就留给设计稿占位图标 */
  function spellEntry(id: number): Spell | undefined {
    const data = gameStore.summoner?.data
    if (!id || !data) return undefined
    return Object.values(data).find((spell) => spell.key === String(id))
  }

  const mySpells = computed<SpellView[]>(() =>
    [num(options.localPlayer.value?.spell1Id), num(options.localPlayer.value?.spell2Id)].map(
      (id, index) => {
        const spell = spellEntry(id)
        return {
          id,
          name: spell?.name ?? '',
          icon: spell ? getSpellIconUrl(id) || undefined : undefined,
          fallback: index === 0 ? 'zap' : 'flame'
        }
      }
    )
  )

  /**
   * 会话里还有 myTeam[].selectedSkinId / wardSkinId，但设计稿的 Showcase 只有一张英雄方图：
   * 皮肤原画在 LCU 端口上（index.html 的 CSP 只放行 DDragon），要按皮肤展示得再拉
   * `/cdn/{version}/data/zh_CN/champion/{alias}.json` 做 skinId → 原画映射，这一版先不用。
   */
  const myPick = computed<MyPickView>(() => {
    const champion = options.champView(myChampionId.value)
    const title = str(options.ddragonEntry(myChampionId.value)?.title)
    return {
      role: positionLabel.value,
      champion,
      subtitle: [title, positionLabel.value].filter(Boolean).join(' · '),
      mastery: masteryText.value,
      spells: mySpells.value
    }
  })

  return { myChampionId, myPosition, positionLabel, masteryText, mySpells, myPick }
}
