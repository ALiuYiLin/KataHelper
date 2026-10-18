/** 游戏设置快照的类型定义（组件与组合式函数共用）。 */

export interface SnapshotMeta {
  id: string
  format?: number
  label: string
  kind: 'manual' | 'restore-point'
  createdAt: number
  scope?: Record<string, boolean>
  bytes?: number
  sourceAccount?: { gameName?: string; tagLine?: string }
  clientVersion?: string
  counts: { gameSettings: number; inputSettings: number; sections: number }
}

export interface DiffSample {
  section: string
  key: string
  from: string | null
  to: string
}

export interface ApplyReport {
  ok: boolean
  changed: number
  rejected: Array<{ section: string; key: string; wanted: string | null; got: string | null }>
  durationMs: number
  message?: string
}

export interface SnapshotStatus {
  ready: boolean
  phase: string
  configDir: string | null
  account?: { gameName?: string; tagLine?: string }
  error?: string
}

export interface ImportPreview {
  ok: boolean
  incompatible?: boolean
  fileVersion?: string
  currentVersion?: string
  error?: string
  token?: string
  meta?: {
    label: string
    account?: string
    settings: number
    keybinds: number
    bytes: number
    clientVersion?: string
  }
}

export interface SnapshotScope {
  keybinds: boolean
  video: boolean
  hud: boolean
  chat: boolean
}

export type ExportMode = 'file' | 'code' | 'json'
