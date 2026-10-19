/**
 * 按依赖顺序构建（或清理）`packages/*`，core 最先，其余都依赖它。
 *
 * 为什么不用 `pnpm -r run build`：那会并发/按拓扑跑，但我们的包产物之间没有运行时依赖
 * （只内联 @10coding/*），用显式顺序更可预测；而且这个脚本不绑定包管理器。
 *
 * 用法：
 *   node scripts/build/packages.mjs           # 全部构建
 *   node scripts/build/packages.mjs --clean   # 全部清理 dist
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

/** 顺序 = 依赖顺序；新增包往这里加一行 */
const ORDER = ['core', 'lcu', 'app-info', 'game-setting', 'automation']

const clean = process.argv.includes('--clean')
const script = clean ? 'clean' : 'build'

const agent = process.env.npm_config_user_agent ?? ''
const pm = agent.startsWith('pnpm/') ? 'pnpm' : agent.startsWith('yarn/') ? 'yarn' : 'npm'

for (const name of ORDER) {
  const dir = join(root, 'packages', name)
  if (!existsSync(join(dir, 'package.json'))) {
    console.warn(`[packages] 跳过 ${name}（packages/${name} 不存在）`)
    continue
  }
  console.log(`\n[packages] ▶ ${name} · ${script}`)
  const result = spawnSync(pm, ['run', script], {
    cwd: dir,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  })
  if (result.status !== 0) {
    console.error(`[packages] ✖ ${name} ${script} 失败（exit ${result.status}）`)
    process.exit(result.status ?? 1)
  }
}

console.log(`\n[packages] ✔ 全部包已${clean ? '清理' : '构建'}`)
