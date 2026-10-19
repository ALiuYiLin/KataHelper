import { getCurrentSummonerMatches, getCurrentSummoner } from '@renderer/api'
import { fetchRecordPage } from '@renderer/business/record/recordSource'
import { Matches } from '@renderer/types'
import type { SummonerProfile } from '@renderer/types/lcu'
import { defineStore } from 'pinia'

export const useRecordStore = defineStore('record', {
  state() {
    return {
      recentMatches: {} as Matches,
      page: 1,
      pageRange: 20
    }
  },
  actions: {
    async updateRecentMatches() {
      const begIndex = (this.page - 1) * this.pageRange
      const endIndex = this.page * this.pageRange - 1
      // SGP 优先、LCU 兜底（SGP 一次请求就带 10 人 stats，列表不必再逐局查详情）
      const me = await getCurrentSummoner<SummonerProfile>().catch(() => null)
      const puuid = me?.puuid ?? ''
      if (puuid) {
        const page = await fetchRecordPage(puuid, begIndex, endIndex, async (from, to) => {
          const raw = await getCurrentSummonerMatches<Matches>({ begIndex: from, endIndex: to })
          return {
            games: raw?.games?.games ?? [],
            gameCount: raw?.games?.gameCount ?? (raw?.games?.games?.length ?? 0)
          }
        })
        this.recentMatches = {
          accountId: this.recentMatches?.accountId ?? 0,
          platformId: this.recentMatches?.platformId ?? '',
          games: {
            gameBeginDate: '',
            gameEndDate: '',
            gameIndexBegin: begIndex,
            gameIndexEnd: endIndex,
            gameCount: page.gameCount,
            games: page.games
          }
        } as Matches
        return
      }
      this.recentMatches = await getCurrentSummonerMatches({
        begIndex,
        endIndex
      })
    },
    async pagePre() {
      this.page = this.page - 1 >= 1 ? this.page - 1 : 1
      await this.updateRecentMatches()
    },
    async pageNext() {
      this.page += 1
      await this.updateRecentMatches()
    }
  }
})
