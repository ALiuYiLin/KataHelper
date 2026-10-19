import type { PackageMainContext } from '@10coding/kata-core/main'

import {
  IMPLEMENTED_RULES,
  METHODS,
  NS,
  RULE_TITLES,
  type AutomationContract,
  type AutomationSettings,
  type AutomationState,
  type RuleId
} from '../contract.js'
import { isAutomationEngineRunning, startAutomationEngine, stopAutomationEngine } from './engine.js'
import { configureAutomation, type AutomationRuntime } from './runtime.js'
import {
  clearLogs,
  exportAutomation,
  importAutomation,
  loadAutomation,
  readLogs,
  saveAutomation,
  setRuleEnabled
} from './store.js'

export type { AutomationRuntime, RuneStrategy } from './runtime.js'
export type * from '../contract.js'

function state(): AutomationState {
  return {
    settings: loadAutomation(),
    logs: readLogs(20),
    running: isAutomationEngineRunning(),
    implemented: IMPLEMENTED_RULES,
    titles: RULE_TITLES
  }
}

/**
 * 注册自动化包的 7 个方法，并按「总开关」决定引擎是否随应用启动。
 *
 * 引擎跟着开关走：`set` / `importConfig` 里都要重新 start/stop —— 这是原来 IPC
 * 层里的行为，原样搬过来（否则关掉总开关后引擎还在跑）。
 */
export function registerAutomation(ctx: PackageMainContext, runtime: AutomationRuntime): void {
  configureAutomation(runtime)

  ctx.handle<AutomationContract>(NS, METHODS, {
    get: async () => state(),

    set: async (patch: Partial<AutomationSettings>) => {
      const saved = saveAutomation(patch ?? {})
      if (saved.master) startAutomationEngine()
      else stopAutomationEngine()
      return { settings: saved, running: isAutomationEngineRunning() }
    },

    toggleRule: async (rule: RuleId, enabled: boolean) => ({
      settings: setRuleEnabled(rule, enabled)
    }),

    clearLogs: async () => {
      clearLogs()
      return { logs: readLogs(20) }
    },

    logs: async () => readLogs(20),

    exportConfig: async () => exportAutomation(),

    importConfig: async () => {
      const result = importAutomation()
      if (result.settings.master) startAutomationEngine()
      else stopAutomationEngine()
      return result
    }
  })

  // 应用启动时：总开关开着就起引擎（原来写在 main/index.ts 的 whenReady 里）
  if (loadAutomation().master) startAutomationEngine()
}

export { isAutomationEngineRunning, startAutomationEngine, stopAutomationEngine }
