import { definePreload } from '@10coding/kata-core/preload'

import {
  NS,
  type AutomationContract,
  type AutomationLogEntry,
  type AutomationSettings,
  type AutomationState,
  type RuleId
} from '../contract.js'

/** 暴露到 `window.automation`（7 个方法） */
export const preload = definePreload<AutomationContract>(NS, (call) => ({
  get: () => call<AutomationState>('get'),
  set: (patch: Partial<AutomationSettings>) =>
    call<{ settings: AutomationSettings; running: boolean }>('set', patch),
  toggleRule: (rule: RuleId, enabled: boolean) =>
    call<{ settings: AutomationSettings }>('toggleRule', rule, enabled),
  clearLogs: () => call<{ logs: AutomationLogEntry[] }>('clearLogs'),
  logs: () => call<AutomationLogEntry[]>('logs'),
  exportConfig: () => call<{ path: string; value: AutomationSettings }>('exportConfig'),
  importConfig: () =>
    call<{ ok: boolean; settings: AutomationSettings; error?: string }>('importConfig')
}))
