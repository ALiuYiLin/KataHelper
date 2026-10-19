/**
 * 自动化的各条规则（主进程）。
 *
 * 从 `main/utils/automationEngine.ts` 拆出来（原 L91..387）。每条规则都是
 * 「读一次 LCU 状态 → 判断该不该动 → 动完写日志」，由引擎的主循环按游戏阶段调用。
 *
 * 已接入（端点都在本项目里验证过）：
 * - `autoAccept`：`/lol-matchmaking/v1/ready-check` → POST accept
 * - `autoBan` / `autoPick`：`/lol-champ-select/v1/session` 的 actions → PATCH / complete
 * - `autoRunes`：选人时用 101 推荐符文 → `POST /lol-perks/v1/pages`
 * - `autoHonor` / `autoChat`：荣誉投票与房间发言
 */
import type { RuleId } from '../contract.js'
import { lcu } from './lcu.js'
import { deps } from './runtime.js'
import { loadAutomation, pushLog } from './store.js'

/** 已经处理过的 gameId / actionId，避免同一阶段重复动作 */
const handled = new Set<string>()

/** 换阶段（None / Lobby）时清掉记录，下一局还能触发 */
export function resetHandledRules(): void {
  handled.clear()
}

function ruleOn(rule: RuleId): boolean {
  const settings = loadAutomation()
  if (!settings.master) return false
  return Boolean(settings.rules[rule]?.enabled)
}

/* ------------------------------------------------------------- 各条规则 */

/** 自动接受：ReadyCheck 出现且我还没响应就点接受 */
export async function tickAutoAccept(): Promise<void> {
  if (!ruleOn('autoAccept')) return
  const ready = await lcu<{ playerResponse?: string; state?: string }>(
    '/lol-matchmaking/v1/ready-check'
  )
  if (ready.status !== 200 || !ready.data) return
  if (ready.data.playerResponse && ready.data.playerResponse !== 'None') return
  if (ready.data.state && ready.data.state !== 'InProgress') return

  const delay = Number(loadAutomation().rules.autoAccept.params.delaySeconds ?? 0) * 1000
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(delay, 5000)))

  const accepted = await lcu('/lol-matchmaking/v1/ready-check/accept', { method: 'POST' })
  pushLog(
    'autoAccept',
    accepted.status >= 200 && accepted.status < 300
      ? '已自动接受对局'
      : `自动接受失败（HTTP ${accepted.status}）`,
    accepted.status >= 200 && accepted.status < 300 ? 'win' : 'loss'
  )
}

interface ChampSelectAction {
  id: number
  actorCellId: number
  championId: number
  type: 'ban' | 'pick' | string
  completed: boolean
  isInProgress: boolean
}

interface ChampSelectSession {
  localPlayerCellId: number
  actions: ChampSelectAction[][]
  myTeam: {
    cellId: number
    championId: number
    championPickIntent: number
    assignedPosition: string
  }[]
  /** 选人房间的聊天室 id（LCU schema 里有；有了它才能安全地只往这个房间发消息） */
  chatRoomName?: string
  gameId?: number
}

/** 我的、正在进行的那个动作 */
function myAction(session: ChampSelectSession): ChampSelectAction | undefined {
  for (const group of session.actions ?? []) {
    for (const action of group ?? []) {
      if (action.actorCellId !== session.localPlayerCellId) continue
      if (action.completed) continue
      if (!action.isInProgress) continue
      return action
    }
  }
  return undefined
}

function myChampionId(session: ChampSelectSession): number {
  const me = session.myTeam?.find((item) => item.cellId === session.localPlayerCellId)
  return Number(me?.championId || me?.championPickIntent || 0)
}

