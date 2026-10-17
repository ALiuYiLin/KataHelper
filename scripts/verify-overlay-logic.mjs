/**
 * 选人自动开/关小窗的**判定逻辑**离线断言。
 *
 * 真机上没法随时进选人阶段，所以把判定抽成纯函数 `decideOverlayAction`，
 * 这里用 esbuild 把它单独打包出来跑四种场景。
 *
 * 用法：`node scripts/verify-overlay-logic.mjs`
 */
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const ESBUILD = path.join(
  ROOT,
  'node_modules/.pnpm/@esbuild+win32-x64@0.25.12/node_modules/@esbuild/win32-x64/esbuild.exe'
)
const SOURCE = path.join(ROOT, 'src/renderer/src/utils/champSelectOverlay.ts')

// 产物必须落在项目里，否则 bundle 里的 require('vue') 解析不到 node_modules
const outfile = path.join(ROOT, `scripts/.tmp-overlay-logic-${Date.now()}.cjs`)
execFileSync(
  ESBUILD,
  [
    SOURCE,
    '--bundle',
    '--platform=node',
    '--format=cjs',
    '--external:electron',
    '--external:vue',
    '--alias:@renderer=' + path.join(ROOT, 'src/renderer/src'),
    '--outfile=' + outfile
  ],
  { stdio: 'inherit' }
)

const require = createRequire(import.meta.url)
const { decideOverlayAction } = require(outfile)
fs.unlinkSync(outfile)

const ON = { overlayAutoOpen: true, overlayAutoClose: true, overlayPinned: true }
const OFF = { overlayAutoOpen: false, overlayAutoClose: false, overlayPinned: true }

const cases = [
  ['进入选人 · 开了自动打开', 'Lobby', 'ChampSelect', ON, false, 'open'],
  ['进入选人 · 关了自动打开', 'Lobby', 'ChampSelect', OFF, false, 'none'],
  ['离开选人 · 自动关闭 + 是我们开的', 'ChampSelect', 'InProgress', ON, true, 'close'],
  ['离开选人 · 我们没自动开过（用户手动开的）', 'ChampSelect', 'InProgress', ON, false, 'none'],
  ['离开选人 · 关了自动关闭', 'ChampSelect', 'InProgress', OFF, true, 'none'],
  ['阶段没变', 'ChampSelect', 'ChampSelect', ON, true, 'none'],
  ['选人中途换人（还是 ChampSelect）', 'ChampSelect', 'ChampSelect', ON, true, 'none'],
  ['对局结束回大厅', 'InProgress', 'Lobby', ON, true, 'none']
]

let failed = 0
for (const [label, previous, next, settings, autoOpened, expected] of cases) {
  const actual = decideOverlayAction(previous, next, settings, autoOpened)
  const ok = actual === expected
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗'} ${label}: ${previous} → ${next} = ${actual}（期望 ${expected}）`)
}

console.log(failed ? `\n${failed} 个用例失败` : `\n${cases.length} 个用例全部通过`)
process.exit(failed ? 1 : 0)
