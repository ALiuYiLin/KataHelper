/**
 * 主进程侧：所有包注册进同一个路由器。
 *
 * 设计要点：
 * - **只有两条 IPC 通道**（`kata:invoke` / `kata:manifest`），包多包少都不变；
 * - `handle()` 立刻校验「声明的方法」和「实现的方法」是否对齐，缺一个就启动期报错，
 *   而不是等用户在页面上点到才发现 undefined；
 * - 命名空间重复 = 直接抛错，避免两个包静默覆盖（`contextBridge` 就是会静默覆盖）。
 */
import { ipcMain } from 'electron'

import {
  KATA_INVOKE_CHANNEL,
  KATA_MANIFEST_CHANNEL,
  type KataInvokeResult,
  type KataManifest
} from '../contract.js'

export interface PackageMainContext {
  /** 注册一个命名空间。`methods` 与 `impl` 的键必须完全一致 */
  handle<T extends object>(ns: string, methods: readonly (keyof T & string)[], impl: T): void
  /** 所有包注册完之后调用一次：真正挂到 ipcMain 上 */
  attach(): void
  /** 已注册的清单（preload 桥 / 浏览器 shim / 探针共用） */
  manifest(): KataManifest
}

export function createMainContext(): PackageMainContext {
  const registry = new Map<string, Record<string, (...args: never[]) => Promise<unknown>>>()
  const declared = new Map<string, string[]>()
  let attached = false

  const manifest = (): KataManifest => ({
    namespaces: [...declared.keys()],
    methods: Object.fromEntries(declared)
  })

  return {
    handle(ns, methods, impl) {
      if (registry.has(ns)) {
        throw new Error(`[kata] 命名空间重复注册：${ns}`)
      }
      const record = impl as unknown as Record<string, unknown>
      const names = methods as readonly string[]
      for (const name of names) {
        if (typeof record[name] !== 'function') {
          throw new Error(`[kata] ${ns}.${name} 声明了但没有实现`)
        }
      }
      const extra = Object.keys(record).filter((key) => !names.includes(key))
      if (extra.length) {
        throw new Error(`[kata] ${ns} 实现了未声明的方法：${extra.join(', ')}`)
      }
      registry.set(ns, impl as unknown as Record<string, (...args: never[]) => Promise<unknown>>)
      declared.set(ns, [...names])
    },

    attach() {
      if (attached) return
      attached = true

      ipcMain.handle(
        KATA_INVOKE_CHANNEL,
        async (_event, ns: string, fn: string, ...args: unknown[]): Promise<KataInvokeResult> => {
          const impl = registry.get(ns)
          if (!impl) return { ok: false, error: `[kata] 未注册的命名空间：${ns}` }
          const method = impl[fn]
          if (typeof method !== 'function') {
            return { ok: false, error: `[kata] ${ns} 没有方法：${fn}` }
          }
          try {
            return { ok: true, data: await method(...(args as never[])) }
          } catch (error) {
            return { ok: false, error: error instanceof Error ? error.message : String(error) }
          }
        }
      )

      ipcMain.handle(KATA_MANIFEST_CHANNEL, () => manifest())
    },

    manifest
  }
}
