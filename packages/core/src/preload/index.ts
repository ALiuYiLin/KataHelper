/**
 * preload 侧：所有包的 preload 在**构建时**被 app 的 `src/preload/index.ts` import 进来，
 * Rollup 合并成**一个** `out/preload/index.js`。
 *
 * 这里做三件 `contextBridge` 本身不做的事：
 * 1. 命名空间查重（`exposeInMainWorld` 同名是静默覆盖）；
 * 2. 单包初始化失败只记错、不拖垮整窗（否则一个包抛错 → `window` 上什么都没有）；
 * 3. 暴露一份 `__kata.surface()` 清单，让"到底挂了几个包"变成可快照测试的数字。
 */
import { contextBridge, ipcRenderer } from 'electron'

import { KATA_INVOKE_CHANNEL, type KataInvokeResult } from '../contract.js'

/** 包里拿到的调用器：`call<string>('version')` → 主进程 `appInfo.version()` */
export type PackageCall = <T = unknown>(fn: string, ...args: unknown[]) => Promise<T>

export interface PreloadModule {
  ns: string
  build: (call: PackageCall) => Record<string, (...args: never[]) => Promise<unknown>>
}

/**
 * 声明一个包的 preload 表面。
 *
 * ```ts
 * export const preload = definePreload<AppInfoContract>('appInfo', (call) => ({
 *   version: () => call<string>('version')
 * }))
 * ```
 */
export function definePreload<T extends object>(
  ns: string,
  factory: (call: PackageCall) => T
): PreloadModule {
  return { ns, build: factory as unknown as PreloadModule['build'] }
}

export interface KataBridge {
  use(mod: PreloadModule): KataBridge
  /** 真正挂到 window 上（每个窗口调一次） */
  expose(): void
  surface(): string[]
  errors(): { ns: string; error: string }[]
}

export function createBridge(): KataBridge {
  const modules = new Map<string, Record<string, (...args: never[]) => Promise<unknown>>>()
  const failures: { ns: string; error: string }[] = []

  const bridge: KataBridge = {
    use(mod) {
      if (modules.has(mod.ns)) {
        failures.push({ ns: mod.ns, error: '命名空间重复，后一个被忽略' })
        return bridge
      }
      try {
        const call = (async (fn: string, ...args: unknown[]): Promise<unknown> => {
          const result = (await ipcRenderer.invoke(
            KATA_INVOKE_CHANNEL,
            mod.ns,
            fn,
            ...args
          )) as KataInvokeResult
          if (!result?.ok) {
            throw new Error(result?.error ?? `[kata] ${mod.ns}.${fn} 调用失败`)
          }
          return result.data
        }) as unknown as PackageCall

        modules.set(mod.ns, mod.build(call))
      } catch (error) {
        failures.push({ ns: mod.ns, error: error instanceof Error ? error.message : String(error) })
      }
      return bridge
    },

    expose() {
      for (const [ns, api] of modules) {
        contextBridge.exposeInMainWorld(ns, api)
      }
      contextBridge.exposeInMainWorld('__kata', {
        surface: () => [...modules.keys()],
        errors: () => [...failures]
      })
    },

    surface: () => [...modules.keys()],
    errors: () => [...failures]
  }

  return bridge
}
