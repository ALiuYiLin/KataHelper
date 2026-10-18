/**
 * 调试 IPC（**仅 dev 注册**，生产构建 `app.isPackaged` 为 true 时不会挂）。
 *
 * 参照 LeagueAkari 的调试面：让「应用内部状态」和「真实链路」都能被外部读到，
 * 而不是每个问题都现写一个脚本。
 *
 * 频道：
 *   debug:info              应用 / 客户端 / 窗口的运行时信息
 *   debug:dump              目录、LCU 状态、镜像状态等转储
 *   debug:log-level         日志级别读写（进程内）
 *   debug:lcu-events        开/关 **LCU 状态镜像**
 *   debug:lcu-events:recent 最近 N 条镜像事件（环形缓冲）
 *
 * ## 关于「事件镜像」实现方式的说明（重要，别误解成真事件流）
 *
 * LeagueAkari 用 `ws` 包挂 LCU 的 `OnJsonApiEvent` WebSocket。我们**没有**引入 ws：
 * Node 22 内置的 `WebSocket` 不支持自定义请求头，而 LCU 的 WS 端点要 Basic 认证，
 * 内置实现发不出 `Authorization` 头（实测连接直接失败，`on: false`）。
 *
 * 所以这里用**轮询 + 差分**：每 2 秒拉一组 URI，值变了就推一条
 * `{ uri, eventType: 'Initial' | 'Update' }` 事件。它能回答「某个状态什么时候变」，
 * 但不是客户端原始事件流（会漏掉小于轮询间隔的瞬时变化）。真事件流要等引入 `ws` 依赖。
 */
import { app, BrowserWindow, ipcMain } from 'electron'
import axios from 'axios'
import https from 'node:https'
import { discoverLcuCredentials } from '../utils/lcu/credentials'

export type DebugLogLevel = 'normal' | 'verbose'

interface LcuMirrorEvent {
  receivedAt: number
  uri: string
  eventType: 'Initial' | 'Update'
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

function pushEvent(event: LcuMirrorEvent): void {
  recentEvents.push(event)
  if (recentEvents.length > MAX_EVENTS) recentEvents.shift()
  broadcast('debug:lcu-event', event)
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
        data: JSON.parse(text)
      })
    } catch (error) {
      // 客户端没连上时静默跳过；连接恢复后自然会有 Initial
      lastSnapshot.delete(uri)
      log('poll failed', uri, error instanceof Error ? error.message : error)
    }
  }
}

function startMirror(): { on: boolean; mode: 'polling' } {
  if (timer) return { on: true, mode: 'polling' }
  lastSnapshot = new Map()
  timer = setInterval(() => void pollOnce(), POLL_INTERVAL)
  void pollOnce()
  broadcast('debug:lcu-mirror', { on: true, mode: 'polling' })
  log('mirror on (polling)')
  return { on: true, mode: 'polling' }
}

function stopMirror(): { on: boolean; mode: 'polling' } {
  if (timer) clearInterval(timer)
  timer = null
  lastSnapshot = new Map()
  broadcast('debug:lcu-mirror', { on: false, mode: 'polling' })
  return { on: false, mode: 'polling' }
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
      lcuMirror: { on: Boolean(timer), mode: 'polling', buffered: recentEvents.length }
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
      lcuMirror: { on: Boolean(timer), mode: 'polling', buffered: recentEvents.length }
    }
  })

  ipcMain.handle('debug:log-level', (_event, level?: DebugLogLevel) => {
    if (level === 'normal' || level === 'verbose') logLevel = level
    return { logLevel }
  })

  ipcMain.handle('debug:lcu-events', (_event, on: boolean) => (on ? startMirror() : stopMirror()))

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
