import { app } from 'electron'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

/**
 * 自动化规则的配置 + 运行日志（主进程持有）。
 *
 * 为什么在主进程：规则要**在没有界面的时候也能工作**（最小化到托盘、窗口被隐藏），
 * 而且要操作 LCU、注册全局快捷键，这些都在主进程。
 *
 * 和 `store/settings.ts`（悬浮小窗那几项）的分工：
 * - 这里：自动化规则的开关 / 参数，以及规则触发的事件日志
 * - 那边：界面行为
 *
 * 设计稿 `m7MIwd` 的 8 条规则见 `RULE_IDS`，每条都有 `enabled` + 一段人话参数。
 */

export type RuleId =
  | 'autoAccept'
  | 'autoBan'
  | 'autoPick'
  | 'autoRunes'
  | 'autoSwap'
  | 'autoHonor'
  | 'autoChat'
  | 'autoQuitClient'

/** 8 条规则的定义（顺序对齐设计稿） */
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

const FILE_NAME = 'automation.json'
const DEFAULT_RULES: Record<RuleId, RuleConfig> = {
  autoAccept: { enabled: true, params: { delaySeconds: 0.5 } },
  autoBan: { enabled: true, params: { priority: ['亚托克斯', '卡莎', '亚索'] } },
  autoPick: { enabled: false, params: { first: '劫', backups: ['亚索', '阿狸'] } },
  autoRunes: { enabled: true, params: { delaySeconds: 0 } },
  autoSwap: { enabled: false, params: { onlySamePosition: true } },
  autoHonor: { enabled: false, params: { onlyGoodTeammates: true } },
  autoChat: { enabled: false, params: { messages: ['GLHF', 'GG'] } },
  autoQuitClient: { enabled: false, params: { delaySeconds: 30 } }
}

function filePath(): string {
  return join(app.getPath('userData'), FILE_NAME)
}

let current: AutomationSettings | null = null

export function loadAutomation(): AutomationSettings {
  if (current) return current
  try {
    const raw = readFileSync(filePath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<AutomationSettings>
    current = {
      master: parsed.master ?? true,
      rules: { ...DEFAULT_RULES, ...(parsed.rules ?? {}) }
    }
  } catch {
    current = { master: true, rules: DEFAULT_RULES }
  }
  return current
}

export function saveAutomation(patch: Partial<AutomationSettings>): AutomationSettings {
  current = { ...loadAutomation(), ...patch }
  try {
    writeFileSync(filePath(), JSON.stringify(current, null, 2), 'utf8')
  } catch {
    // 写盘失败不影响本次运行
  }
  return current
}

export function setRuleEnabled(rule: RuleId, enabled: boolean): AutomationSettings {
  const base = loadAutomation()
  return saveAutomation({
    rules: { ...base.rules, [rule]: { ...base.rules[rule], enabled } }
  })
}

/* ---------------------------------------------------------------- 运行日志 */

const LOG_LIMIT = 60
const logs: AutomationLogEntry[] = []

export function pushLog(
  rule: AutomationLogEntry['rule'],
  text: string,
  tone: AutomationLogEntry['tone'] = 'muted'
): void {
  logs.unshift({ at: Date.now(), rule, text, tone })
  if (logs.length > LOG_LIMIT) logs.length = LOG_LIMIT
}

export function readLogs(limit = 20): AutomationLogEntry[] {
  return logs.slice(0, limit)
}

export function clearLogs(): void {
  logs.length = 0
}
