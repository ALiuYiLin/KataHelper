/**
 * 自动化规则包的契约：规则 id / 配置 / 日志 / 7 个方法。
 *
 * main / preload / renderer 三边共用这一份。
 */

export const NS = 'automation'

/* ------------------------------------------------------------------ 规则 */

export type RuleId =
  | 'autoAccept'
  | 'autoBan'
  | 'autoPick'
  | 'autoRunes'
  | 'autoSwap'
  | 'autoHonor'
  | 'autoChat'
  | 'autoQuitClient'

/** 8 条规则的定义（顺序对齐设计稿 m7MIwd） */
export const RULE_IDS: RuleId[] = [
  'autoAccept',
  'autoBan',
  'autoPick',
  'autoRunes',
  'autoSwap',
  'autoHonor',
  'autoChat',
  'autoQuitClient'
]

export const RULE_TITLES: Record<RuleId, string> = {
  autoAccept: '自动接受对局',
  autoBan: '自动禁用英雄',
  autoPick: '自动选择英雄',
  autoRunes: '自动导入符文',
  autoSwap: '自动交换位置',
  autoHonor: '对局结束自动点赞',
  autoChat: '自动发送游戏内文案',
  autoQuitClient: '自动关闭客户端'
}

/** 真正接入了的规则（其余在界面上标「未接入」，不假装能开） */
export const IMPLEMENTED_RULES: RuleId[] = [
  'autoAccept',
  'autoBan',
  'autoPick',
  'autoRunes',
  'autoHonor',
  'autoChat'
]

export interface RuleConfig {
  enabled: boolean
  /** 每条规则自己的参数（延迟秒数、优先级列表、文案…），键名见各规则实现 */
  params: Record<string, string | number | boolean | string[]>
}

export interface AutomationSettings {
  /** 总开关 */
  master: boolean
  rules: Record<RuleId, RuleConfig>
}

/** 日志一条 */
export interface AutomationLogEntry {
  at: number
  rule: RuleId | 'engine'
  /** 人话描述，直接显示在「运行日志」卡片里 */
  text: string
  tone: 'win' | 'loss' | 'muted'
}

/** `get()` 一次返回的全部状态 */
export interface AutomationState {
  settings: AutomationSettings
  logs: AutomationLogEntry[]
  running: boolean
  implemented: RuleId[]
  titles: Record<RuleId, string>
}

/* -------------------------------------------------------------- 方法表 */

export interface AutomationContract {
  get(): Promise<AutomationState>
  set(patch: Partial<AutomationSettings>): Promise<{
    settings: AutomationSettings
    running: boolean
  }>
  toggleRule(rule: RuleId, enabled: boolean): Promise<{ settings: AutomationSettings }>
  clearLogs(): Promise<{ logs: AutomationLogEntry[] }>
  logs(): Promise<AutomationLogEntry[]>
  /** 固定写到 `userData/automation-export.json`，不弹系统对话框 */
  exportConfig(): Promise<{ path: string; value: AutomationSettings }>
  importConfig(): Promise<{ ok: boolean; settings: AutomationSettings; error?: string }>
}

export const METHODS = [
  'get',
  'set',
  'toggleRule',
  'clearLogs',
  'logs',
  'exportConfig',
  'importConfig'
] as const
