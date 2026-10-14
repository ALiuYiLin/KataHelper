import { defineStore } from 'pinia'
import { getChatMe, getCurrentRankStats, getCurrentSummoner } from '@renderer/api'
import type { HighestRankedEntry, RankStats } from '@renderer/types/rank'
import type { SummonerProfile } from '@renderer/types/lcu'
import { rankLabel, winRate } from '@renderer/utils/rank'
import { useConfigStore } from './config'

const configStore = useConfigStore()

// 类型定义已挪到 @renderer/types/lcu，这里继续 re-export 方便旧引用
export type { SummonerProfile }

export const useSummonerStore = defineStore('summoner', {
  state: () => ({
    profile: null as SummonerProfile | null,
    rank: null as RankStats | null,
    loading: false,
    error: '' as string
  }),

  getters: {
    gameName: (state): string => state.profile?.gameName ?? state.profile?.displayName ?? '',
    tagLine: (state): string => state.profile?.tagLine ?? '',
    nameWithTag: (state): string => {
      const name = state.profile?.gameName ?? state.profile?.displayName ?? ''
      const tag = state.profile?.tagLine
      return tag ? `${name}#${tag}` : name
    },
    level: (state): number => state.profile?.summonerLevel ?? 0,
    profileIconId: (state): number => state.profile?.profileIconId ?? 29,
    initial: (state): string =>
      (state.profile?.gameName ?? state.profile?.displayName ?? '').slice(0, 1),

    solo: (state): HighestRankedEntry | null => state.rank?.queueMap?.RANKED_SOLO_5x5 ?? null,
    flex: (state): HighestRankedEntry | null => state.rank?.queueMap?.RANKED_FLEX_SR ?? null,

    soloLabel(): string {
      const solo = this.solo
      if (!solo || solo.isProvisional || !solo.tier) return '未定级'
      return rankLabel(solo.tier, solo.division)
    },
    soloWinRate(): number {
      const solo = this.solo
      return solo ? winRate(solo.wins, solo.losses) : 0
    },
    soloRecord(): string {
      const solo = this.solo
      if (!solo) return ''
      const total = solo.wins + solo.losses
      return `${total} 场 · ${winRate(solo.wins, solo.losses)}%`
    }
  },

  actions: {
    /** 拉取召唤师资料 + 排位数据；LCU 不可用时静默失败 */
    async load(force = false): Promise<void> {
      if (this.loading) return
      if (this.profile && !force) return
      this.loading = true
      this.error = ''
      const [profile, rank] = await Promise.allSettled([
        getCurrentSummoner<SummonerProfile>(),
        getCurrentRankStats()
      ])
      if (profile.status === 'fulfilled') {
        this.profile = profile.value
      } else {
        this.error = String(profile.reason)
      }
      if (rank.status === 'fulfilled') {
        this.rank = rank.value
      }
      /*
       * 大区：/lol-summoner/v1/current-summoner 不带 platformId，而 /lol-chat/v1/me 带
       * （实测国服返回 "HN1"）。在这里统一解析，顶栏和各页就都能显示真实大区，
       * 不用依赖「先进战绩页」这种隐式前提。
       */
      if (!configStore.platformId.value) {
        try {
          const me = await getChatMe()
          if (me?.platformId) configStore.platformId.value = me.platformId
        } catch {
          // 拿不到大区不影响其它数据
        }
      }
      this.loading = false
    }
  }
})
