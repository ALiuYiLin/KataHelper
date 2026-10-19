/**
 * 包化 IPC 的统一契约。
 *
 * 三个进程侧（main / preload / renderer）都只依赖这一个文件里的字符串和类型，
 * 所以「新增一个方法」不会出现两处名字写歪的可能。
 */

/** 主进程真正注册的 IPC 通道（**只有这两个，永远不再增加**） */
export const KATA_INVOKE_CHANNEL = 'kata:invoke'
export const KATA_MANIFEST_CHANNEL = 'kata:manifest'

/** 主进程侧的清单，给浏览器 shim / 调试探针用 */
export interface KataManifest {
  /** 已注册的命名空间（= 已接入的包） */
  namespaces: string[]
  /** 每个命名空间暴露的方法名 */
  methods: Record<string, string[]>
}

/** `kata:invoke` 的统一返回信封 */
export type KataInvokeResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
