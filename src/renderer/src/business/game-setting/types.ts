/**
 * 游戏设置快照的类型（组件与组合式函数共用）。
 *
 * 类型真相在 `packages/game-setting/src/contract.ts`，这里只是转发，
 * 让组件的 `import type ... from './types'` 不用改。
 */
export type {
  ApplyReport,
  DiffSample,
  ExportMode,
  ExportResult,
  GameSettingsStatus,
  ImportPreview,
  SnapshotMeta,
  SnapshotPayload,
  SnapshotScope,
  SnapshotSummary
} from '@10coding/kata-game-setting/renderer'

/** 组件里用的别名（历史叫法） */
export type SnapshotStatus = import('@10coding/kata-game-setting/renderer').GameSettingsStatus
