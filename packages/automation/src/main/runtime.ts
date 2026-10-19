/**
 * 宿主能力：这个包不 import electron，也不直接找 LCU / 101 数据。
 */

/** 101 推荐符文：只需要 runes 这一段 */
export interface RuneStrategy {
  runes?: { runes?: { perkIds?: number[] }[] }
}

export interface AutomationRuntime {
  /** `app.getPath('userData')` */
  userDataPath(): string
  /** LCU 凭据发现（10s TTL 的缓存由 app 侧负责），拿不到返回 null */
  credentials(): Promise<{ appPort: string; remotingAuthToken: string } | null>
  /** 国服 101 推荐（英雄 + 分路） */
  championStrategy(input: { championId: number; lane?: string }): Promise<RuneStrategy>
}

let runtime: AutomationRuntime | null = null

export function configureAutomation(next: AutomationRuntime): void {
  runtime = next
}

export function deps(): AutomationRuntime {
  if (!runtime) throw new Error('[automation] 未初始化：app 启动时要先调用 configureAutomation()')
  return runtime
}
