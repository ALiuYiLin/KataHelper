/**
 * 调试 IPC（**仅 dev 注册**，生产构建 `app.isPackaged` 为 true 时不会挂）。
 *
 * 频道：
 *   debug:info              应用 / 客户端 / 窗口的运行时信息
 *   debug:dump              目录、LCU 状态、镜像状态等转储
 *   debug:log-level         日志级别读写（进程内）
 *   debug:lcu-events        开/关 **LCU 事件镜像**
 *   debug:lcu-events:recent 最近 N 条镜像事件（环形缓冲）
 *   debug:window            悬浮窗 show / hide / pin、DevTools
 *
 * ## LCU 事件镜像：真事件流（WebSocket）+ 轮询兜底
 *
 * 主路径：用 `ws` 连 `wss://127.0.0.1:{port}`，带 Basic 认证，发
 * `[5, "OnJsonApiEvent"]` 订阅 —— 这是客户端**原始事件流**，与 LeagueAkari 一致。
 * （Node 内置 WebSocket 不支持自定义请求头，认证过不去，所以必须有 `ws` 依赖。）
 *
 * 兜底：WS 连不上（客户端没开 / 认证失败 / 老版本）时，降级为每 2s 轮询三个 URI + 差分，
 * 事件里 `mode` 字段会标明 `websocket` 还是 `polling`，不会让人误以为漏事件是正常的。
 */
import { app, BrowserWindow, ipcMain } from 'electron'
import axios from 'axios'
import https from 'node:https'
import WebSocket from 'ws'
import { discoverLcuCredentials } from '../utils/lcu/credentials'

export type DebugLogLevel = 'normal' | 'verbose'

type MirrorMode = 'websocket' | 'polling'

interface LcuMirrorEvent {
  receivedAt: number
  uri: string
  eventType: string
  /** 这条事件从哪条链路来：真事件流 or 轮询差分 */
  mode: MirrorMode
  data?: unknown
}

export interface DebugIpcOptions {
  /** 当前悬浮窗（可能已销毁） */
  getOverlayWindow: () => BrowserWindow | null
  /** 创建（或复用）悬浮窗 —— 供 debug:window 的 show 用 */
  ensureOverlayWindow?: () => BrowserWindow
  /** 拿一次 LCU 发现结果（端口/凭据来源） */
  getLcuState: () => Promise<{ port?: number; source?: string; connected?: boolean }>
}

/** 镜像监听的 URI（覆盖「连接 / 选人 / 对局」这几条主线） */
const WATCHED_URIS = [
  '/lol-gameflow/v1/gameflow-phase',
  '/lol-summoner/v1/current-summoner',
  '/lol-champ-select/v1/session'
]

const MAX_EVENTS = 200
const POLL_INTERVAL = 2000

let logLevel: DebugLogLevel = 'normal'
const recentEvents: LcuMirrorEvent[] = []
let timer: NodeJS.Timeout | null = null
let socket: WebSocket | null = null
let mode: MirrorMode | null = null
let lastSnapshot = new Map<string, string>()

const insecureAgent = new https.Agent({ rejectUnauthorized: false })

function broadcast(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(channel, payload)
  }
}

function log(...args: unknown[]): void {
  if (logLevel === 'verbose') console.log('[debug]', ...args)
}

async function fetchLcuJson(uri: string): Promise<unknown> {
  const { credentials } = await discoverLcuCredentials()
  if (!credentials) throw new Error('拿不到 LCU 凭据（客户端没启动？）')
  const auth = Buffer.from(`riot:${credentials.remotingAuthToken}`).toString('base64')
  const response = await axios.get(`https://127.0.0.1:${credentials.appPort}${uri}`, {
    httpsAgent: insecureAgent,
    headers: { Authorization: `Basic ${auth}` },
    timeout: 4000,
    validateStatus: () => true
  })
  return response.status === 200 ? response.data : { __status: response.status }
}

function pushEvent(event: Omit<LcuMirrorEvent, 'mode'> & { mode?: MirrorMode }): void {
  const full: LcuMirrorEvent = { ...event, mode: event.mode ?? mode ?? 'polling' }
  recentEvents.push(full)
  if (recentEvents.length > MAX_EVENTS) recentEvents.shift()
  broadcast('debug:lcu-event', full)
}

async function pollOnce(): Promise<void> {
  for (const uri of WATCHED_URIS) {
    try {
      const text = JSON.stringify((await fetchLcuJson(uri)) ?? null)
      const previous = lastSnapshot.get(uri)
      lastSnapshot.set(uri, text)
      if (previous === text) continue
      pushEvent({
        receivedAt: Date.now(),
        uri,
        eventType: previous === undefined ? 'Initial' : 'Update',
        mode: 'polling',
        data: JSON.parse(text)
      })
    } catch (error) {
      // 客户端没连上时静默跳过；连接恢复后自然会有 Initial
      lastSnapshot.delete(uri)
      log('poll failed', uri, error instanceof Error ? error.message : error)
    }
  }
}

