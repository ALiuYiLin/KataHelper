/**
 * 快照的创建 / 列出 / 读取 / 删除。
 *
 * 从 `main/utils/gameSettings.ts` 拆出来的第三层（原「存储 + 采集」区 149 行）。
 * 目录结构：`%APPDATA%/kata-helper/game-settings/<id>/{meta.json,settings.json}`。
 */
import { app } from 'electron'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  DEFAULT_SCOPE,
  PERSISTED_SECTIONS_GAME,
  PERSISTED_SECTIONS_INPUT,
  SNAPSHOT_FORMAT,
  countKeys,
  countSections,
  filterByScope,
  lcuClient,
  parseIni,
  pickSections,
  resolveConfigDir,
  type SnapshotMeta,
  type SnapshotPayload,
  type SnapshotScope
} from './base'

/* --------------------------------------------------------------- 存储 */

export function snapshotsRoot(): string {
  return join(app.getPath('userData'), 'game-settings')
}

export function snapshotDir(id: string): string {
  return join(snapshotsRoot(), id)
}

export function newId(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

async function sha256(file: string): Promise<string> {
  const buffer = await readFile(file)
  return createHash('sha256').update(buffer).digest('hex')
}

/* ------------------------------------------------------------- 采集 */

export async function createSnapshot(input: {
  label: string
  kind?: 'manual' | 'restore-point'
  scope?: SnapshotScope
}): Promise<SnapshotMeta> {
  const dir = await resolveConfigDir()
  if (!dir) throw new Error('找不到游戏配置目录（game.cfg / input.ini），请确认客户端已安装')

  const gameCfgText = await readFile(join(dir, 'game.cfg'), 'utf8').catch(() => '')
  const inputIniText = await readFile(join(dir, 'input.ini'), 'utf8').catch(() => '')
  const scope = input.scope ?? DEFAULT_SCOPE
  const full: SnapshotPayload = {
    gameSettings: pickSections(parseIni(gameCfgText), PERSISTED_SECTIONS_GAME),
    inputSettings: pickSections(parseIni(inputIniText), PERSISTED_SECTIONS_INPUT)
  }
  const payload = filterByScope(full, scope)

  // 账号 / 版本（拿不到不影响采集）
  let account: SnapshotMeta['sourceAccount']
  let clientVersion: string | undefined
  try {
    const { client } = await lcuClient()
    const me = await client.get('/lol-summoner/v1/current-summoner')
    if (me.status === 200) {
      account = {
        gameName: me.data?.gameName,
        tagLine: me.data?.tagLine,
        puuid: me.data?.puuid,
        summonerLevel: me.data?.summonerLevel
      }
    }
    const version = await client.get('/lol-patch/v1/game-version')
    if (version.status === 200) clientVersion = String(version.data)
  } catch {
    // 客户端没开也能存快照，只是没有账号信息
  }

  const files: SnapshotMeta['files'] = {}
  for (const name of ['game.cfg', 'input.ini']) {
    const full = join(dir, name)
    if (!existsSync(full)) continue
    const info = await stat(full)
    files[name] = { sha256: await sha256(full), size: info.size, mtime: info.mtimeMs }
  }

  const id = newId()
  const settingsJson = JSON.stringify(payload, null, 2)
  const meta: SnapshotMeta = {
    id,
    format: SNAPSHOT_FORMAT,
    label: input.label.trim() || '未命名快照',
    kind: input.kind ?? 'manual',
    createdAt: Date.now(),
    scope,
    bytes: Buffer.byteLength(settingsJson, 'utf8'),
    sourceAccount: account,
    clientVersion,
    counts: {
      gameSettings: Object.values(payload.gameSettings).reduce(
        (sum, kv) => sum + Object.keys(kv).length,
        0
      ),
      inputSettings: Object.values(payload.inputSettings).reduce(
        (sum, kv) => sum + Object.keys(kv).length,
        0
      ),
      sections: countSections(payload)
    },
    files,
    incomplete: countKeys(payload) === 0
  }
  if (meta.incomplete) throw new Error('没有读到任何设置（game.cfg 为空？）')

  // 原子写：先写临时目录再重命名，避免半成品
  await mkdir(snapshotsRoot(), { recursive: true })
  const tmp = join(snapshotsRoot(), `.tmp-${id}`)
  await rm(tmp, { recursive: true, force: true })
  await mkdir(tmp, { recursive: true })
  await writeFile(join(tmp, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
  await writeFile(join(tmp, 'settings.json'), settingsJson, 'utf8')
  await rename(tmp, snapshotDir(id))

  // 自动还原点最多保留 5 个
  if (meta.kind === 'restore-point') {
    const all = (await listSnapshots()).filter((each) => each.kind === 'restore-point')
    for (const stale of all.slice(5)) await removeSnapshot(stale.id)
  }
  return meta
}

export async function listSnapshots(): Promise<SnapshotMeta[]> {
  const root = snapshotsRoot()
  if (!existsSync(root)) return []
  const entries = await readdir(root, { withFileTypes: true })
  const metas: SnapshotMeta[] = []
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.tmp-')) continue
    const raw = await readFile(join(root, entry.name, 'meta.json'), 'utf8').catch(() => '')
    if (!raw) continue
    try {
      metas.push(JSON.parse(raw) as SnapshotMeta)
    } catch {
      // 坏文件跳过
    }
  }
  return metas.sort((a, b) => b.createdAt - a.createdAt)
}

export async function readSnapshot(
  id: string
): Promise<{ meta: SnapshotMeta; payload: SnapshotPayload }> {
  const dir = snapshotDir(id)
  const [metaRaw, payloadRaw] = await Promise.all([
    readFile(join(dir, 'meta.json'), 'utf8'),
    readFile(join(dir, 'settings.json'), 'utf8')
  ])
  return {
    meta: JSON.parse(metaRaw) as SnapshotMeta,
    payload: JSON.parse(payloadRaw) as SnapshotPayload
  }
}

export async function removeSnapshot(id: string): Promise<void> {
  await rm(snapshotDir(id), { recursive: true, force: true })
}
