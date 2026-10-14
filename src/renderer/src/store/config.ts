import { computed, ref } from 'vue'
import { platforms } from '@renderer/constant'

const appPort = ref<null | string>(null)
const remotingAuthToken = ref<null | string>(null)
/** LCU 的 platformId（如 HN1 / NA1），用来在顶栏显示大区名 */
const platformId = ref<string>('')

const platformName = computed<string>(() => {
  const id = platformId.value
  if (!id) return ''
  return platforms.find((item) => item.platformId === id)?.platformName ?? ''
})

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useConfigStore() {
  return {
    appPort,
    remotingAuthToken,
    platformId,
    platformName
  }
}
