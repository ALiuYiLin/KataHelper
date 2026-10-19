/**
 * 每个私有包共用的 Rollup 构建配方。
 *
 * 为什么按「面」区分模块格式：
 * - `main`     → ESM（Electron 28+ 主进程可用 ESM；app 打包时只是被内联）
 * - `preload`  → **CJS**（Electron 的 preload 只有 `.mjs` 才走 ESM，且要求 sandbox 关闭；
 *                产物是 CJS 就永远不会有这个问题，app 的 preload 也是 CJS）
 * - `renderer` → ESM（浏览器原生）
 *
 * 依赖策略：`@10coding/*` **内联**（不走 external）。
 * 跨包 `require` 依赖运行时 node_modules 存在——打包成 asar 之后就不存在了，
 * 所以每个 dist 文件必须自包含。`nodeResolve + commonjs` 负责把 core 的
 * dist（preload 是 CJS、renderer 是 ESM）都吃进来。
 */
import { isAbsolute, resolve } from 'node:path'

import commonjs from '@rollup/plugin-commonjs'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import typescript from '@rollup/plugin-typescript'

/** 固定三个面 + 各自的模块格式 */
const SURFACES = [
  { name: 'main', format: 'esm' },
  { name: 'preload', format: 'cjs' },
  { name: 'renderer', format: 'esm' }
]

/** 裸模块名（不是相对路径、不是绝对路径、不是工作区包） */
function isThirdParty(id) {
  if (id.startsWith('.') || isAbsolute(id)) return false
  if (id.startsWith('@10coding/')) return false
  return true
}

/**
 * @param {string} packageDir 包根目录（绝对路径）
 * @returns {import('rollup').RollupOptions[]}
 */
export function packageRollupConfig(packageDir) {
  const tsconfig = resolve(packageDir, 'tsconfig.json')

  return SURFACES.map(({ name, format }) => ({
    input: resolve(packageDir, 'src', name, 'index.ts'),
    // 只内联工作区包（@10coding/*）与相对路径；electron / node 内建 / 第三方依赖
    // （axios 等）一律外部化——它们由 app 的 dependencies 提供，打进来只会重复体积，
    // 还会把 axios 的 JSON 依赖链拖进 Rollup（需要 @rollup/plugin-json）。
    external: (id) => id === 'electron' || id.startsWith('node:') || isThirdParty(id),
    output: {
      file: resolve(packageDir, 'dist', name, 'index.js'),
      format,
      exports: 'named',
      sourcemap: false
    },
    plugins: [
      nodeResolve({ exportConditions: ['import', 'default'] }),
      commonjs(),
      typescript({
        tsconfig,
        compilerOptions: {
          // 只做 JS 转换；.d.ts 交给 `tsc --emitDeclarationOnly` 统一产出
          declaration: false,
          composite: false,
          sourceMap: false
        }
      })
    ]
  }))
}