/** 自动禁用 / 自动选择（候选英雄 id 由页面配置的「英雄名」换成 id 时才有意义，这里用优先队列里的 id） */
export async function tickChampSelectActions(): Promise<void> {
  const needsBan = ruleOn('autoBan')
  const needsPick = ruleOn('autoPick')
  if (!needsBan && !needsPick) return

  const session = await lcu<ChampSelectSession>('/lol-champ-select/v1/session')
  if (session.status !== 200 || !session.data) return
  const action = myAction(session.data)
  if (!action) return
  if (action.championId) return // 已经预选了，不覆盖玩家的选择

  const key = `${action.id}:${action.type}`
  if (handled.has(key)) return

  const params =
    action.type === 'ban'
      ? loadAutomation().rules.autoBan.params
      : loadAutomation().rules.autoPick.params
  const ids = Array.isArray(params.candidates) ? (params.candidates as unknown[]).map(Number) : []
  const championId = ids.find((id) => Number.isFinite(id) && id > 0)
  if (!championId) {
    // 没配候选英雄就什么都不做（也记一条，免得用户以为规则坏了）
    if (!handled.has(`noconf-${action.type}`)) {
      handled.add(`noconf-${action.type}`)
      pushLog(
        action.type === 'ban' ? 'autoBan' : 'autoPick',
        `${action.type === 'ban' ? '禁用' : '选择'}规则没有配置候选英雄，已跳过`,
        'muted'
      )
    }
    return
  }

  handled.add(key)
  const patched = await lcu(`/lol-champ-select/v1/session/actions/${action.id}`, {
    method: 'PATCH',
    body: { championId }
  })
  if (patched.status >= 200 && patched.status < 300) {
    await lcu(`/lol-champ-select/v1/session/actions/${action.id}/complete`, { method: 'POST' })
    pushLog(
      action.type === 'ban' ? 'autoBan' : 'autoPick',
      `已自动${action.type === 'ban' ? '禁用' : '选择'}英雄 #${championId}`,
      'win'
    )
  } else {
    pushLog(
      action.type === 'ban' ? 'autoBan' : 'autoPick',
      `自动${action.type === 'ban' ? '禁用' : '选择'}失败（HTTP ${patched.status}）`,
      'loss'
    )
  }
}

/** 自动导入符文：选人阶段根据我的英雄拉 101 推荐，写进客户端符文页 */
export async function tickAutoRunes(): Promise<void> {
  if (!ruleOn('autoRunes')) return
  const session = await lcu<ChampSelectSession>('/lol-champ-select/v1/session')
  if (session.status !== 200 || !session.data) return
  const championId = myChampionId(session.data)
  if (!championId) return
  const key = `runes:${championId}`
  if (handled.has(key)) return

  const lane = session.data.myTeam?.find(
    (item) => item.cellId === session.data?.localPlayerCellId
  )?.assignedPosition
  const strategy = await deps().championStrategy({ championId, lane: lane || undefined })
  const first = strategy.runes?.runes?.[0]
  if (!first?.perkIds?.length) {
    handled.add(key)
    pushLog('autoRunes', '这个英雄没有可用的推荐符文，已跳过', 'muted')
    return
  }

  handled.add(key)
  // 主副系从「基石所在系 / 第 5 个符文所在系」推：符文 id → 系 需要 DDragon 数据，
  // 主进程没有那份数据，所以用 LCU 自己的推荐接口拿系别。
  const recommended = await lcu<{ primaryPerkStyleId?: number; subPerkStyleId?: number }[]>(
    `/lol-perks/v1/recommended-pages/champion/${championId}?position=${encodeURIComponent(lane || '')}`
  )
  const style = Array.isArray(recommended.data) ? recommended.data[0] : null
  const primaryStyleId = Number(style?.primaryPerkStyleId ?? 0)
  const subStyleId = Number(style?.subPerkStyleId ?? 0)
  if (!primaryStyleId || !subStyleId) {
    pushLog('autoRunes', '没能从客户端拿到符文系别，已跳过（可以手动点「导入符文」）', 'muted')
    return
  }

  const body = {
    name: `卡特助手 · 自动 ${championId}`,
    primaryStyleId,
    subStyleId,
    selectedPerkIds: first.perkIds
  }
  const pages = await lcu<{ id?: number; name?: string }[]>('/lol-perks/v1/pages')
  const mine = Array.isArray(pages.data)
    ? pages.data.find((page) => String(page?.name ?? '').startsWith('卡特助手'))
    : undefined
  const result = mine?.id
    ? await lcu(`/lol-perks/v1/pages/${mine.id}`, { method: 'PUT', body })
    : await lcu('/lol-perks/v1/pages', { method: 'POST', body })

  const ok = result.status >= 200 && result.status < 300
  pushLog(
    'autoRunes',
    ok ? `已自动导入符文页（英雄 #${championId}）` : `自动导入符文失败（HTTP ${result.status}）`,
    ok ? 'win' : 'loss'
  )
}

/**
 * 自动点赞（对局结束）。
 *
 * 端点已实证（当时的探针脚本，现可用 `window.api.lcuGet` 复现）：
 * - `GET /lol-honor-v2/v1/ballot` → 200，带 eligibleAllies / eligibleOpponents / gameId / votePool.votes
 * - `POST /lol-honor/v1/honor` → GET 时报 405 WRONG_METHOD，说明**路径存在、要 POST**
 * - `POST /lol-honor/v1/ballot` → 投票结束后确认用
 *
 * 投票策略移植自 LeagueAkari 的 `auto-gameflow/honor-controller.ts`：
 * 优先点房间里的队友，票数够再点其他人；这里简化为「先队友后对手」，按票数截断。
 */
