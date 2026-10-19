/**
 * 按依赖顺序构建 `packages/*`（core 最先，其余都依赖它）。
 *
 * 为什么不用 `npm run build -w ...` 串联：那是 npm 专有语法。
 * 这个脚本只做「cd 到包目录 + 用**当前**包管理器跑它的 build」，npm / pnpm / yarn 都能用。
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

/** 顺序 = 依赖顺序；新增包往这里加一行 */
const ORDER = ['core', 'app-info', 'game-setting', 'automation']

const agent = process.env.npm_config_user_agent ?? ''
const pm = agent.startsWith('pnpm/') ? 'pnpm' : agent.startsWith('yarn/') ? 'yarn' : 'npm'

for (const name of ORDER) {
  const dir = join(root, 'packages', name)
  if (!existsSync(join(dir, 'package.json'))) {
    console.warn(`[build:packages] 跳过 ${name}（packages/${name} 不存在）`)
    continue
  }
  console.log(`\n[build:packages] ▶ ${name}`)
  const result = spawnSync(pm, ['run', 'build'], {
    cwd: dir,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  })
  if (result.status !== 0) {
    console.error(`[build:packages] ✖ ${name} 构建失败（exit ${result.status}）`)
    process.exit(result.status ?? 1)
  }
}

console.log('\n[build:packages] ✔ 全部包已构建')
