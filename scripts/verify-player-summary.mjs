/**
 * 用**真实对局数据**验证 `summarizePlayer`（玩家卡的数据层）。
 *
 * 为什么这么测：富卡片只在对局助手（选人阶段）出现，排队不是随时能做，
 * 所以把汇总逻辑抽成纯函数，这里拿真实 SGP 对局直接喂它，断言数字自洽。
 *
 * 流程：esbuild 把 summarizePlayer 打成一个 CJS → 在 electron 里跑（需要 net.fetch 拉 SGP）
 * → 用真实 20 局算一遍 → 打印 + 自检。
 *
 * 用法：node scripts/verify-player-summary.mjs
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const ESBUILD = path.join(
  ROOT,
  'node_modules/.pnpm/@esbuild+win32-x64@0.25.12/node_modules/@esbuild/win32-x64/esbuild.exe'
)

/* 1) 打包：summarizePlayer + SGP 模块 + LCU 凭证发现 */
const entry = path.join(ROOT, 'scripts/.tmp-summary-entry.ts')
fs.writeFileSync(
  entry,
  `export { summarizePlayer } from '../src/renderer/src/views/game/playerSummary'
export { sgpRequest } from '../src/main/utils/sgp'
export { sgpGamesToLcu } from '../src/renderer/src/utils/sgp-game'
`,
  'utf8'
)

const bundle = path.join(ROOT, 'scripts/.tmp-summary-bundle.cjs')
execFileSync(
  ESBUILD,
  [
    entry,
    '--bundle',
    '--platform=node',
    '--format=cjs',
    '--external:electron',
    '--alias:@renderer=' + path.join(ROOT, 'src/renderer/src'),
    '--outfile=' + bundle
  ],
  { stdio: 'inherit' }
)

/* 2) electron harness */
const harness = path.join(ROOT, 'scripts/.tmp-summary-harness.cjs')
fs.writeFileSync(
  harness,
  `const { app } = require('electron')
const fs = require('fs')
const path = require('path')
const mod = require(${JSON.stringify(bundle)})

const INSTALL = 'E:\\\\WeGameApps\\\\英雄联盟'

function readCreds() {
  const dir = path.join(INSTALL, 'LeagueClient')
  const logs = fs.readdirSync(dir).filter((f) => /_LeagueClientUx\\.log$/.test(f))
  const newest = logs.map((f) => ({ f, m: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.m - a.m)[0].f
  const text = fs.readFileSync(path.join(dir, newest), 'utf8')
  return {
    appPort: /--app-port=["']?(\\d+)/.exec(text)[1],
    remotingAuthToken: /--remoting-auth-token=["']?([^\\s"']+)/.exec(text)[1]
  }
}

app.whenReady().then(async () => {
  const creds = readCreds()
  // 用自己的 puuid：从 LCU 拿
  const axios = require('axios')
  const https = require('https')
  const agent = new https.Agent({ rejectUnauthorized: false })
  const me = await axios.get('https://127.0.0.1:' + creds.appPort + '/lol-summoner/v1/current-summoner', {
    auth: { username: 'riot', password: creds.remotingAuthToken },
    httpsAgent: agent
  })
  const puuid = me.data.puuid

  const result = await mod.sgpRequest({
    appPort: creds.appPort,
    remotingAuthToken: creds.remotingAuthToken,
    platformId: 'HN1',
    tokenType: 'entitlements',
    path: '/match-history-query/v1/products/lol/player/' + puuid + '/SUMMARY',
    query: { startIndex: 0, count: 20 }
  })
  if (result.status !== 200) {
    console.log(JSON.stringify({ ok: false, status: result.status, error: result.error }))
    app.exit(1)
    return
  }
  const games = mod.sgpGamesToLcu(result.data.games)
  const summary = mod.summarizePlayer(games, puuid)

  // 自检：场次 / 胜负数 / 胜率 / 最近 5 局 / 英雄池 累加
  const checks = []
  checks.push(['有对局数据', games.length > 0])
  checks.push(['统计场次 = 解析出的对局数', summary.games === games.length])
  checks.push(['胜+负 = 场次', summary.wins + summary.losses === summary.games])
  checks.push(['胜率 0~100', summary.winRate >= 0 && summary.winRate <= 100])
  checks.push(['最近 5 局不超过 5 条', summary.recent.length <= 5])
  checks.push(['英雄池场次合计 = 场次', summary.championPool.reduce((s, c) => s + c.games, 0) === summary.games])
  checks.push(['Akari 在 0~17', summary.akari >= 0 && summary.akari <= 17])
  checks.push(['KDA 有限数字', Number.isFinite(summary.kda) && summary.kda >= 0])
  checks.push(['连胜绝对值不超过 5', Math.abs(summary.streak) <= 5])

  console.log(JSON.stringify({
    ok: checks.every(([, pass]) => pass),
    puuid: puuid.slice(0, 8) + '…',
    games: games.length,
    summary,
    championPoolTop3: summary.championPool.slice(0, 3),
    checks
  }, null, 2))
  app.exit(checks.every(([, pass]) => pass) ? 0 : 2)
})

setTimeout(() => { console.log('超时'); app.exit(3) }, 90000)
`,
  'utf8'
)

/* 3) 跑 */
const electron = path.join(ROOT, 'node_modules/electron/dist/electron.exe')
const output = execFileSync(electron, [harness], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const cleaned = output
  .split('\n')
  .filter((line) => !/ERROR:CONSOLE|DevTools|NODE_TLS|Autofill|^\\s*$/.test(line))
  .join('\n')
console.log(cleaned)

/* 4) 清理临时文件 */
for (const file of [entry, bundle, harness]) fs.rmSync(file, { force: true })
