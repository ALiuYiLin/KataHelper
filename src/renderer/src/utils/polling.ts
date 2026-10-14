import { onBeforeUnmount, ref, type Ref } from 'vue'

export interface Polling {
  start: () => void
  stop: () => void
  /** 立即跑一次再开始计时 */
  runOnce: () => Promise<void>
  active: Ref<boolean>
}

/**
 * 轮询工具。
 *
 * LCU 的这份文档只有 HTTP API，**没有事件订阅**（`wss://` 的 OnJsonApiEvent 不在这里），
 * 所以选人倒计时、对局阶段这类实时数据只能轮询。
 * 注意：上一轮没跑完不会叠加下一轮。
 */
export function usePolling(task: () => Promise<void>, intervalMs = 1000): Polling {
  const active = ref(false)
  let timer: number | undefined
  let busy = false

  const clear = (): void => {
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timer = undefined
    }
  }

  const tick = async (): Promise<void> => {
    if (!active.value || busy) return
    busy = true
    try {
      await task()
    } catch {
      // 单次失败不影响下一轮（LCU 未连接 / 上下文切换时会抛）
    } finally {
      busy = false
    }
    if (active.value) {
      timer = window.setTimeout(() => void tick(), intervalMs)
    }
  }

  const start = (): void => {
    if (active.value) return
    active.value = true
    void tick()
  }

  const stop = (): void => {
    active.value = false
    clear()
  }

  const runOnce = async (): Promise<void> => {
    try {
      await task()
    } catch {
      // 忽略
    }
  }

  onBeforeUnmount(stop)

  return { start, stop, runOnce, active }
}
