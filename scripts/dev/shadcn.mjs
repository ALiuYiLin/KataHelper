/**
 * shadcn-vue CLI 的包装器：把「加组件」这件事变成可复现的一条命令。
 *
 * 为什么要包一层（三个真实的坑）：
 *
 * 1. **代理**：本机开着 `http_proxy=127.0.0.1:7897`，CLI 内部用 undici 的
 *    EnvHttpProxyAgent 走代理时拉 `shadcn-vue.com/r/...` 会直接失败
 *    （报 `Failed to fetch from registry`，而 `node -e fetch(...)` 同一个 URL 是 200）。
 *    所以这里在子进程里清掉代理变量。
 * 2. **`cn` 导入写错**：`new-york-v4` 注册表里的组件模板写的是 `import { cn } from 'cn'`
 *    （把「utils 别名」当成了 npm 包名，CLI 还会顺手 `pnpm add cn`）。
 *    本仓库的 `cn()` 在 `@renderer/lib/utils`，这里统一改写。
 * 3. **代码风格**：生成物是双引号 + LF，仓库是单引号 + CRLF，不跑 prettier 会一直有告警。
 *
 * 用法：
 *   node scripts/dev/shadcn.mjs add button dialog switch
 *   node scripts/dev/shadcn.mjs add --dry-run button
 *
 * 生成后还要人工过一遍：
 *   - 删掉 `dark:` 前缀的类（6 套主题靠 token，不靠 OS 的 prefers-color-scheme）
 *   - 尺寸/圆角/颜色按设计稿改（本仓库 `components/shadcn/` 是**原语层**，
 *     视觉必须与 `components/ui/` 的设计稿组件一致）
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SHADCN_DIR = path.join(ROOT, 'src/renderer/src/components/shadcn')
const UTILS_IMPORT = "'@renderer/lib/utils'"

const args = process.argv.slice(2)

/** 子进程里清掉代理：CLI 的 fetch 走代理会失败，直连才行 */
const env = { ...process.env }
for (const key of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'NODE_USE_ENV_PROXY']) {
  delete env[key]
}

console.log(`[shadcn] node dist/index.js ${args.join(' ')}`)
execFileSync(process.execPath, ['node_modules/shadcn-vue/dist/index.js', ...args], {
  cwd: ROOT,
  env,
  stdio: 'inherit'
})

/*
 * 注册表把「utils 别名」`cn` 写进了 dependencies，CLI 会真的去装一个叫 `cn` 的 npm 包
 * （跟 `lib/utils.ts` 里的 `cn()` 毫无关系）。这里发现就摘掉，免得它进 asar 依赖树。
 * 注意顺序：必须放在「改写导入」之后，否则中途失败会把 `from 'cn'` 留在源码里。
 */
function removeFakeCnDependency() {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  if (!pkg.dependencies?.cn && !pkg.devDependencies?.cn) return
  console.log('[shadcn] 移除注册表塞进来的假依赖 cn')
  // Windows 上 .cmd 必须走 shell（否则 EINVAL）
  execFileSync('pnpm', ['remove', 'cn'], { cwd: ROOT, env, stdio: 'inherit', shell: true })
}

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (/\.(ts|vue)$/.test(name)) out.push(full)
  }
  return out
}

let rewritten = 0
for (const file of walk(SHADCN_DIR)) {
  const before = readFileSync(file, 'utf8')
  const after = before
    // 三种写法都见过：'cn' / "@/lib/utils" / '@/lib/utils'
    .replace(/from\s+['"]cn['"]/g, `from ${UTILS_IMPORT}`)
    .replace(/from\s+['"]@\/lib\/utils['"]/g, `from ${UTILS_IMPORT}`)
    .replace(/from\s+['"]@renderer\/lib\/utils['"]/g, `from ${UTILS_IMPORT}`)
  if (after !== before) {
    writeFileSync(file, after)
    rewritten += 1
    console.log(`[shadcn] 修正 utils 导入 · ${path.relative(ROOT, file)}`)
  }
}

if (rewritten) {
  execFileSync(process.execPath, ['node_modules/prettier/bin/prettier.cjs', '--write', `${SHADCN_DIR}/**/*.{ts,vue}`], {
    cwd: ROOT,
    stdio: 'inherit'
  })
}

removeFakeCnDependency()

console.log(`[shadcn] 完成（改写 ${rewritten} 个文件）。别忘了删 dark: 类、按设计稿调尺寸。`)
