/**
 * 选人助手的「推荐」数据层：官方推荐出装（101 站）+ 推荐符文页 + 导入符文页。
 *
 * 从 `useChampSelect.ts` 抽出来（原来约 285 行）。这一块的特点是**只在选人阶段按需拉**：
 * 英雄变化时才请求，不跟着 1 秒会话轮询跑。
 */
import { computed, ref, type Ref } from 'vue'
import {
  getChampionStrategy,
  getCurrentSummonerMatches,
  getPerkInventory,
  getPerkPages,
  getRecommendedPerkPages,
  importRunePage,
  updateRunePage
} from '@renderer/api'
import { getItemIconUrl } from '@renderer/store'
import { useSummonerStore } from '@renderer/store/summoner'
import { groupNumber } from '@renderer/utils/format'
import type { LcuItem } from '@renderer/types/lcu'
import type { Game, Matches, Participant } from '@renderer/types/match'
import type { ChampionBuild } from '@renderer/api'
import type { RecommendedPerkPage } from '@renderer/types/lcu'
import {
  STYLE_COLOR,
  STYLE_ICON,
  STYLE_LABEL,
  errorMessage,
  num,
  str,
  type PerkEntry
} from './champSelectMeta'
import type { BuildView, ChampView, ImportState, RuneRowView } from './types'

