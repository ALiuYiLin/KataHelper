/**
 * 包管理器守卫：这个仓库已切到 **pnpm**（见 AGENTS.md）。
 *
 * 为什么拦 npm：`node_modules` 是 pnpm 布局（顶层 symlink + `.pnpm` 硬链），
 * `npm install` 会把它重排成 npm 平铺布局；之后 pnpm 认为依赖不全，会再剪一次，
 * 两边互相破坏 —— 已经真实发生过一次：vite/electron/vue 顶层包被删，dev 起不来。
 *
 * 只在 `install` 阶段触发（preinstall），`pnpm run <script>` 不受影响。
 */
const agent = process.env.npm_config_user_agent ?? ''
const isNpm = agent.startsWith('npm/')

if (!isNpm) process.exit(0)

if (process.env.KATA_ALLOW_NPM === '1') {
  console.warn('[check-pm] KATA_ALLOW_NPM=1，放行（后果自负：node_modules 会变成 npm 布局）')
  process.exit(0)
}

console.error(`
✖ 这个仓库用 pnpm 管理依赖，检测到你在用 npm install。

原因：
  · node_modules 是 pnpm 布局（顶层 symlink + .pnpm 硬链）；npm 会把它重排成平铺布局
  · 重排后 pnpm 会认为依赖不全，再剪一次 —— 两边互相破坏，vite/electron 会消失
  · 权威锁文件是 pnpm-lock.yaml（package-lock.json 已删除）

正确做法：
  pnpm install
  pnpm run dev

确实要用 npm：
  rm -rf node_modules pnpm-lock.yaml
  KATA_ALLOW_NPM=1 npm install
  之后统一 npm run <script>，别再和 pnpm 混用
`)

process.exit(1)
