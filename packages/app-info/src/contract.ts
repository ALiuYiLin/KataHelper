/**
 * 命名空间 + 方法表 + 参数/返回类型，**三处共用这一份**：
 * `main/index.ts` 实现它，`preload/index.ts` 暴露它，`renderer/index.ts` 消费它。
 */
export const NS = 'appInfo'

export interface CacheStats {
  /** 缓存目录占用（字节） */
  bytes: number
  /** 缓存根目录（userData） */
  path: string
}

export interface AppInfoContract {
  version(): Promise<string>
  cacheStats(): Promise<CacheStats>
  clearCache(): Promise<boolean>
}

/** 方法表：main 注册用它，preload 校验用它，manifest 回给它 */
export const METHODS = ['version', 'cacheStats', 'clearCache'] as const