export interface UseChampSelectRecommendOptions {
  /** 我的分路（LCU 的 assignedPosition，大写） */
  myPosition: Ref<string>
  /** 我当前选中/悬停的英雄 id（0 = 还没选） */
  myChampionId: Ref<number>
  /** itemId → 装备（名字 / 总价，来自 LCU items.json） */
  items: Ref<Record<number, LcuItem>>
  /** 英雄 id → 展示信息（导入符文页命名用） */
  champView: (id: number) => ChampView | undefined
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useChampSelectRecommend(options: UseChampSelectRecommendOptions) {
  const summoner = useSummonerStore()

  /* ------------------------------------------------------------------ 推荐出装（官方） */

  const build = ref<BuildView | null>(null)
  const importState = ref<ImportState>({ status: 'idle', message: '' })
  const recommended = ref<RecommendedPerkPage[]>([])
  const runeError = ref('')

  /**
   * 国服官方数据站（101.qq.com）的**推荐出装**。
   *
   * 与「我自己近 20 局的常用出装」是两回事：这个才是推荐，带选取率/胜率，
   * 来自站点按「英雄 + 分路 + 段位档（26 = 翡翠+）」统计的官方数据。
   * 拿不到时才退回本地聚合，所以两种来源不会互相覆盖（见 loadBuild 的守卫）。
   */
  const strategyBuild = ref<ChampionBuild | null>(null)

  /** 选人会话的分路 → 101 的分路大写值（101 里 UTILITY 叫 SUPPORT） */
  function strategyLane(): string {
    const position = options.myPosition.value
    if (!position) return 'MIDDLE'
    return position === 'UTILITY' ? 'SUPPORT' : position
  }

  /** 官方推荐 → 设计稿的 6 个格子：核心三件 + 第 4/5/6 件 */
  function buildViewFromStrategy(result: ChampionBuild): BuildView | null {
    const ids = [
      ...(result.core[0]?.ids ?? []),
      ...(result.fourth[0]?.ids.slice(0, 1) ?? []),
      ...(result.fifth[0]?.ids.slice(0, 1) ?? []),
      ...(result.sixth[0]?.ids.slice(0, 1) ?? [])
    ].slice(0, 6)
    if (!ids.length) return null
    return {
      // 名字/总价都来自 LCU 的 items.json（本地就有，不用再打接口）
      items: ids.map((id) => ({ id, name: str(options.items.value[id]?.name) || `装备 ${id}` })),
      price: ids.reduce((total, id) => total + num(options.items.value[id]?.priceTotal), 0),
      sample: 0
    }
  }

  async function loadStrategy(championId: number): Promise<void> {
    if (!championId) {
      strategyBuild.value = null
      return
    }
    try {
      const bundle = await getChampionStrategy({ championId, lane: strategyLane() })
      // 英雄可能在请求途中被换掉
      if (options.myChampionId.value !== championId) return
      strategyBuild.value = bundle.build
      const view = bundle.build.ok ? buildViewFromStrategy(bundle.build) : null
      if (view) build.value = view
    } catch {
      // 拿不到官方推荐 → 保留「我自己近 20 局的常用出装」
    }
  }

  /** 出装卡副标题：来源 + 版本/日期 + 核心选取率/胜率 + 初始装名字 */
  const buildNote = computed(() => {
    const result = strategyBuild.value
    if (!result?.ok) return ''
    const date = result.statDate
    const parts = [
      '国服官方推荐',
      `${result.version}${date.length === 8 ? ` · ${date.slice(4, 6)}-${date.slice(6, 8)}` : ''}`
    ]
    const core = result.core[0]
    if (core) parts.push(`核心选取 ${core.pickRate}% / 胜率 ${core.winRate}%`)
    const starting = result.starting?.ids ?? []
    if (starting.length) {
      parts.push(
        `初始 ${starting.map((id) => str(options.items.value[id]?.name) || id).join(' + ')}`
      )
    }
    return parts.join(' · ')
  })

  /* ------------------------------------------------------------------ 推荐符文 */

  function perkEntries(page: RecommendedPerkPage): PerkEntry[] {
    const raw = page.perks
    if (!Array.isArray(raw)) return []
    return raw
      .filter((perk): perk is PerkEntry => typeof perk === 'object' && perk !== null)
      .map((perk) => perk as PerkEntry)
  }

  /** 实测字段名是 secondaryPerkStyleId（types 里只声明了 subPerkStyleId，走索引签名取） */
  function secondaryStyleId(page: RecommendedPerkPage): number {
    return num(page.secondaryPerkStyleId)
  }

  function keystoneOf(page: RecommendedPerkPage, perks: PerkEntry[]): PerkEntry {
    const raw = page.keystone
    if (raw && typeof raw === 'object') return raw as PerkEntry
    return perks[0] ?? {}
  }

  const recommendedPage = computed<RecommendedPerkPage | undefined>(() => recommended.value[0])

  const runeRows = computed<RuneRowView[]>(() => {
    const page = recommendedPage.value
    if (!page) return []
    const primaryId = num(page.primaryPerkStyleId)
    const secondaryId = secondaryStyleId(page)
    const perks = perkEntries(page)
    const keystone = keystoneOf(page, perks)
    const rows: RuneRowView[] = [
      {
        tree: `主系 · ${STYLE_LABEL[primaryId] ?? '未知'}`,
        keystone: str(keystone.name) || '未知符文',
        icon: STYLE_ICON[primaryId] ?? 'sparkles',
        color: STYLE_COLOR[primaryId] ?? 'var(--blade-strong)'
      }
    ]
    if (secondaryId) {
      const secondaryRune = perks.find(
        (perk) => num(perk.styleId) === secondaryId && num(perk.id) !== num(keystone.id)
      )
      rows.push({
        tree: `副系 · ${STYLE_LABEL[secondaryId] ?? '未知'}`,
        keystone: str(secondaryRune?.name) || '未知符文',
        icon: STYLE_ICON[secondaryId] ?? 'sparkles',
        color: STYLE_COLOR[secondaryId] ?? 'var(--blade-strong)'
      })
    }
    return rows
  })

  async function loadRunes(championId: number): Promise<void> {
    // LCU 的 position 必须是 MIDDLE/TOP/JUNGLE/BOTTOM/UTILITY，传空会 400；
    // 没有分路（大乱斗/无位置队列）时按中路兜底，实测 112 中路能返回 3 套
    const position = options.myPosition.value || 'MIDDLE'
    try {
      const pages = await getRecommendedPerkPages(championId, position, 11)
      recommended.value = Array.isArray(pages) ? pages : []
      runeError.value = ''
    } catch (error) {
      recommended.value = []
      runeError.value = `推荐符文读取失败：${errorMessage(error)}`
    }
  }

  const canImport = computed(
    () =>
      Boolean(recommendedPage.value) &&
      options.myChampionId.value > 0 &&
      importState.value.status !== 'loading'
  )

  /**
   * 导入符文页。
   *
   * ⚠️ 坑：国服账号的**自定义符文页有上限**（实测这个号 `customPageCount=2`、`canAddCustomPage=false`），
   * 直接 POST 会返回 400 `Max pages reached`。所以顺序是：
   * 1. 先找我们自己以前建的页（名字以「卡特助手」开头）→ **PUT 覆盖更新**（不占新页，实测 201）；
   * 2. 没有我们的页、且还能新建 → POST 新建；
   * 3. 页数满了又没有可复用的页 → 明确说清「去客户端删一页」，而不是把 400 原样抛给用户。
   *
   * 为什么不直接删页腾位置：那会动用户自己手写的符文页，代价太大（他账号里就有一页是别处导入的）。
   */
  async function importRunes(): Promise<void> {
    const page = recommendedPage.value
    const champion = options.champView(options.myChampionId.value)
    const primaryStyleId = num(page?.primaryPerkStyleId)
    const subStyleId = page ? secondaryStyleId(page) : 0
    const selectedPerkIds = (page ? perkEntries(page) : [])
      .map((perk) => num(perk.id))
      .filter((id) => id > 0)

    if (!page || !primaryStyleId || !subStyleId || !selectedPerkIds.length) {
      importState.value = {
        status: 'error',
        message: runeError.value || '暂无可用推荐符文，无法导入'
      }
      return
    }

    const name = `卡特助手 · ${champion?.name ?? '英雄'}`
    const body = { name, primaryStyleId, subStyleId, selectedPerkIds }
    importState.value = { status: 'loading', message: '正在导入符文页…' }
    try {
      const pages = (await getPerkPages().catch(() => [])) as { id?: number; name?: string }[]
      const mine = (Array.isArray(pages) ? pages : []).find((item) =>
        str(item?.name).startsWith('卡特助手')
      )
      if (mine && num(mine.id) > 0) {
        await updateRunePage(num(mine.id), body)
        importState.value = { status: 'done', message: `已更新符文页「${name}」` }
        return
      }

      const inventory = await getPerkInventory().catch(() => null)
      if (inventory?.canAddCustomPage === false) {
        importState.value = {
          status: 'error',
          message: `自定义符文页已满（${num(inventory.customPageCount)}/${num(inventory.ownedPageCount)}）：请在客户端删掉一个符文页后重试`
        }
        return
      }

      await importRunePage(body)
      importState.value = { status: 'done', message: `已导入符文页「${name}」` }
    } catch (error) {
      importState.value = { status: 'error', message: `导入失败：${errorMessage(error)}` }
    }
  }

  /* ------------------------------------------------------------------ 推荐出装（本地聚合兜底） */

  function localParticipant(
    game: Game,
    puuid: string,
    summonerId: number
  ): Participant | undefined {
    const identity = (game.participantIdentities ?? []).find((entry) => {
      const player = entry?.player
      if (!player) return false
      if (puuid && player.puuid === puuid) return true
      return Boolean(summonerId) && player.summonerId === summonerId
    })
    if (!identity) return undefined
    return (game.participants ?? []).find(
      (participant) => participant.participantId === identity.participantId
    )
  }

  function itemIdOf(participant: Participant, index: number): number {
    const stats = participant.stats as unknown as Record<string, unknown> | undefined
    return num(stats?.[`item${index}`])
  }

  /**
   * 官方推荐装接口不存在（DDragon recommended 为空、LCU recommendedItemDefaults 也是空数组），
   * 这里用「我自己近 20 局里玩这个英雄的常用出装」聚合：统计 item0..item5 出现次数取前 6，
   * 金币用 getLcuItems() 的 priceTotal 求和。
   */
  async function loadBuild(championId: number): Promise<void> {
    if (!championId) {
      build.value = null
      return
    }
    try {
      const matches = await getCurrentSummonerMatches<Matches>({ begIndex: 0, endIndex: 19 })
      const games = matches?.games?.games ?? []
      const puuid = str(summoner.profile?.puuid)
      const summonerId = num(summoner.profile?.summonerId)
      const counts = new Map<number, number>()
      let sample = 0

      for (const game of games) {
        const participant = localParticipant(game, puuid, summonerId)
        if (!participant || num(participant.championId) !== championId) continue
        sample += 1
        for (let index = 0; index < 6; index += 1) {
          const itemId = itemIdOf(participant, index)
          if (itemId > 0) counts.set(itemId, (counts.get(itemId) ?? 0) + 1)
        }
      }

      // 次数相同时保持插入顺序（即对局里的出装顺序：item0 先出现），同次数不再按 id 排
      const ids = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([id]) => id)

      // 国服官方推荐已经到了就不要用「自己的历史」覆盖它
      if (!strategyBuild.value?.ok) {
        build.value = {
          items: ids.map((id) => ({ id, name: str(options.items.value[id]?.name) })),
          price: ids.reduce((total, id) => total + num(options.items.value[id]?.priceTotal), 0),
          sample
        }
      }
    } catch {
      // 拿不到对局历史：面板回落到设计稿的 6 个序号占位（不显示总价）
      build.value = null
    }
  }

  const buildPriceText = computed(() => {
    if (!build.value?.items.length || !build.value.price) return ''
    return `总价 ${groupNumber(build.value.price)}`
  })

  /** 出装图标走 DDragon（getItemIconUrl），拿不到就显示序号占位 */
  const buildIcons = computed<Record<number, string>>(() => {
    const map: Record<number, string> = {}
    for (const item of build.value?.items ?? []) {
      const url = getItemIconUrl(item.id)
      if (url) map[item.id] = url
    }
    return map
  })

  return {
    recommended,
    runeError,
    runeRows,
    canImport,
    importRunes,
    importState,
    build,
    buildNote,
    buildPriceText,
    buildIcons,
    strategyBuild,
    loadStrategy,
    loadRunes,
    loadBuild
  }
}
