/**
 * 应用快照 / 状态 / 差异预览。
 *
 * 从 `main/utils/gameSettings.ts` 拆出来的第二层（原「应用」区 174 行）。
 * 应用流程：读快照 → 检查当前游戏阶段 → GET 当前设置 → 只挑差异项 PATCH → POST save → 回读校验。
 */
import type { ApplyReport, GameSettingsStatus } from '../contract.js'
import { lcuClient, resolveConfigDir } from './base.js'
import { createSnapshot, readSnapshot } from './snapshot.js'

/** 值归一化：`1` vs `1.0000`、`[ ]` / `null` / `<Unbound>`、修饰键空格 */
export function normalizeValue(value: string | null | undefined): string {
  if (value === null || value === undefined) return ''
  const trimmed = value.trim().replace(/\]\s+\[/g, '][')
  if (trimmed === '' || trimmed === '[ ]' || trimmed === 'null' || trimmed === '[<Unbound>]') {
    return '<unbound>'
  }
  const asNumber = Number(trimmed)
  if (Number.isFinite(asNumber) && trimmed !== '') return String(asNumber)
  return trimmed
}

function valuesEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  return normalizeValue(a) === normalizeValue(b)
}

/** 只取出「与现状不同」的键，减少写入量 */
function diffOnly(
  live: Record<string, Record<string, unknown>> | undefined,
  wanted: Record<string, Record<string, string>>
): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {}
  for (const [section, kv] of Object.entries(wanted)) {
    for (const [key, value] of Object.entries(kv)) {
      const current = live?.[section]?.[key]
      if (valuesEqual(current == null ? undefined : String(current), value)) continue
      out[section] = out[section] ?? {}
      out[section][key] = value
    }
  }
  return out
}

export async function applySnapshot(
  id: string,
  options: { saveRestorePoint?: boolean } = {}
): Promise<ApplyReport> {
  const started = Date.now()
  const { payload } = await readSnapshot(id)

  const phaseResponse = await (await lcuClient()).client.get('/lol-gameflow/v1/gameflow-phase')
  const phase = phaseResponse.status === 200 ? String(phaseResponse.data) : 'Unknown'
  if (phase === 'InProgress') throw new Error('对局进行中，结束后再应用')

  // 应用前自动留还原点
  if (options.saveRestorePoint !== false) {
    await createSnapshot({ label: '还原点 · 应用前', kind: 'restore-point' }).catch(() => undefined)
  }

  const { client } = await lcuClient()
  const liveGame = await client.get('/lol-game-settings/v1/game-settings')
  const liveInput = await client.get('/lol-game-settings/v1/input-settings')
  const patchGame = diffOnly(
    liveGame.status === 200 ? liveGame.data : undefined,
    payload.gameSettings
  )
  const patchInput = diffOnly(
    liveInput.status === 200 ? liveInput.data : undefined,
    payload.inputSettings
  )

  const changed =
    Object.values(patchGame).reduce((sum, kv) => sum + Object.keys(kv).length, 0) +
    Object.values(patchInput).reduce((sum, kv) => sum + Object.keys(kv).length, 0)

  if (Object.keys(patchGame).length) {
    const response = await client.patch('/lol-game-settings/v1/game-settings', patchGame)
    if (response.status !== 200) throw new Error(`写入游戏设置失败（${response.status}）`)
  }
  if (Object.keys(patchInput).length) {
    const response = await client.patch('/lol-game-settings/v1/input-settings', patchInput)
    if (response.status !== 200) throw new Error(`写入按键设置失败（${response.status}）`)
  }
  // 落盘 + 同步服务端（无改动时客户端不会写盘，这也解释了「没变化就没 mtime」）
  await client.post('/lol-game-settings/v1/save')

  // 回读校验（内存态优先，其次磁盘）
  const afterGame = await client.get('/lol-game-settings/v1/game-settings')
  const afterInput = await client.get('/lol-game-settings/v1/input-settings')
  const rejected: ApplyReport['rejected'] = []
  const liveAfterGame = afterGame.status === 200 ? afterGame.data : {}
  const liveAfterInput = afterInput.status === 200 ? afterInput.data : {}

  for (const [section, kv] of Object.entries(payload.gameSettings)) {
    for (const [key, wanted] of Object.entries(kv)) {
      const got = liveAfterGame?.[section]?.[key]
      if (!valuesEqual(got == null ? undefined : String(got), wanted)) {
        rejected.push({ section, key, wanted, got: got == null ? null : String(got) })
      }
    }
  }
  for (const [section, kv] of Object.entries(payload.inputSettings)) {
    for (const [key, wanted] of Object.entries(kv)) {
      const got = liveAfterInput?.[section]?.[key]
      if (!valuesEqual(got == null ? undefined : String(got), wanted)) {
        rejected.push({ section, key, wanted, got: got == null ? null : String(got) })
      }
    }
  }

  return {
    ok: rejected.length === 0,
    changed,
    rejected,
    verified: {
      gameSettings: rejected.every((each) => !(each.section in payload.gameSettings)),
      inputSettings: rejected.every((each) => !(each.section in payload.inputSettings))
    },
    needsClientRestart: false,
    durationMs: Date.now() - started,
    message: rejected.length
      ? `${rejected.length} 项没能写入（客户端拒绝），其余已生效`
      : '全部写入成功'
  }
}

/* ------------------------------------------------------------- 状态 */

export async function gameSettingsStatus(): Promise<GameSettingsStatus> {
  const configDir = await resolveConfigDir()
  try {
    const { client } = await lcuClient()
    const me = await client.get('/lol-summoner/v1/current-summoner')
    const phase = await client.get('/lol-gameflow/v1/gameflow-phase')
    return {
      ready: true,
      phase: phase.status === 200 ? String(phase.data) : 'Unknown',
      configDir,
      account:
        me.status === 200 ? { gameName: me.data?.gameName, tagLine: me.data?.tagLine } : undefined
    }
  } catch (error) {
    return {
      ready: false,
      phase: 'Unknown',
      configDir,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

/** 预览差异（不写） */
export async function previewDiff(id: string): Promise<{
  count: number
  samples: Array<{ section: string; key: string; from: string | null; to: string }>
}> {
  const { payload } = await readSnapshot(id)
  const { client } = await lcuClient()
  const liveGame = await client.get('/lol-game-settings/v1/game-settings')
  const liveInput = await client.get('/lol-game-settings/v1/input-settings')
  const samples: Array<{ section: string; key: string; from: string | null; to: string }> = []
  let count = 0
  const collect = (
    live: Record<string, Record<string, unknown>> | undefined,
    wanted: Record<string, Record<string, string>>
  ): void => {
    for (const [section, kv] of Object.entries(wanted)) {
      for (const [key, to] of Object.entries(kv)) {
        const from = live?.[section]?.[key]
        if (valuesEqual(from == null ? undefined : String(from), to)) continue
        count += 1
        if (samples.length < 40) {
          samples.push({ section, key, from: from == null ? null : String(from), to })
        }
      }
    }
  }
  collect(liveGame.status === 200 ? liveGame.data : undefined, payload.gameSettings)
  collect(liveInput.status === 200 ? liveInput.data : undefined, payload.inputSettings)
  return { count, samples }
}
