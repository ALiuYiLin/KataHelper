/**
 * 浏览器 IPC 桥的渲染端 shim（**仅 dev，且只在没有 preload 时启用**）。
 *
 * 在 Electron 窗口里 `window.api` 由 preload 提供，这里什么都不做。
 * 在普通浏览器（`http://localhost:5173`）里没有 preload，于是把 `window.api`
 * 换成一套基于 `fetch` 的等价实现，请求转到主进程的 `src/main/devBridge.ts`。
 *
 * ## 方法名 → channel 的映射是「猜」的（但有兜底）
 *
 * preload 里有几十个方法，channel 命名并不统一（`overlayToggle` → `overlay:toggle`，
 * `gameInfo` → `getGameInfo`，`debugInfo` → `debug:info`）。所以这里从桥拉一次
 * channel 清单（`GET /channels`），再按三条规则匹配：
 *   1. channel 完全等于方法名（`isElevated`）
 *   2. channel 去掉冒号后与方法名忽略大小写相等（`overlay:toggle` ↔ `overlayToggle`）
 *   3. channel 以 `:方法名` 结尾（`debug:info` ↔ `debugInfo`）
 * 三条都不命中就抛错并列出候选，避免静默返回 undefined 让人以为数据是空的。
 */
/**
 * 走 Vite dev server 的同源代理（见 electron.vite.config.ts 的 kata-bridge-proxy），
 * 不直连 127.0.0.1:5178 —— 否则 Chrome 会当成「本地网络访问」拦掉（Failed to fetch）。
 */
const BRIDGE_URL = import.meta.env.VITE_BRIDGE_URL ?? '/__bridge'

let channelCache: string[] | null = null

async function listChannels(): Promise<string[]> {
  if (channelCache) return channelCache
  const response = await fetch(`${BRIDGE_URL}/channels`)
  const payload = (await response.json()) as { channels?: string[] }
  channelCache = payload.channels ?? []
  return channelCache
}

function normalize(text: string): string {
  return text.replace(/[:_-]/g, '').toLowerCase()
}

async function resolveChannel(method: string, namespace?: string): Promise<string> {
  const channels = await listChannels()
  const plain = method.includes('.') ? method.slice(method.indexOf('.') + 1) : method
  const target = normalize(plain)
  // 命名空间方法优先找带该前缀的 channel（如 gameSettings.status → game-settings:*）
  if (namespace) {
    const prefixed = channels.filter(
      (c) => normalize(c).startsWith(normalize(namespace)) && normalize(c).endsWith(target)
    )
    if (prefixed.length === 1) return prefixed[0]
  }
  const exact = channels.find((c) => c === method)
  if (exact) return exact
  const normalized = channels.filter((c) => normalize(c) === target)
  if (normalized.length === 1) return normalized[0]
  const suffixed = channels.filter((c) => normalize(c).endsWith(target))
  if (suffixed.length === 1) return suffixed[0]
  const candidates = [...new Set([...normalized, ...suffixed])]
  throw new Error(
    `[browser-bridge] 无法把方法 ${method} 映射到 channel。候选：${candidates.join(', ') || '（无）'}`
  )
}

async function invoke(channel: string, args: unknown[]): Promise<unknown> {
  const response = await fetch(`${BRIDGE_URL}/invoke`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ channel, args })
  })
  const payload = (await response.json()) as { ok: boolean; value?: unknown; error?: string }
  if (!payload.ok) throw new Error(payload.error ?? '桥调用失败')
  return payload.value
}

/** `onDebugLcuEvent` 没有推送通道，退化成轮询最近事件并去重 */
function subscribeLcuEvents(handler: (event: unknown) => void): () => void {
  let alive = true
  let lastKey = ''
  const tick = async (): Promise<void> => {
    if (!alive) return
    try {
      const recent = (await invoke('debug:lcu-events:recent', [20])) as
        | { receivedAt: number; uri: string }[]
        | undefined
      for (const event of recent ?? []) {
        const key = `${event.receivedAt}-${event.uri}`
        if (key === lastKey) continue
        lastKey = key
        handler(event)
      }
    } catch {
      // 桥不可用时静默（用户没开镜像也很正常）
    }
    setTimeout(tick, 1500)
  }
  void tick()
  return () => {
    alive = false
  }
}

/** 唯一的嵌套命名空间（preload 里的 `gameSettings: { … }`） */
const NESTED_NAMESPACES = ['gameSettings']

/** 在浏览器里把 window.api 替换成桥实现；Electron 里直接返回 false */
/**
 * @param force 仅供验证用：即使 `window.api` 已存在也强制装 shim
 *              （Electron 里 preload 定义的 `window.api` 删不掉，否则测不到这条分支）
 */
export function installBrowserApiShim(force = false): boolean {
  if (window.api && !force) return false
  const buildProxy = (namespace?: string): unknown =>
    new Proxy(
      {},
      {
        get(_target, property: string) {
          if (property === 'onDebugLcuEvent') return subscribeLcuEvents
          if (property === 'then' || property === 'toJSON') return undefined
          if (!namespace && NESTED_NAMESPACES.includes(property)) return buildProxy(property)
          const method = namespace ? `${namespace}.${property}` : property
          return async (...args: unknown[]) => invoke(await resolveChannel(method, namespace), args)
        }
      }
    )
  const proxy = buildProxy()
  ;(window as unknown as { api: unknown }).api = proxy
  console.info('[browser-bridge] 未检测到 preload，已启用 fetch shim →', BRIDGE_URL)
  return true
}
