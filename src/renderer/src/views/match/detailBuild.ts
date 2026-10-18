/**
 * 对局详情的「构建」数据：出装顺序（6 件 + 饰品）与符文配置（10 人）。
 *
 * 从 `useMatchDetail.ts` 抽出来的第五层（原来约 100 行）。两者都是**纯映射**：
 * 参与者 + 装备表 + SGP 购买时间 → 设计稿要的行结构。
 */
import { getItemIconUrl } from '@renderer/store'
import { formatDuration, groupNumber } from '@renderer/utils/format'
import type { LcuItem } from '@renderer/types/lcu'
import type { Participant, Player } from '@renderer/types/match'
import type { BuildRow, RuneRow, RuneVisual } from './types'

export interface BuildRowsInput {
  me: Participant | undefined
  itemById: Map<number, LcuItem>
  /** `${participantId}:${itemId}` → 购买时间（毫秒）；来自 SGP 的 ITEM_PURCHASED */
  purchaseTimes: Map<string, number>
}

export function buildBuildRows(input: BuildRowsInput): BuildRow[] {
  const participant = input.me
  const stats = participant?.stats
  if (!stats || !participant) return []
  const slots = [stats.item0, stats.item1, stats.item2, stats.item3, stats.item4, stats.item5]
  const rows: BuildRow[] = []
  slots.forEach((id, index) => {
    if (!id) return
    const item = input.itemById.get(id)
    // 购买时间来自 SGP 的 ITEM_PURCHASED（LCU 时间轴里没有）；还没拉到就显示 —
    const at = input.purchaseTimes.get(`${participant.participantId}:${id}`)
    rows.push({
      key: `${id}-${index}`,
      time: at ? formatDuration(at / 1000) : '—',
      icon: getItemIconUrl(id),
      // 装备名/金币是真的（LCU items.json）；拿不到就退回 id
      name: item?.name ?? `装备 #${id}`,
      gold: item?.priceTotal ?? 0,
      isTrinket: false
    })
  })
  if (stats.item6) {
    const trinket = input.itemById.get(stats.item6)
    const at = input.purchaseTimes.get(`${participant.participantId}:${stats.item6}`)
    rows.push({
      key: `${stats.item6}-trinket`,
      time: at ? formatDuration(at / 1000) : '—',
      icon: getItemIconUrl(stats.item6),
      name: trinket?.name ?? `装备 #${stats.item6}`,
      gold: trinket?.priceTotal ?? 0,
      isTrinket: true
    })
  }
  return rows
}

/** 设计稿的「总价」是 6 件装备之和（不含饰品） */
export function buildTotalText(rows: BuildRow[]): string {
  const total = rows.filter((row) => !row.isTrinket).reduce((sum, row) => sum + row.gold, 0)
  return groupNumber(total)
}

export interface RuneRowsInput {
  participants: Participant[]
  identityOf: (participantId: number) => Player | undefined
  championOf: (championId?: number) => { icon: string; initial: string } | null | undefined
  isMe: (participant: Participant) => boolean
  runeVisual: (perkId?: number) => RuneVisual | null
  runeNames: (stats?: Participant['stats']) => string
}

export function buildRuneRows(input: RuneRowsInput): RuneRow[] {
  return input.participants.map((participant) => {
    const identity = input.identityOf(participant.participantId)
    const champion = input.championOf(participant.championId)
    const stats = participant.stats
    return {
      participantId: participant.participantId,
      isMe: input.isMe(participant),
      name: identity?.gameName || identity?.summonerName || '未知玩家',
      championIcon: champion?.icon ?? '',
      initial: champion?.initial ?? '?',
      primary: input.runeVisual(stats?.perkPrimaryStyle),
      keystone: input.runeVisual(stats?.perk0),
      sub: input.runeVisual(stats?.perkSubStyle),
      detail: input.runeNames(stats)
    }
  })
}
