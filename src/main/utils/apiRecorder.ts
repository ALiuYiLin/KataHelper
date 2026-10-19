/**
 * API 录制 / 回放（**仅 dev**）。
 *
 * ## 为什么拦在 IPC 这一层
 * 应用里所有真实数据最终都从 `ipcMain.handle` 出去（40 条旧通道 + `kata:invoke` 一个包化入口）。
 * 在这一层录制：
 * - 一个拦截点覆盖全部通道，不用改 LCU / SGP / 101 的每个客户端
 * - 录下来的正是**页面真正消费的东西**，回放时页面能直接渲染
 * - 回放不需要 LCU/SGP 凭据，接口挂了也能继续调界面
 *
 * ## 用法
 * ```bash
 * pnpm run dev                 # dev 下默认录制 → fixtures/YYYY-MM-DD.jsonl
 * KATA_RECORD=0 pnpm run dev   # 关掉录制
 * KATA_MOCK=1 pnpm run dev     # 回放 fixtures/（未命中的通道回退真实请求并警告）
 * ```
 *
 * ## 脱敏
 * 录制内容会落到仓库目录（`fixtures/`），所以 LCU token / SGP token / 密码这类字段
 * 一律替换成 `<redacted>`；`127.0.0.1:<port>` 也归一化成 `<port>` —— 端口每次启动都变，
 * 不归一化的话回放永远匹配不上。
 */
import { createHash } from 'node:crypto'
import { appendFile, mkdir, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

import { app, ipcMain } from 'electron'

/** 值需要打码的键（大小写不敏感） */
const SENSITIVE_KEY = /token|password|authorization|cookie|secret/i

/** 参与匹配时必须忽略的键：端口 / token 每次会话都变 */
const VOLATILE_KEYS = new Set(['appPort', 'remotingAuthToken', 'port', 'authorization', 'auth'])

const PORT_PATTERN = /127\.0\.0\.1:\d+/g

const REDACTED = '<redacted>'
const PORT_PLACEHOLDER = '127.0.0.1:<port>'

export type IpcRecorderMode = 'off' | 'record' | 'mock'

interface FixtureEntry {
  ch: string
  key: string
  args: unknown[]
  result: unknown
  at: number
  ms: number
}

/* ------------------------------------------------------------ 归一化 */

/** 深拷贝 + 打码 + 端口归一化（存储与 key 都用这同一份，保证可比） */
function sanitize(value: unknown, dropVolatile: boolean): unknown {
  if (typeof value === 'string') return value.replace(PORT_PATTERN, PORT_PLACEHOLDER)
  if (Array.isArray(value)) return value.map((item) => sanitize(item, dropVolatile))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (dropVolatile && VOLATILE_KEYS.has(key)) continue
      if (SENSITIVE_KEY.test(key)) {
        out[key] = REDACTED
        continue
      }
      out[key] = sanitize(inner, dropVolatile)
    }
    return out
  }
  // number / boolean / null / undefined
  return value === undefined ? null : value
}

/** 稳定序列化：键排序，数组保持顺序（数组顺序影响语义，不能排） */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

/** 匹配键：通道 + 去掉易变字段后的参数 */
function keyOf(channel: string, args: unknown[]): string {
  const normalized = sanitize(args, true)
  return createHash('sha1')
    .update(`${channel}|${stableStringify(normalized)}`)
    .digest('hex')
}

/* -------------------------------------------------------------- 存储 */

function fixturesDir(): string {
  return join(app.getAppPath(), 'fixtures')
}

