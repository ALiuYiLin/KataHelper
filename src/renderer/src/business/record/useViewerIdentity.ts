/**
 * 「当前在看谁」：被查看者的身份信息（我自己 / 他人模式两套数据源）。
 *
 * 原样从 `views/record/index.vue` 搬过来，只把依赖改成入参。
 */
import { computed, type ComputedRef, type Ref } from 'vue'
import { getProfileIconUrl } from '@renderer/store'
import { useSummonerStore } from '@renderer/store/summoner'
import type { SummonerProfile } from '@renderer/types/lcu'

export interface UseViewerIdentityOptions {
  /** 是否在看别人 */
  viewingOther: ComputedRef<boolean>
  /** query 里的 puuid（空串 = 看我自己） */
  queryPuuid: ComputedRef<string>
  /** query 里的 gameName（资料接口还没拿到时的兜底） */
  queryName: ComputedRef<string>
  /** 他人模式拉到的资料 */
  otherProfile: Ref<SummonerProfile | null>
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useViewerIdentity(options: UseViewerIdentityOptions) {
  const summoner = useSummonerStore()

  /** 我的召唤师头像（DDragon profileicon）；拿不到就空串，`Avatar` 会退回首字占位 */
  const myAvatarUrl = computed(() => getProfileIconUrl(summoner.profile?.profileIconId))

  /**
   * 当前档案卡/对局属于谁：他人模式就是 query 里的那个人。
   * 对局展开态的内嵌 `MatchDetail` 也用它当 `my-puuid`，
   * 这样记分板里高亮的「我方」就是被查看的人（而不是我）。
   */
  const viewerPuuid = computed(() =>
    options.viewingOther.value ? options.queryPuuid.value : (summoner.profile?.puuid ?? '')
  )

  const viewedName = computed(() => {
    if (!options.viewingOther.value) return summoner.gameName || '未获取到召唤师'
    const profile = options.otherProfile.value
    return profile?.gameName || profile?.displayName || options.queryName.value || '未知召唤师'
  })

  const viewedTagLine = computed(() =>
    options.viewingOther.value ? (options.otherProfile.value?.tagLine ?? '') : summoner.tagLine
  )

  const viewedLevel = computed(() =>
    options.viewingOther.value ? (options.otherProfile.value?.summonerLevel ?? 0) : summoner.level
  )

  const viewedInitial = computed(() => viewedName.value.slice(0, 1))

  const viewedAvatarUrl = computed(() =>
    options.viewingOther.value
      ? getProfileIconUrl(options.otherProfile.value?.profileIconId)
      : myAvatarUrl.value
  )

  return {
    myAvatarUrl,
    viewerPuuid,
    viewedName,
    viewedTagLine,
    viewedLevel,
    viewedInitial,
    viewedAvatarUrl
  }
}
