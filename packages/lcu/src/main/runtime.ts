/**
 * 宿主能力：包里只用 `userDataPath()`（安装目录候选要读 `lcu-path.json`）
 * 和 `pickInstallDir()`（原生目录选择框），其余全是纯 node。
 */
export interface LcuRuntime {
  /** `app.getPath('userData')` */
  userDataPath(): string
  /** 打开「选择英雄联盟安装目录」对话框，取消返回 null */
  pickInstallDir(): Promise<string | null>
}

let runtime: LcuRuntime | null = null

export function configureLcu(next: LcuRuntime): void {
  runtime = next
}

export function deps(): LcuRuntime {
  if (!runtime) throw new Error('[lcu] 未初始化：app 启动时要先调用 configureLcu()')
  return runtime
}
