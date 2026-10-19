import { definePreload } from '@10coding/kata-core/preload'

import { NS, type AppInfoContract, type CacheStats } from '../contract.js'

/**
 * 暴露到 `window.appInfo`。
 *
 * 注意这里**只允许出现函数**：`contextBridge` 遇到不可克隆的值会抛错，
 * 包级 preload 一旦抛错，合并后的那一个 preload 文件就整体失效。
 */
export const preload = definePreload<AppInfoContract>(NS, (call) => ({
  version: () => call<string>('version'),
  cacheStats: () => call<CacheStats>('cacheStats'),
  clearCache: () => call<boolean>('clearCache')
}))