interface HonorBallot {
  gameId: number
  eligibleAllies?: { puuid?: string; botPlayer?: boolean }[]
  eligibleOpponents?: { puuid?: string; botPlayer?: boolean }[]
  votePool?: { votes?: number }
}

export async function tickAutoHonor(): Promise<void> {
  if (!ruleOn('autoHonor')) return
  const ballot = await lcu<HonorBallot>('/lol-honor-v2/v1/ballot')
  if (ballot.status !== 200 || !ballot.data?.gameId) return

  const key = `honor:${ballot.data.gameId}`
  if (handled.has(key)) return

  const votes = Number(ballot.data.votePool?.votes ?? 0)
  const allies = (ballot.data.eligibleAllies ?? [])
    .filter((player) => !player.botPlayer && player.puuid)
    .map((player) => String(player.puuid))
  const opponents = (ballot.data.eligibleOpponents ?? [])
    .filter((player) => !player.botPlayer && player.puuid)
    .map((player) => String(player.puuid))

  if (!votes || (!allies.length && !opponents.length)) {
    handled.add(key)
    pushLog('autoHonor', '这一局没有可点赞的对象，已跳过', 'muted')
    return
  }

  handled.add(key)
  const targets = [...allies, ...opponents].slice(0, votes)
  let done = 0
  for (const puuid of targets) {
    // honorType 用 HEART：与 LeagueAkari 的实现一致（它只用这一种）
    const result = await lcu('/lol-honor/v1/honor', {
      method: 'POST',
      body: { honorType: 'HEART', recipientPuuid: puuid }
    })
    if (result.status >= 200 && result.status < 300) done += 1
  }
  // 投完确认一次，客户端才会把这轮投票收尾
  await lcu('/lol-honor/v1/ballot', { method: 'POST' })

  pushLog(
    'autoHonor',
    done > 0 ? `已为 ${done} 名玩家点赞` : `点赞失败（0/${targets.length}）`,
    done > 0 ? 'win' : 'loss'
  )
}

/**
 * 自动发送游戏内文案（**只往选人房间**发，找不到房间就跳过）。
 *
 * 端点都已实证：
 * - `GET /lol-champ-select/v1/session` → 带 `chatRoomName`（选人房间的聊天室 id）
 * - `POST /lol-chat/v1/conversations/{id}/messages` → 存在（空 body 时 400，说明路由到了 chat/v5）
 *   body 形状沿用 LeagueAkari 的 `chatSend`：{ body, fromId, fromPid, fromSummonerId, id, isHistorical, timestamp, type }
 *
 * 安全性：**只按 session 里的 chatRoomName 精确匹配会话**，不猜会话、不往好友私聊发；
 * 每个房间只发一次（`handled` 去重），避免刷屏。
 */
export async function tickAutoChat(): Promise<void> {
  if (!ruleOn('autoChat')) return
  const session = await lcu<ChampSelectSession>('/lol-champ-select/v1/session')
  if (session.status !== 200 || !session.data) return
  const room = session.data.chatRoomName
  if (!room) {
    const key = 'chat:no-room'
    if (!handled.has(key)) {
      handled.add(key)
      pushLog('autoChat', '选人会话里没有 chatRoomName，跳过（不往其它会话发消息）', 'muted')
    }
    return
  }
  const key = `chat:${room}`
  if (handled.has(key)) return
  handled.add(key)

  const params = loadAutomation().rules.autoChat.params
  const messages = Array.isArray(params.messages) ? (params.messages as unknown[]).map(String) : []
  const text = messages[0] || 'GLHF'
  const result = await lcu(`/lol-chat/v1/conversations/${encodeURIComponent(room)}/messages`, {
    method: 'POST',
    body: {
      body: text,
      fromId: '',
      fromPid: '',
      fromSummonerId: 0,
      id: room,
      isHistorical: false,
      timestamp: '',
      type: 'chat'
    }
  })
  const ok = result.status >= 200 && result.status < 300
  pushLog(
    'autoChat',
    ok ? `已在选人房间发送「${text}」` : `发送失败（HTTP ${result.status}）`,
    ok ? 'win' : 'loss'
  )
}