function todayFile(): string {
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  return join(
    fixturesDir(),
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.jsonl`
  )
}

/* -------------------------------------------------------------- 状态 */

let mode: IpcRecorderMode = 'off'
let installed = false
const index = new Map<string, FixtureEntry>()
const stats = { recorded: 0, deduped: 0, hits: 0, misses: 0 }
let writeChain: Promise<void> = Promise.resolve()

async function loadFixtures(): Promise<void> {
  try {
    const dir = fixturesDir()
    const files = (await readdir(dir)).filter((name) => name.endsWith('.jsonl')).sort()
    for (const file of files) {
      const text = await readFile(join(dir, file), 'utf8')
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue
        try {
          const entry = JSON.parse(line) as FixtureEntry
          if (entry?.ch && entry.key) index.set(`${entry.ch}|${entry.key}`, entry)
        } catch {
          // 半行/坏行跳过
        }
      }
    }
    console.log(`[api-mock] 已加载 ${index.size} 条 fixture（来自 ${files.length} 个文件）`)
  } catch {
    console.log('[api-mock] 没有 fixtures/ 目录，全部走真实请求')
  }
}

let ready: Promise<void> = Promise.resolve()

function append(channel: string, args: unknown[], result: unknown, ms: number): void {
  const key = keyOf(channel, args)
  const entry: FixtureEntry = {
    ch: channel,
    key,
    args: sanitize(args, false) as unknown[],
    result: sanitize(result, false),
    at: Date.now(),
    ms
  }
  stats.recorded += 1

  const id = `${channel}|${key}`
  const existing = index.get(id)
  index.set(id, entry)

  /*
   * 同一个 (通道 + 参数) 只要结果没变就**不重复落盘**：
   * 轮询（gameflow 1s 一次）和列表页预取会把同一个 key 打几十遍，
   * 不去重的话一天就能写出几百 MB 的重复内容。
   */
  if (existing && stableStringify(existing.result) === stableStringify(entry.result)) {
    stats.deduped += 1
    return
  }

  const line = `${JSON.stringify(entry)}\n`
  writeChain = writeChain
    .then(async () => {
      await mkdir(fixturesDir(), { recursive: true })
      await appendFile(todayFile(), line, 'utf8')
    })
    .catch((error) => {
      console.warn('[api-record] 写盘失败:', error instanceof Error ? error.message : error)
    })
}

async function lookup(channel: string, args: unknown[]): Promise<FixtureEntry | undefined> {
  await ready
  return index.get(`${channel}|${keyOf(channel, args)}`)
}

/* -------------------------------------------------------------- 安装 */

/**
 * 必须在**业务 handler 注册之前**调用，且要在 `captureIpcHandlers()` **之后**
 * （devBridge 记录的是最终被调用的那个函数，顺序反了浏览器调试就不走录制）。
 */
export function installApiRecorder(): IpcRecorderMode {
  if (installed) return mode
  installed = true

  const wantMock = process.env.KATA_MOCK === '1'
  const wantRecord = process.env.KATA_RECORD !== '0'
  if (app.isPackaged) {
    mode = 'off'
    return mode
  }
  mode = wantMock ? 'mock' : wantRecord ? 'record' : 'off'
  if (mode === 'off') return mode

  if (mode === 'mock') ready = loadFixtures()

  const original = ipcMain.handle.bind(ipcMain)
  ipcMain.handle = ((channel: string, listener: (...args: never[]) => unknown) => {
    const wrapped = async (event: unknown, ...args: unknown[]): Promise<unknown> => {
      if (mode === 'mock') {
        const hit = await lookup(channel, args)
        if (hit) {
          stats.hits += 1
          return hit.result
        }
        stats.misses += 1
        console.warn(`[api-mock] 未命中，回退真实请求：${channel}`)
      }

      const started = Date.now()
      const result = await (listener as (...a: unknown[]) => unknown)(event, ...args)
      if (mode === 'record') append(channel, args, result, Date.now() - started)
      return result
    }
    return original(channel, wrapped as never)
  }) as typeof ipcMain.handle

  console.log(`[api-record] 模式=${mode} · 目录=${fixturesDir()}`)
  return mode
}

export function recorderStats(): typeof stats & { mode: IpcRecorderMode; fixtures: number } {
  return { ...stats, mode, fixtures: index.size }
}
