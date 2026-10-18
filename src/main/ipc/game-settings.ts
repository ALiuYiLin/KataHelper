/**
 * 游戏设置快照的 IPC 注册（13 个 handler）。
 *
 * 从 `main/index.ts` 抽出来；实现仍在 `main/game-settings/*`，这里只做
 * 「渲染层调用 → 主进程实现」的接线与参数兜底。
 */
import { ipcMain } from 'electron'
import {
  applySnapshot,
  createSnapshot,
  exportSnapshot,
  gameSettingsStatus,
  importSnapshot,
  inspectSnapshotSource,
  listSnapshots,
  previewDiff,
  readSnapshot,
  removeSnapshot,
  snapshotSummary
} from '../utils/gameSettings'

export function registerGameSettingsIpc(): void {
  ipcMain.handle('gameSettings:status', () => gameSettingsStatus())
  ipcMain.handle('gameSettings:list', () => listSnapshots())
  ipcMain.handle('gameSettings:create', (_event, input: { label: string; scope?: unknown }) =>
    createSnapshot({
      label: input.label,
      kind: 'manual',
      scope: (input.scope ?? undefined) as never
    })
  )
  ipcMain.handle('gameSettings:read', (_event, id: string) => readSnapshot(id))
  ipcMain.handle('gameSettings:remove', (_event, id: string) => removeSnapshot(id))
  ipcMain.handle('gameSettings:preview', (_event, id: string) => previewDiff(id))
  ipcMain.handle('gameSettings:apply', (_event, id: string, options) =>
    applySnapshot(id, options ?? {})
  )
  ipcMain.handle('gameSettings:summary', (_event, id: string) => snapshotSummary(id))
  ipcMain.handle('gameSettings:export', (_event, id: string, mode: 'file' | 'code' | 'json') =>
    exportSnapshot(id, mode)
  )
  ipcMain.handle('gameSettings:inspect', (_event, source) => inspectSnapshotSource(source))
  ipcMain.handle('gameSettings:import', (_event, input) => importSnapshot(input))
  ipcMain.handle('gameSettings:pickFile', async () => {
    const { dialog } = await import('electron')
    const result = await dialog.showOpenDialog({
      title: '选择快照文件',
      properties: ['openFile'],
      filters: [{ name: '游戏设置快照', extensions: ['kata-snapshot', 'json'] }]
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle('gameSettings:copy', (_event, text: string) => {
    const { clipboard } = require('electron') as typeof import('electron')
    clipboard.writeText(text)
    return true
  })
}
