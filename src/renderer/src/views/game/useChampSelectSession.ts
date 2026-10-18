/**
 * 选人会话的轮询与状态机。
 *
 * 从 `useChampSelect.ts` 抽出来（原来「轮询」区约 74 行）。
 *
 * 状态含义（与拆分前一致）：
 * - `status === 'active'`：在选人里
 * - `'idle'`：LCU 返回 404（当前不在选人，正常状态，不是错误）
 * - `'offline'`：请求本身失败（客户端没起来 / 连接断了）
 *
 * DEV 预览：注入一个「假会话」后不再打 LCU，但后续派生逻辑照原样跑。
 */
import { ref, type ComputedRef, type Ref } from 'vue'
import { getChampSelectSession } from '@renderer/api'
import { usePolling } from '@renderer/utils/polling'
import type { ChampSelectSession, LcuChampionSummary } from '@renderer/types/lcu'
import type { PageStatus } from './types'

export interface UseChampSelectSessionOptions {
  session: Ref<ChampSelectSession | null>
  status: Ref<PageStatus>
  /** 选人网格（用于判断要不要补拉） */
  grid: Ref<Record<number, LcuChampionSummary>>
  /** 补拉静态数据（网格 / 熟练度 / 装备） */
  loadStatic: () => Promise<void>
  /** 采集大厅成员（开黑信息） */
  captureLobby: () => Promise<void>
  /** 名字 / 段位 / 战绩补齐 */
  ensureEnrichment: (current: ChampSelectSession) => Promise<void>
  /** 我是不是在选人里（给外部判断用，暂留） */
  myChampionId?: ComputedRef<number>
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useChampSelectSession(options: UseChampSelectSessionOptions) {
  /** 网格补拉只做一次（选人结束/新一局时复位） */
  let gridRetried = false

  /**
   * DEV 预览：外部注入一个「假的选人会话」（用真实对局造出来的，见 ./devSession.ts）。
   * 设了之后轮询不再打 LCU，但**后续所有派生逻辑（玩家卡、阵容、预测）照原样跑** —— 这样看到的
   * 就是真实页面 + 真实数据，只有「正在选人」这个上下文是造的。
   */
  const sessionOverride = ref<ChampSelectSession | null>(null)

  async function applySession(current: ChampSelectSession): Promise<void> {
    options.session.value = current
    options.status.value = 'active'
    if (!gridRetried && !Object.keys(options.grid.value).length) {
      gridRetried = true
      void options.loadStatic()
    }
    await options.ensureEnrichment(current)
  }

  /** 注入预览会话；传 null 恢复真实轮询 */
  async function useSessionPreview(injected: ChampSelectSession | null): Promise<void> {
    sessionOverride.value = injected
    if (injected) await applySession(injected)
  }

  async function pollSession(): Promise<void> {
    if (sessionOverride.value) {
      await applySession(sessionOverride.value)
      return
    }
    const response = await getChampSelectSession()
    // status 0 = 请求本身失败（客户端没起来 / 连接断了）
    if (response.status === 0) {
      options.status.value = 'offline'
      options.session.value = null
      return
    }
    // 404 = 当前不在选人阶段，是正常状态，不是错误
    if (response.status === 404 || !response.ok || !response.data) {
      if (response.status === 404) {
        options.status.value = 'idle'
        options.session.value = null
        gridRetried = false
      } else if (options.status.value !== 'active') {
        options.status.value = 'idle'
      }
      return
    }
    const current = response.data
    if (!(current.myTeam?.length || current.theirTeam?.length)) {
      options.status.value = 'idle'
      options.session.value = null
      return
    }
    options.session.value = current
    options.status.value = 'active'
    /*
     * 选人网格（/lol-champ-select/v1/all-grid-champions）只在选人期间可用，
     * 而 loadStatic() 是页面 mount 时跑的（那时通常还没进选人）→ 网格是空的。
     * 所以第一次进选人补拉一次（只补一次，避免每秒重试）。
     */
    if (!gridRetried && !Object.keys(options.grid.value).length) {
      gridRetried = true
      void options.loadStatic()
    }
    // 每轮都看一眼大厅：开黑信息只在「排队前那几个人」时才有效，进对局后大厅变整队就不采信了
    void options.captureLobby()
    await options.ensureEnrichment(current)
  }

  const sessionPolling = usePolling(pollSession, 1000)

  return { sessionPolling, useSessionPreview }
}
