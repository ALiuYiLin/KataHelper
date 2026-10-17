/**
 * 验证标签系统（TAGS 设计稿）：用**真实 20 局**数据跑 `summarizePlayer` + `buildPlayerTags`，
 * 打印每个指标的取值和最终标签列表 —— 这样能看清哪些标签因为数据缺失（null）而不出。
 *
 * 用法：node scripts/verify-player-tags.mjs
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const ESBUILD = path.join(
  ROOT,
  'node_modules/.pnpm/@esbuild+win32-x64@0.25.12/node_modules/@esbuild/win32-x64/esbuild.exe'
)

const entry = path.join(ROOT, 'scripts/.tmp-tags-entry.ts')
fs.writeFileSync(
  entry,
  `export { summarizePlayer } from '../src/renderer/src/views/game/playerSummary'
export { buildPlayerTags, splitTags, softTagStyle } from '../src/renderer/src/views/game/playerTags'
export { sgpRequest } from '../src/main/utils/sgp'
export { sgpGamesToLcu } from '../src/renderer/src/utils/sgp-game'
`,
  'utf8'
)

const bundle = path.join(ROOT, 'scripts/.tmp-tags-bundle.cjs')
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

const harness = path.join(ROOT, 'scripts/.tmp-tags-harness.cjs')
fs.writeFileSync(
  harness,
  `const { app } = require('electron')
const fs = require('fs')
const path = require('path')
const axios = require('axios')
const https = require('https')
const mod = require(${JSON.stringify(bundle)})

const INSTALL = 'E:\\\\WeGameApps\\\\英雄联盟'
function creds() {
  const dir = path.join(INSTALL, 'LeagueClient')
  const f = fs.readdirSync(dir).filter((x) => /_LeagueClientUx\\.log$/.test(x))
    .map((x) => ({ x, m: fs.statSync(path.join(dir, x)).mtimeMs })).sort((a, b) => b.m - a.m)[0].x
  const t = fs.readFileSync(path.join(dir, f), 'utf8')
  return { port: /--app-port=["']?(\\d+)/.exec(t)[1], token: /--remoting-auth-token=["']?([^\\s"']+)/.exec(t)[1] }
}

app.whenReady().then(async () => {
  const c = creds()
  const agent = new https.Agent({ rejectUnauthorized: false })
  const client = axios.create({ baseURL: 'https://127.0.0.1:' + c.port, auth: { username: 'riot', password: c.token }, httpsAgent: agent, timeout: 20000 })
  const me = (await client.get('/lol-summoner/v1/current-summoner')).data
  const result = await mod.sgpRequest({
    appPort: c.port,
    remotingAuthToken: c.token,
    platformId: 'HN1',
    tokenType: 'entitlements',
    path: '/match-history-query/v1/products/lol/player/' + me.puuid + '/SUMMARY',
    query: { startIndex: 0, count: 20 }
  })
  if (result.status !== 200) { console.log(JSON.stringify({ ok: false, status: result.status, error: result.error })); app.exit(1); return }

  const games = mod.sgpGamesToLcu(result.data.games)
  const summary = mod.summarizePlayer(games, me.puuid)
  const player = {
    key: 'p', cellId: 0, name: me.gameName, me: true, rank: '未定级', order: 1, position: '',
    summary
  }
  const sample = games[0]?.participants?.[0]?.stats ?? {}
  const allKeys = Object.keys(sample)
  const interesting = allKeys.filter((k) => /solo|vision/i.test(k))
  const challenges = (sample.challenges ?? {})
  const soloChallenges = Object.keys(challenges).filter((k) => /solo/i.test(k)).map((k) => k + '=' + challenges[k])
  console.log(JSON.stringify({ soloVisionFields: interesting, soloChallenges, totalKeys: allKeys.length }, null, 1))
  const tags = mod.buildPlayerTags(player)
  const split = mod.splitTags(tags)

  console.log(JSON.stringify({
    games: summary.games,
    metrics: {
      winRate: summary.winRate,
      streak: summary.streak,
      highWinRate: summary.highWinRate,
      soloKills: summary.soloKills,
      killDamageEfficiency: summary.killDamageEfficiency,
      flashBothPositions: summary.flashBothPositions,
      visionScore: summary.visionScore,
      enemyMissingPings: summary.enemyMissingPings,
      csPerMinute: summary.csPerMinute,
      teamDamageShare: summary.teamDamageShare,
      teamDamageTakenShare: summary.teamDamageTakenShare,
      teamGoldShare: summary.teamGoldShare,
      akariPercent: summary.akariPercent
    },
    tags,
    visible: split.visible.map((t) => t.text),
    overflow: split.overflow,
    sampleStyle: mod.softTagStyle('#FF3B2F')
  }, null, 2))
  app.exit(0)
})

setTimeout(() => { console.log('超时'); app.exit(3) }, 90000)
`,
  'utf8'
)

const electron = path.join(ROOT, 'node_modules/electron/dist/electron.exe')
const output = execFileSync(electron, [harness], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
console.log(
  output
    .split('\n')
    .filter((line) => !/UNDICI|DevTools|trace-warnings|^\s*$/.test(line))
    .join('\n')
)

for (const file of [entry, bundle, harness]) fs.rmSync(file, { force: true })
