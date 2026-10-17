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
  autoHonor: { enabled: true, params: { onlyGoodTeammates: true } },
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

/* ------------------------------------------------------------ 导出 / 导入 */
/*
 * 配置导入导出（设计稿 MasterCard 右上角的「导入配置」）。
 * 不走系统文件对话框：固定写到 `userData/automation-export.json`，
 * 这样没有原生弹窗、可脚本化、也能在运行日志里留下可核查的记录。
 */
export function exportPath(): string {
  return join(app.getPath('userData'), 'automation-export.json')
}

export function exportAutomation(): { path: string; value: AutomationSettings } {
  const value = loadAutomation()
  const path = exportPath()
  try {
    writeFileSync(path, JSON.stringify(value, null, 2), 'utf8')
    pushLog('engine', `已导出规则配置到 ${path}`, 'win')
  } catch (error) {
    pushLog('engine', `导出配置失败：${(error as Error).message}`, 'loss')
  }
  return { path, value }
}

export function importAutomation(): { ok: boolean; settings: AutomationSettings; error?: string } {
  const path = exportPath()
  try {
    const raw = readFileSync(path, 'utf8')
    const parsed = JSON.parse(raw) as Partial<AutomationSettings>
    if (!parsed || typeof parsed !== 'object' || !parsed.rules) {
      pushLog('engine', '导入配置失败：文件里没有 rules', 'loss')
      return { ok: false, settings: loadAutomation(), error: '文件里没有 rules' }
    }
    // 只接受已知规则 id，避免把脏数据写进状态
    const rules = { ...loadAutomation().rules }
    for (const id of RULE_IDS) {
      const incoming = parsed.rules[id]
      if (incoming && typeof incoming.enabled === 'boolean') {
        rules[id] = {
          enabled: incoming.enabled,
          params: (incoming.params as RuleConfig['params']) ?? rules[id].params
        }
      }
    }
    const settings = saveAutomation({ master: parsed.master ?? true, rules })
    pushLog('engine', `已从 ${path} 导入规则配置`, 'win')
    return { ok: true, settings }
  } catch (error) {
    const message = (error as Error).message
    pushLog('engine', `导入配置失败：${message}`, 'loss')
    return { ok: false, settings: loadAutomation(), error: message }
  }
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
