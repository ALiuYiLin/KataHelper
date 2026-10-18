import { pushLog } from './automation'
import { lcu } from './automation/lcuClient'
import {
  resetHandledRules,
  tickAutoAccept,
  tickAutoChat,
  tickAutoRunes,
  tickChampSelectActions,
  tickAutoHonor
} from './automation/rules'

/**
 * 自动化规则引擎（主进程）：主循环 + 启停。
 *
 * 为什么在主进程：规则要在**界面隐藏/最小化到托盘时也工作**，而且要频繁读 LCU 状态。
 * 为什么轮询：LCU 只有 HTTP API，没有事件订阅（见 `renderer/src/utils/polling.ts` 的说明）。
 *
 * 各条规则的实现在 `./automation/rules.ts`，LCU 直连在 `./automation/lcuClient.ts`。
 *
 * 已接入（端点都已在本项目里验证过）：
 * - `autoAccept`：`/lol-matchmaking/v1/ready-check` → POST accept
 * - `autoBan` / `autoPick`：`/lol-champ-select/v1/session` 的 actions → PATCH / complete
 * - `autoRunes`：选人时用 101 推荐符文 → `POST /lol-perks/v1/pages`
 * - `autoHonor` / `autoChat`：结算点赞与选人房间发言
 *
 * 默认值：只有 `autoAccept` 默认开（设计稿 4/8 开，但其它几条会真的动你的号，
 * 所以默认关，由你在页面上显式打开）。
 */

const POLL_MS = 1200

let running = false
let timer: NodeJS.Timeout | null = null
let lastPhase = ''

async function tick(): Promise<void> {
  const phaseResult = await lcu<string>('/lol-gameflow/v1/gameflow-phase')
  const phase = typeof phaseResult.data === 'string' ? phaseResult.data.replace(/"/g, '') : ''

  if (phase !== lastPhase) {
    if (phase) pushLog('engine', `阶段变化：${lastPhase || '未知'} → ${phase}`, 'muted')
    lastPhase = phase
    // 换阶段时清掉「已处理」记录，下一局还能触发
    if (phase === 'None' || phase === 'Lobby') resetHandledRules()
  }

  if (phase === 'ReadyCheck') await tickAutoAccept()
  if (phase === 'ChampSelect') {
    await tickChampSelectActions()
    await tickAutoRunes()
    await tickAutoChat()
  }
  // 结算阶段：自动点赞
  if (phase === 'EndOfGame' || phase === 'PreEndOfGame') await tickAutoHonor()
}

export function startAutomationEngine(): void {
  if (running) return
  running = true
  pushLog('engine', '自动化引擎已启动', 'win')
  const loop = async (): Promise<void> => {
    if (!running) return
    try {
      await tick()
    } catch {
      // 单轮失败不影响下一轮
    }
    if (running) timer = setTimeout(() => void loop(), POLL_MS)
  }
  void loop()
}

export function stopAutomationEngine(): void {
  running = false
  if (timer) clearTimeout(timer)
  timer = null
}

export function isAutomationEngineRunning(): boolean {
  return running
}
