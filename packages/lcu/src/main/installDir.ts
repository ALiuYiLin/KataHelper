/**
 * 英雄联盟安装目录的候选列表：手动指定（`userData/lcu-path.json`）> 各盘常见位置。
 *
 * 从 `main/utils/lcu.ts` 拆出来（原来 L152..193）。
 */
import { existsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

import { deps } from './runtime.js'

const DRIVE_LETTERS = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

async function manualInstallDirs(): Promise<string[]> {
  try {
    const raw = await readFile(join(deps().userDataPath(), 'lcu-path.json'), 'utf8')
    const parsed = JSON.parse(raw) as { path?: string }
    const chosen = typeof parsed?.path === 'string' ? parsed.path : ''
    if (!chosen) return []
    return [chosen, join(chosen, '..')]
  } catch {
    // 没设过就忽略
    return []
  }
}

export async function candidateInstallDirs(): Promise<string[]> {
  const dirs: string[] = []
  dirs.push(...(await manualInstallDirs()))
  for (const letter of DRIVE_LETTERS) {
    const root = `${letter}:\\`
    if (!existsSync(root)) {
      continue
    }
    dirs.push(join(root, 'Riot Games', 'League of Legends'))
    dirs.push(join(root, 'Program Files', 'Riot Games', 'League of Legends'))
    const wegame = join(root, 'WeGameApps')
    if (existsSync(wegame)) {
      try {
        for (const entry of await readdir(wegame, { withFileTypes: true })) {
          if (entry.isDirectory()) {
            dirs.push(join(wegame, entry.name))
          }
        }
      } catch {
        // 目录不可读时忽略
      }
    }
  }
  return dirs
}