/** 真事件流：ws + Basic 认证 + `[5, "OnJsonApiEvent"]` 订阅 */
async function startWebSocketMirror(): Promise<boolean> {
  const { credentials } = await discoverLcuCredentials()
  if (!credentials) return false
  return await new Promise<boolean>((resolve) => {
    const auth = Buffer.from(`riot:${credentials.remotingAuthToken}`).toString('base64')
    const ws = new WebSocket(`wss://127.0.0.1:${credentials.appPort}/`, {
      headers: { Authorization: `Basic ${auth}` },
      rejectUnauthorized: false
    })
    socket = ws
    let settled = false
    const finish = (ok: boolean): void => {
      if (settled) return
      settled = true
      resolve(ok)
    }
    ws.on('open', () => {
      mode = 'websocket'
      ws.send(JSON.stringify([5, 'OnJsonApiEvent']))
      broadcast('debug:lcu-mirror', { on: true, mode })
      log('mirror on (websocket)')
      finish(true)
    })
    ws.on('message', (raw: WebSocket.RawData) => {
      const text = raw.toString()
      if (!text || text === 'o' || text.startsWith('c') || text.startsWith('h')) return
      let payload: unknown
      try {
        payload = JSON.parse(text)
      } catch {
        return
      }
      // 形状：[8, "OnJsonApiEvent", { uri, eventType, data }]
      if (!Array.isArray(payload) || payload[1] !== 'OnJsonApiEvent') return
      const body = payload[2] as { uri?: string; eventType?: string; data?: unknown } | undefined
      if (!body?.uri) return
      pushEvent({
        receivedAt: Date.now(),
        uri: body.uri,
        eventType: body.eventType ?? 'Update',
        mode: 'websocket',
        data: body.data
      })
    })
    ws.on('error', (error) => {
      log('ws error', error instanceof Error ? error.message : error)
      finish(false)
    })
    ws.on('close', () => {
      if (socket === ws) socket = null
      if (mode === 'websocket') {
        mode = null
        broadcast('debug:lcu-mirror', { on: false, mode: 'websocket' })
      }
    })
    // 3 秒内没连上就当失败（避免 UI 一直等）
    setTimeout(() => finish(false), 3000)
  })
}

function startPollingMirror(): { on: boolean; mode: MirrorMode } {
  mode = 'polling'
  lastSnapshot = new Map()
  timer = setInterval(() => void pollOnce(), POLL_INTERVAL)
  void pollOnce()
  broadcast('debug:lcu-mirror', { on: true, mode })
  log('mirror on (polling)')
  return { on: true, mode }
}

/** 先试真事件流，失败降级为轮询 */
async function startMirror(): Promise<{ on: boolean; mode: MirrorMode; fallback?: boolean }> {
  if (socket || timer) return { on: true, mode: mode ?? 'polling' }
  const wsOk = await startWebSocketMirror()
  if (wsOk) return { on: true, mode: 'websocket' }
  return { ...startPollingMirror(), fallback: true }
}

function stopMirror(): { on: boolean; mode: MirrorMode } {
  const previousMode = mode ?? 'polling'
  if (timer) clearInterval(timer)
  timer = null
  if (socket) {
    try {
      socket.close()
    } catch {
      // 忽略
    }
    socket = null
  }
  mode = null
  lastSnapshot = new Map()
  broadcast('debug:lcu-mirror', { on: false, mode: previousMode })
  return { on: false, mode: previousMode }
}

export function registerDebugIpc(options: DebugIpcOptions): void {
  ipcMain.handle('debug:info', async () => {
    const lcu = await options.getLcuState()
    const overlay = options.getOverlayWindow()
    return {
      appVersion: app.getVersion(),
      isPackaged: app.isPackaged,
      electron: process.versions.electron,
      node: process.versions.node,
      chrome: process.versions.chrome,
      platform: process.platform,
      lcu,
      overlay: {
        open: Boolean(overlay && !overlay.isDestroyed() && overlay.isVisible()),
        pinned: overlay?.isAlwaysOnTop() ?? false
      },
      logLevel,
      lcuMirror: { on: Boolean(socket || timer), mode, buffered: recentEvents.length }
    }
  })

  ipcMain.handle('debug:dump', async () => {
    const lcu = await options.getLcuState()
    return {
      userData: app.getPath('userData'),
      logs: app.getPath('logs'),
      lcu,
      logLevel,
      watchedUris: WATCHED_URIS,
      lcuMirror: { on: Boolean(socket || timer), mode, buffered: recentEvents.length }
    }
  })

  ipcMain.handle('debug:log-level', (_event, level?: DebugLogLevel) => {
    if (level === 'normal' || level === 'verbose') logLevel = level
    return { logLevel }
  })

  ipcMain.handle('debug:lcu-events', async (_event, on: boolean) => (on ? await startMirror() : stopMirror()))

  /**
   * 窗口控制：`{ target: 'overlay', action: 'show'|'hide'|'pin'|'devtools', value? }`
   * 只操作悬浮窗 + 主窗口开关 DevTools，避免调试脚本把应用窗口搞乱。
   */
  ipcMain.handle('debug:window', (_event, action: string, value?: boolean) => {
    const overlay = options.getOverlayWindow()
    const alive = overlay && !overlay.isDestroyed() ? overlay : null
    switch (action) {
      case 'show': {
        const window = alive ?? options.ensureOverlayWindow?.()
        window?.show()
        return { open: window?.isVisible() ?? false, pinned: window?.isAlwaysOnTop() ?? false }
      }
      case 'hide':
        alive?.hide()
        return { open: alive?.isVisible() ?? false, pinned: alive?.isAlwaysOnTop() ?? false }
      case 'pin':
        alive?.setAlwaysOnTop(Boolean(value), 'screen-saver')
        return { open: alive?.isVisible() ?? false, pinned: alive?.isAlwaysOnTop() ?? false }
      case 'devtools': {
        const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
        if (!window) return { ok: false }
        window.webContents.toggleDevTools()
        return { ok: true, devtools: window.webContents.isDevToolsOpened() }
      }
      default:
        return { ok: false, error: `未知动作: ${action}` }
    }
  })

  ipcMain.handle('debug:lcu-events:recent', (_event, limit = 20) => {
    const count = Math.max(1, Math.min(MAX_EVENTS, Number(limit) || 20))
    return recentEvents.slice(-count)
  })
}
