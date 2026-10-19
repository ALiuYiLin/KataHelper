/**
 * 主进程实现。
 *
 * 刻意**不 import 'electron'**：平台能力（版本号、userData 路径、清 session 缓存）
 * 全部由 app 注入。好处是这个文件可以在纯 node 里跑单测，
 * 也逼着"应用知识"留在 `src/main/`，包里只有逻辑。
 */
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

import type { PackageMainContext } from '@10coding/kata-core/main'

import { METHODS, NS, type AppInfoContract, type CacheStats } from '../contract.js'

/** 与 `src/main/ipc/app.ts` 的 `app:cacheStats` 保持同一份口径 */
const CACHE_DIRS = ['Cache', 'Code Cache', 'GPUCache', 'DawnCache', 'blob_storage', 'emblems']

export interface AppInfoDeps {
  /** `app.getVersion()` */
  version(): string
  /** `app.getPath('userData')` */
  userDataPath(): string
  /** 清 Chromium 缓存 + 段位徽章缓存（由 app 注入，包里不碰 electron） */
  clearCache(): Promise<boolean>
}

async function dirSize(dir: string): Promise<number> {
  let total = 0
  try {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        total += await dirSize(full)
      } else {
        total += (await stat(full)).size
      }
    }
  } catch {
    // 目录不存在就跳过
  }
  return total
}

export function registerAppInfo(ctx: PackageMainContext, deps: AppInfoDeps): void {
  ctx.handle<AppInfoContract>(NS, METHODS, {
    version: async () => deps.version(),

    cacheStats: async (): Promise<CacheStats> => {
      const root = deps.userDataPath()
      let bytes = 0
      for (const name of CACHE_DIRS) {
        bytes += await dirSize(join(root, name))
      }
      return { bytes, path: root }
    },

    clearCache: () => deps.clearCache()
  })
}
