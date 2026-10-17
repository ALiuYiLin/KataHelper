import axios, { type AxiosRequestConfig } from 'axios'
import https from 'https'
import { loadAutomation, pushLog, type RuleId } from './automation'
import { discoverLcuCredentials } from './lcu'
import { getChampionStrategy } from '../stats/tencent101'

/**
 * 自动化规则引擎（主进程）。
 *
 * 为什么在主进程：规则要在**界面隐藏/最小化到托盘时也工作**，而且要频繁读 LCU 状态。
 * 为什么轮询：LCU 只有 HTTP API，没有事件订阅（见 `renderer/src/utils/polling.ts` 的说明）。
 *
 * 已接入的规则（端点都已在本项目里验证过）：
 * - `autoAccept`：`/lol-matchmaking/v1/ready-check` → POST accept
 * - `autoBan` / `autoPick`：`/lol-champ-select/v1/session` 的 actions → PATCH / complete
 * - `autoRunes`：选人时用 101 推荐符文 → `POST /lol-perks/v1/pages`
 *
 * **未接入**（UI 上会明说）：`autoSwap` / `autoHonor` / `autoChat` / `autoQuitClient` ——
 * 换位与点赞的端点没有在本项目里实测过，聊天与关客户端属于「可能惹麻烦」的动作，
 * 宁可标记未接入，也不上线一个没验证过会往你队友频道发言的规则。
 *
 * 默认值：只有 `autoAccept` 默认开（设计稿 4/8 开，但其它三条会真的动你的号，
 * 所以默认关，由你在页面上显式打开）。
 */

const POLL_MS = 1200
const insecureAgent = new https.Agent({ rejectUnauthorized: false })

interface Credentials {
  appPort: string
  remotingAuthToken: string
}

let credentials: Credentials | null = null
let credentialsAt = 0
let running = false
let timer: NodeJS.Timeout | null = null
let lastPhase = ''
/** 已经处理过的 gameId / actionId，避免同一阶段重复动作 */
const handled = new Set<string>()

async function ensureCredentials(force = false): Promise<Credentials | null> {
  if (!force && credentials && Date.now() - credentialsAt < 60_000) return credentials
  try {
    const result = await discoverLcuCredentials()
    if (result.ok && result.credentials) {
      credentials = {
        appPort: result.credentials.appPort,
        remotingAuthToken: result.credentials.remotingAuthToken
      }
      credentialsAt = Date.now()
      return credentials
    }
  } catch {
    // ignore
  }
  credentials = null
  return null
}

async function lcu<T = unknown>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH'; body?: unknown; timeout?: number } = {}
): Promise<{ status: number; data: T | null }> {
  const creds = await ensureCredentials()
  if (!creds) return { status: 0, data: null }
  const config: AxiosRequestConfig = {
    baseURL: `https://127.0.0.1:${creds.appPort}`,
    url,
    method: options.method ?? 'GET',
    data: options.body,
    auth: { username: 'riot', password: creds.remotingAuthToken },
    httpsAgent: insecureAgent,
    timeout: options.timeout ?? 8000,
    validateStatus: () => true
  }
  try {
    const response = await axios.request<T>(config)
    if (response.status === 401 || response.status === 403) {
      // token 过期（客户端重启过）→ 下次强制重新发现
      credentials = null
    }
    return { status: response.status, data: response.data ?? null }
  } catch {
    credentials = null
    return { status: 0, data: null }
  }
}

/** 规则是否开启（总开关 + 单条） */
function ruleOn(rule: RuleId): boolean {
  const settings = loadAutomation()
  if (!settings.master) return false
  return Boolean(settings.rules[rule]?.enabled)
}

/* ------------------------------------------------------------- 各条规则 */

/** 自动接受：ReadyCheck 出现且我还没响应就点接受 */
async function tickAutoAccept(): Promise<void> {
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
async function tickChampSelectActions(): Promise<void> {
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
async function tickAutoRunes(): Promise<void> {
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
  const strategy = await getChampionStrategy({ championId, lane: lane || undefined })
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
 * 端点已实证（`scripts/probe-lcu-endpoints.cjs`）：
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

async function tickAutoHonor(): Promise<void> {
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
async function tickAutoChat(): Promise<void> {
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

/* --------------------------------------------------------------- 主循环 */

async function tick(): Promise<void> {
  const phaseResult = await lcu<string>('/lol-gameflow/v1/gameflow-phase')
  const phase = typeof phaseResult.data === 'string' ? phaseResult.data.replace(/"/g, '') : ''

  if (phase !== lastPhase) {
    if (phase) pushLog('engine', `阶段变化：${lastPhase || '未知'} → ${phase}`, 'muted')
    lastPhase = phase
    // 换阶段时清掉「已处理」记录，下一局还能触发
    if (phase === 'None' || phase === 'Lobby') handled.clear()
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
