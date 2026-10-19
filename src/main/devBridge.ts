/**
 * 开发期 IPC 桥（**仅 dev**）：让「普通浏览器里的页面」也能拿到真实数据。
 *
 * ## 为什么需要
 *
 * 直接对 `http://localhost:5173` 发 GET，只是个空 HTML —— 没有 preload，
 * 也就没有 `window.api`，所有页面都会停在「未连接」。
 * 而 Chrome DevTools 调试真实窗口（用 Chrome 打开 `chrome://inspect` 或 `cdp.mjs` 连目标）需要 Electron 窗口存在，
 * 且是黑盒式的：只能看，不能把页面搬到浏览器里。
 *
 * 这层桥把「渲染进程 → 主进程」的 IPC 变成 HTTP：
 *
 * ```
 * 浏览器里的 Vue 页面
 *   → window.api（fetch shim，见 renderer/src/debug/browserBridge.ts）
 *   → POST http://127.0.0.1:5178/invoke { channel, args }
 *   → 本模块把请求转给已注册的 ipcMain handler
 * ```
 *
 * ## 安全性
 *
 * - 只在 `!app.isPackaged` 时启动
 * - 只监听 `127.0.0.1`，且只允许来自 `localhost:5173 / 127.0.0.1:5173` 的跨域请求
 * - **只允许调用已经注册过的 channel**（白名单即 handlers 表），未知 channel 直接 403
 * - 没有鉴权 token：能访问本机 5178 的进程都能调。仅开发期接受这个风险
 */
import http from 'node:http'
import { ipcMain } from 'electron'

export interface DevBridgeHandle {
  port: number
  close: () => void
}

const DEFAULT_PORT = Number(process.env.KATA_BRIDGE_PORT || 5178)
const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173'
])

/** 已注册的 handler（channel → listener），白名单就是它 */
const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
let installed = false

/** 把 `ipcMain.handle` 包一层，记录所有 channel；**必须在其它 IPC 注册之前调用** */
export function captureIpcHandlers(): void {
  if (installed) return
  installed = true
  const original = ipcMain.handle.bind(ipcMain)
  ipcMain.handle = ((channel: string, listener: (event: unknown, ...args: unknown[]) => unknown) => {
    handlers.set(channel, listener)
    return original(channel, listener as never)
  }) as typeof ipcMain.handle
}

function send(response: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': response.req.headers.origin ?? '*',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'cache-control': 'no-store'
  })
  response.end(body)
}

function readBody(request: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    request.on('data', (chunk) => {
      data += chunk
      if (data.length > 2 * 1024 * 1024) reject(new Error('请求体过大'))
    })
    request.on('end', () => resolve(data))
    request.on('error', reject)
  })
}

export function startDevBridge(): DevBridgeHandle {
  captureIpcHandlers()

  const server = http.createServer(async (request, response) => {
    const origin = request.headers.origin
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      send(response, 403, { ok: false, error: `origin 不在白名单: ${origin}` })
      return
    }
    if (request.method === 'OPTIONS') {
      send(response, 204, {})
      return
    }

    const url = new URL(request.url ?? '/', `http://127.0.0.1:${DEFAULT_PORT}`)

    // 给渲染端做「方法名 → channel」映射用：浏览器里没有 preload 的清单
    if (url.pathname === '/channels') {
      send(response, 200, { ok: true, channels: [...handlers.keys()].sort() })
      return
    }

    if (url.pathname === '/health') {
      send(response, 200, { ok: true, channels: handlers.size })
      return
    }

    if (url.pathname !== '/invoke' || request.method !== 'POST') {
      send(response, 404, { ok: false, error: '只支持 GET /channels /health 与 POST /invoke' })
      return
    }

    try {
      const raw = await readBody(request)
      const { channel, args } = JSON.parse(raw || '{}') as { channel?: string; args?: unknown[] }
      if (!channel) {
        send(response, 400, { ok: false, error: '缺少 channel' })
        return
      }
      const handler = handlers.get(channel)
      if (!handler) {
        send(response, 403, { ok: false, error: `channel 未注册: ${channel}` })
        return
      }
      const value = await handler({ sender: null }, ...(args ?? []))
      send(response, 200, { ok: true, value })
    } catch (error) {
      send(response, 500, {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      })
    }
  })

  server.listen(DEFAULT_PORT, '127.0.0.1', () => {
    console.log(`[dev-bridge] http://127.0.0.1:${DEFAULT_PORT} · ${handlers.size} 个 channel`)
  })

  return {
    port: DEFAULT_PORT,
    close: () => server.close()
  }
}
