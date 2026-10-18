/**
 * 「自动接受对局」开关。
 *
 * 从 `useChampSelect.ts` 抽出来（原来约 70 行）：开关打开后 1s 轮询
 * `getReadyCheck()`，`InProgress` 时调 `acceptReadyCheck()`；同一次准备确认只接受一次，
 * 失败后放开重试。
 */
import { ref, watch } from 'vue'
import { acceptReadyCheck, getReadyCheck } from '@renderer/api'
import { usePolling } from '@renderer/utils/polling'
import { errorMessage, str } from './champSelectMeta'

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useAutoAccept() {
  const autoAccept = ref(false)
  const autoAcceptMessage = ref('')
  const autoAcceptFailed = ref(false)
  /** 同一次准备确认只接受一次 */
  const accepted = ref(false)

  async function pollReadyCheck(): Promise<void> {
    const response = await getReadyCheck()
    // 用户可能在请求在途时关掉了开关：这里再确认一次，关掉后绝不接受对局
    if (!autoAccept.value || !readyCheckPolling.active.value) return
    if (!response.ok || !response.data) {
      accepted.value = false
      return
    }
    if (str(response.data.state) !== 'InProgress') {
      accepted.value = false
      return
    }
    if (accepted.value) return
    accepted.value = true
    try {
      await acceptReadyCheck()
      autoAcceptFailed.value = false
      autoAcceptMessage.value = '已自动接受对局'
    } catch (error) {
      // 失败后放开重试（下一轮还在 InProgress 就再试一次）
      accepted.value = false
      autoAcceptFailed.value = true
      autoAcceptMessage.value = `自动接受失败：${errorMessage(error)}`
    }
  }

  /** 只在开关打开时启动；stop() 会清掉定时器，在途的那一次请求回来后也会被上面的判断挡掉 */
  const readyCheckPolling = usePolling(pollReadyCheck, 1000)

  watch(autoAccept, (on) => {
    if (on) {
      autoAcceptMessage.value = ''
      autoAcceptFailed.value = false
      readyCheckPolling.start()
    } else {
      readyCheckPolling.stop()
      autoAcceptMessage.value = ''
      autoAcceptFailed.value = false
      accepted.value = false
    }
  })

  return { autoAccept, autoAcceptMessage, autoAcceptFailed }
}
