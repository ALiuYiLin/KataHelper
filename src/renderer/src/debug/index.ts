/**
 * 应用内调试面：`window.__KATA_DEBUG__`（**仅 dev**，生产构建里不会挂载）。
 *
 * 为什么要在应用里开一个口子：设计对差、回归验证都需要「读取真实页面」，
 * 如果每次都从外部 CDP 现写 DOM 选择器，就会像这轮改颜色一样漏项。
 * 这里让**探针**（probe）成为第一等公民：每个界面注册一个纯函数，
 * 返回 JSON 可序列化的快照（几何 / 计算色 / 文案），外部脚本只负责调用与对差。
 *
 * 参照 LeagueAkari 的 `window.akariManager` / `window.akariWindowType` 思路：
 * 把「应用内部状态」和「页面渲染结果」都暴露成稳定入口。
 *
 * 用法（dev 下任意窗口的 console）：
 *   __KATA_DEBUG__.list()                  // 有哪些探针
 *   __KATA_DEBUG__.probe('overview')       // 跑一个探针拿 JSON
 *   __KATA_DEBUG__.probeAll()              // 全部跑一遍
 *   __KATA_DEBUG__.windowType              // 'main' | 'overlay'
 *   __KATA_DEBUG__.route                   // 当前路由路径
 */
export type ProbeResult = Record<string, unknown>
export type ProbeFn = () => ProbeResult | Promise<ProbeResult>

export interface KataDebugApi {
  /** 当前窗口类型：主窗口 / 悬浮小窗 */
  readonly windowType: 'main' | 'overlay'
  /** 当前路由（小窗没有路由，返回 'overlay'） */
  readonly route: string
  /** 注册探针（同名覆盖，方便 HMR 反复注册） */
  registerProbe(name: string, fn: ProbeFn): void
  /** 已注册的探针名 */
  list(): string[]
  /** 跑单个探针 */
  probe(name: string): Promise<ProbeResult>
  /** 跑全部探针（某个探针抛错时该项变成 { error }） */
  probeAll(): Promise<Record<string, ProbeResult>>
  /** 便捷读取：元素的几何 + 计算样式（探针里高频使用） */
  rect(selector: string): Rect | null
  style(selector: string, props: string[]): Record<string, string> | null
  /** 自定义事件总线：页面想在探针前准备好状态（如展开某一局）可 await 它 */
  when(selector: string, timeout?: number): Promise<boolean>
  /** 主进程运行时信息（版本 / LCU / overlay / 镜像状态） */
  info(): Promise<Record<string, unknown>>
  /** 主进程状态转储（目录 / LCU / watch 列表） */
  dump(): Promise<Record<string, unknown>>
  /** 日志级别读写 */
  logLevel(level?: 'normal' | 'verbose'): Promise<{ logLevel: string }>
  /** LCU 状态镜像开关（轮询模式，见 main/ipc/debug.ts 注释） */
  lcuMirror(on: boolean): Promise<{ on: boolean; mode?: string }>
  /** 最近 N 条镜像事件 */
  recentEvents(limit?: number): Promise<unknown[]>
  /** 窗口控制：悬浮窗 show/hide/pin，或开关 DevTools */
  windowAction(
    action: 'show' | 'hide' | 'pin' | 'devtools',
    value?: boolean
  ): Promise<{ open?: boolean; pinned?: boolean; ok?: boolean }>
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

const probes = new Map<string, ProbeFn>()

/** 四舍五入到 0.1，避免 18.1875 这种噪声进对差报告 */
function round(value: number): number {
  return Math.round(value * 10) / 10
}

function rectOf(element: Element | null): Rect | null {
  if (!element) return null
  const box = element.getBoundingClientRect()
  return {
    x: round(box.x),
    y: round(box.y),
    width: round(box.width),
    height: round(box.height)
  }
}

function createApi(): KataDebugApi {
  const isOverlay = new URLSearchParams(window.location.search).get('overlay') === '1'
  return {
    windowType: isOverlay ? 'overlay' : 'main',
    get route() {
      if (isOverlay) return 'overlay'
      return window.location.pathname
    },
    registerProbe(name, fn) {
      probes.set(name, fn)
    },
    list() {
      return [...probes.keys()].sort()
    },
    async probe(name) {
      const fn = probes.get(name)
      if (!fn) throw new Error(`没有名为「${name}」的探针，现有：${[...probes.keys()].join(', ')}`)
      return await fn()
    },
    async probeAll() {
      const out: Record<string, ProbeResult> = {}
      for (const [name, fn] of probes) {
        try {
          out[name] = await fn()
        } catch (error) {
          out[name] = { error: error instanceof Error ? error.message : String(error) }
        }
      }
      return out
    },
    rect(selector) {
      return rectOf(document.querySelector(selector))
    },
    style(selector, props) {
      const element = document.querySelector(selector)
      if (!element) return null
      const computed = getComputedStyle(element)
      const out: Record<string, string> = {}
      for (const prop of props) out[prop] = computed.getPropertyValue(prop)
      return out
    },
    async info() {
      return (await window.api.debugInfo()) as Record<string, unknown>
    },
    async dump() {
      return (await window.api.debugDump()) as Record<string, unknown>
    },
    async logLevel(level) {
      return await window.api.debugLogLevel(level)
    },
    async lcuMirror(on) {
      return await window.api.debugLcuEvents(on)
    },
    async recentEvents(limit) {
      return await window.api.debugLcuEventsRecent(limit)
    },
    async windowAction(action, value) {
      return await window.api.debugWindow(action, value)
    },
    async when(selector, timeout = 15000) {
      const started = Date.now()
      while (Date.now() - started < timeout) {
        if (document.querySelector(selector)) return true
        await new Promise((r) => setTimeout(r, 200))
      }
      return false
    }
  }
}

declare global {
  interface Window {
    __KATA_DEBUG__?: KataDebugApi
  }
}

/** 挂载调试面（只在 dev 调用） */
export function installDebugApi(): void {
  if (window.__KATA_DEBUG__) return
  window.__KATA_DEBUG__ = createApi()
}
