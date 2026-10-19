/**
 * 渲染层侧：把 preload 挂到 `window[ns]` 的方法表包成一个类型安全的对象。
 *
 * 为什么是 Proxy + 惰性解析而不是直接取引用：
 * 普通浏览器（无 preload）里 `window[ns]` 是 `browserBridge.ts` 在**首帧之后**
 * 异步装上的，模块 import 的那一刻它还不存在。惰性解析让 import 顺序不再敏感。
 */
export function createClient<T extends object>(ns: string): T {
  const resolve = async (): Promise<Record<string, (...args: never[]) => Promise<unknown>>> => {
    for (let i = 0; i < 300; i += 1) {
      const api = (window as unknown as Record<string, unknown>)[ns]
      if (api) return api as Record<string, (...args: never[]) => Promise<unknown>>
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    throw new Error(
      `[kata] window.${ns} 不存在：preload 没注册这个包，或浏览器里 shim 没装上（见 browserBridge.ts）`
    )
  }

  return new Proxy({} as T, {
    get(_target, property) {
      // Promise 探测会让 await 一个"对象"时立刻 resolve，必须显式排除
      if (property === 'then' || property === 'toJSON') return undefined
      return async (...args: never[]) => (await resolve())[String(property)](...(args as never[]))
    }
  })
}
