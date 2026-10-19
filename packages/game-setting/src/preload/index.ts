import { definePreload } from '@10coding/kata-core/preload'

import {
  NS,
  type ApplyReport,
  type DiffSample,
  type ExportMode,
  type ExportResult,
  type GameSettingContract,
  type GameSettingsStatus,
  type ImportPreview,
  type SnapshotMeta,
  type SnapshotPayload,
  type SnapshotSummary
} from '../contract.js'

/** 暴露到 `window.gameSetting`（13 个方法，和主进程一一对应） */
export const preload = definePreload<GameSettingContract>(NS, (call) => ({
  status: () => call<GameSettingsStatus>('status'),
  list: () => call<SnapshotMeta[]>('list'),
  create: (input) => call<SnapshotMeta>('create', input),
  read: (id) => call<{ meta: SnapshotMeta; payload: SnapshotPayload }>('read', id),
  remove: (id) => call<void>('remove', id),
  preview: (id) => call<{ count: number; samples: DiffSample[] }>('preview', id),
  apply: (id, options) => call<ApplyReport>('apply', id, options),
  summary: (id) => call<SnapshotSummary>('summary', id),
  exportSnapshot: (id, mode: ExportMode) => call<ExportResult>('exportSnapshot', id, mode),
  inspect: (source) => call<ImportPreview>('inspect', source),
  importSnapshot: (input) => call<SnapshotMeta>('importSnapshot', input),
  pickFile: () => call<string | null>('pickFile'),
  copy: (text) => call<boolean>('copy', text)
}))
