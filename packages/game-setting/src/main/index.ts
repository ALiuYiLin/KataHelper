import type { PackageMainContext } from '@10coding/kata-core/main'

import { METHODS, NS, type GameSettingContract } from '../contract.js'
import { applySnapshot, gameSettingsStatus, previewDiff } from './apply.js'
import { configureGameSettings, type GameSettingRuntime } from './base.js'
import { createSnapshot, listSnapshots, readSnapshot, removeSnapshot } from './snapshot.js'
import {
  exportSnapshot,
  importSnapshot,
  inspectSnapshotSource,
  snapshotSummary
} from './transfer.js'

export type { GameSettingRuntime } from './base.js'
export type * from '../contract.js'

/**
 * 注册游戏设置包的 13 个方法。
 *
 * `runtime` 是 app 注入的平台能力（userData / LCU 客户端 / 文件对话框 / 剪贴板）；
 * 包里不 import electron，所以这份实现可以在纯 node 里跑单测。
 */
export function registerGameSetting(ctx: PackageMainContext, runtime: GameSettingRuntime): void {
  configureGameSettings(runtime)

  ctx.handle<GameSettingContract>(NS, METHODS, {
    status: () => gameSettingsStatus(),
    list: () => listSnapshots(),
    create: (input) => createSnapshot({ label: input.label, kind: 'manual', scope: input.scope }),
    read: (id) => readSnapshot(id),
    remove: (id) => removeSnapshot(id),
    preview: (id) => previewDiff(id),
    apply: (id, options) => applySnapshot(id, options ?? {}),
    summary: (id) => snapshotSummary(id),
    exportSnapshot: (id, mode) => exportSnapshot(id, mode),
    inspect: (source) => inspectSnapshotSource(source),
    importSnapshot: (input) => importSnapshot(input),
    pickFile: () => runtime.pickFile(),
    copy: async (text) => runtime.copyText(text)
  })
}
