import { getCurrentSummonerMatches } from '@renderer/api'
import { Matches } from '@renderer/types'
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
      this.recentMatches = await getCurrentSummonerMatches({
        begIndex: (this.page - 1) * this.pageRange,
        endIndex: this.page * this.pageRange - 1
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
