/**
 * 包管理器守卫：这个仓库的 `node_modules` 是 **npm 布局**，用 pnpm / yarn 装会把
 * 顶层目录剪成各自的硬链布局 —— 已经真实发生过一次：`pnpm dev` 触发 `pnpm install`，
 * 失败退出时 `vite` / `electron` / `vue` 等顶层包被删掉，`npm run dev` 也起不来。
 *
 * 所以 `preinstall` 阶段直接拦下（在 pnpm 动 node_modules **之前**）。
 * 确实要切 pnpm 时按提示来，或设 `KATA_ALLOW_PNPM=1` 放行。
 */
const agent = process.env.npm_config_user_agent ?? ''
const foreign = /^(pnpm|yarn)\//.test(agent)

if (!foreign) process.exit(0)

if (process.env.KATA_ALLOW_PNPM === '1') {
  console.warn('[check-pm] KATA_ALLOW_PNPM=1，放行（后果自负：node_modules 会变成 pnpm 布局）')
  process.exit(0)
}

console.error(`
✖ 这个仓库用 npm 管理依赖，检测到你在用 ${agent.split('/')[0]}。

原因：
  · node_modules 是 npm 布局；pnpm 会把它重排成 .pnpm 硬链布局，中途失败就会留下半残状态
    （已发生过：vite / electron / vue 顶层目录被删，npm run dev 也起不来）
  · 仓库里只有 package-lock.json 是权威锁文件（pnpm-lock.yaml 已过期，且长期没有 workspace 声明）

正确做法：
  npm install
  npm run dev

确实要切到 pnpm：
  1. 删掉 package-lock.json 与 node_modules/（和 node_modules/.pnpm）
  2. 确认 pnpm-workspace.yaml 里有 packages: ['packages/*']
  3. KATA_ALLOW_PNPM=1 pnpm install
  4. 之后统一用 pnpm run <script>，别再混用 npm
`)

process.exit(1)
