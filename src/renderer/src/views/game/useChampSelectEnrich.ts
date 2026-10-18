/**
 * 选人助手的「名字 / 段位 / 近期战绩」补齐。
 *
 * 从 `useChampSelect.ts` 抽出来（原来约 92 行）。
 *
 * - 名字：`getSummonersByPuuids`（批量，POST 裸 JSON 数组）
 * - 段位：`getBulkTiers(ids, ['RANKED_SOLO_5x5', 'RANKED_FLEX_SR'])` → 单双排 + 灵活组排两套文案
 * - 近期战绩：每人一次 `sgpGetMatchHistorySummary`（20 局），拉过的 puuid 不重复拉
 *
 * 名单没变就不重复请求 —— 1 秒轮询里只有第一次会真的发批量请求。
 */
import { type Ref } from 'vue'
import { getBulkTiers, getSummonersByPuuids, sgpGetMatchHistorySummary } from '@renderer/api'
import type {
  BulkTier,
  ChampSelectPlayer,
  ChampSelectSession,
  SummonerProfile
} from '@renderer/types/lcu'
import type { SgpGameSummary } from '@renderer/types/sgp'
import { rankLabel } from '@renderer/utils/rank'
import { sgpGamesToLcu } from '@renderer/utils/sgp-game'
import { summarizePlayer, type PlayerSummary } from './playerSummary'
import { ROMAN, num, str } from './champSelectMeta'

export interface UseChampSelectEnrichOptions {
  /** puuid → 召唤师资料（名字 / 头像 / summonerId） */
  profiles: Ref<Record<string, SummonerProfile>>
  /** summonerId → 单双排段位文案 */
  tierText: Ref<Record<number, string>>
  /** summonerId → 单双排大段位（预测用） */
  tierKeys: Ref<Record<number, string>>
  /** summonerId → 灵活组排段位文案 */
  flexText: Ref<Record<number, string>>
  /** puuid → 近 20 局汇总 */
  summaries: Ref<Record<string, PlayerSummary>>
  /** 会话里的 10 个人（我方 + 对方） */
  playersOf: (current: ChampSelectSession) => ChampSelectPlayer[]
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useChampSelectEnrich(options: UseChampSelectEnrichOptions) {
  /** 拉过 SGP 的 puuid（1 秒轮询不会重复打） */
  const summaryRequested = new Set<string>()

  async function loadNames(current: ChampSelectSession): Promise<void> {
    const puuids = Array.from(
      new Set(
        options
          .playersOf(current)
          .map((player) => str(player.puuid))
          .filter((puuid) => puuid.length > 0)
      )
    )
    if (!puuids.length) return
    const list = await getSummonersByPuuids(puuids)
    if (!Array.isArray(list)) return
    const next: Record<string, SummonerProfile> = { ...options.profiles.value }
    for (const profile of list) {
      if (profile?.puuid) next[profile.puuid] = profile
    }
    options.profiles.value = next
  }

  async function loadTiers(current: ChampSelectSession): Promise<void> {
    const ids = new Set<number>()
    for (const player of options.playersOf(current)) {
      const fromSession = num(player.summonerId)
      if (fromSession > 0) ids.add(fromSession)
      const puuid = str(player.puuid)
      const fromProfile = puuid ? num(options.profiles.value[puuid]?.summonerId) : 0
      if (fromProfile > 0) ids.add(fromProfile)
    }
    if (!ids.size) return
    const list: BulkTier[] = await getBulkTiers([...ids], ['RANKED_SOLO_5x5', 'RANKED_FLEX_SR'])
    if (!Array.isArray(list)) return
    const next: Record<number, string> = {}
    const keys: Record<number, string> = {}
    const flex: Record<number, string> = {}
    for (const entry of list) {
      const tiers = entry?.achievedTiers ?? []
      const solo = tiers.find((tier) => tier.queueType === 'RANKED_SOLO_5x5' && tier.tier)
      const flexTier = tiers.find((tier) => tier.queueType === 'RANKED_FLEX_SR' && tier.tier)
      next[entry.summonerId] = solo
        ? rankLabel(solo.tier, ROMAN[num(solo.division)] ?? String(solo.division))
        : '未定级'
      keys[entry.summonerId] = solo ? str(solo.tier) : ''
      flex[entry.summonerId] = flexTier
        ? rankLabel(flexTier.tier, ROMAN[num(flexTier.division)] ?? String(flexTier.division))
        : '未定级'
    }
    options.tierText.value = next
    options.tierKeys.value = keys
    options.flexText.value = flex
  }

  /**
   * 拉每个人的近期 20 局（SGP SUMMARY），算成玩家卡要的胜率 / KDA / Akari / 英雄池 / 近 5 局。
   * 10 个人各一次请求；拉过的 puuid 不再重复（1 秒轮询不会打爆 SGP）。
   */
  async function loadSummaries(current: ChampSelectSession): Promise<void> {
    for (const player of options.playersOf(current)) {
      const puuid = str(player.puuid)
      if (!puuid || summaryRequested.has(puuid)) continue
      summaryRequested.add(puuid)
      const result = await sgpGetMatchHistorySummary<{ games?: unknown[] }>(puuid, {
        startIndex: 0,
        count: 20
      })
      if (result.status !== 200 || !Array.isArray(result.data?.games)) {
        summaryRequested.delete(puuid)
        continue
      }
      const games = sgpGamesToLcu(result.data.games as SgpGameSummary[])
      options.summaries.value = {
        ...options.summaries.value,
        [puuid]: summarizePlayer(games, puuid)
      }
    }
  }

  /** 名单没变就不重复请求（1s 轮询里只有第一次会真的发批量名字/段位） */
  let enrichmentKey = ''
  async function ensureEnrichment(current: ChampSelectSession): Promise<void> {
    const key = options
      .playersOf(current)
      .map((player) => `${num(player.cellId)}:${str(player.puuid)}:${num(player.summonerId)}`)
      .join('|')
    if (key === enrichmentKey) return
    enrichmentKey = key
    try {
      await loadNames(current)
      await loadTiers(current)
      // 近期战绩比较慢（每人一次 SGP），放在最后且失败不影响名字/段位
      void loadSummaries(current)
    } catch {
      // 名字/段位拿不到就显示「未知玩家」「未定级」；放开标记，下一轮 1s 轮询会重试
      enrichmentKey = ''
    }
  }

  return { loadNames, loadTiers, loadSummaries, ensureEnrichment }
}
