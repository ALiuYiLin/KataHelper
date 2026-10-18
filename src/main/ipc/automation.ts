/**
 * 自动化引擎的 IPC 注册（7 个 handler）+ DEV 调试开关。
 *
 * 从 `main/index.ts` 抽出来；引擎启动/停止跟着「总开关」走，所以
 * `automation:set` / `automation:import` 里都要重新 start/stop。
 */
import { ipcMain } from 'electron'
import {
  RULE_TITLES,
  clearLogs,
  exportAutomation,
  importAutomation,
  loadAutomation,
  readLogs,
  saveAutomation,
  setRuleEnabled,
  type AutomationSettings,
  type RuleId
} from '../utils/automation'
import {
  isAutomationEngineRunning,
  startAutomationEngine,
  stopAutomationEngine
} from '../utils/automationEngine'

export function registerAutomationIpc(): void {
  ipcMain.handle('automation:get', () => ({
    settings: loadAutomation(),
    logs: readLogs(20),
    running: isAutomationEngineRunning(),
    /** 哪些规则真的接入了（其余在界面上会标「未接入」，不假装能开） */
    implemented: ['autoAccept', 'autoBan', 'autoPick', 'autoRunes', 'autoHonor', 'autoChat'],
    titles: RULE_TITLES
  }))

  ipcMain.handle('automation:set', (_event, patch: Partial<AutomationSettings>) => {
    const saved = saveAutomation(patch ?? {})
    if (saved.master) startAutomationEngine()
    else stopAutomationEngine()
    return { settings: saved, running: isAutomationEngineRunning() }
  })

  ipcMain.handle('automation:toggleRule', (_event, rule: RuleId, enabled: boolean) => {
    const saved = setRuleEnabled(rule, enabled)
    return { settings: saved }
  })

  ipcMain.handle('automation:clearLogs', () => {
    clearLogs()
    return { logs: readLogs(20) }
  })

  ipcMain.handle('automation:logs', () => readLogs(20))

  /**
   * DEV 调试开关（只读环境变量，不改任何行为）：KATA_DEV_PREVIEW=1 时
   * 战绩列表会出现「用这局数据看对局助手」，对局助手页会用一个真实对局造出选人会话。
   */
  ipcMain.handle('dev:flags', () => ({ preview: process.env.KATA_DEV_PREVIEW === '1' }))

  ipcMain.handle('automation:export', () => exportAutomation())
  ipcMain.handle('automation:import', () => {
    const result = importAutomation()
    if (result.settings.master) startAutomationEngine()
    else stopAutomationEngine()
    return result
  })
}
