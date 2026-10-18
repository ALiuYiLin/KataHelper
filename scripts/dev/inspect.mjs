/**
 * 列出可调试窗口，并打印**可直接在 Chrome 里打开的 DevTools 地址**。
 *
 * 这是「像 Akari 那样用 Chrome 调试」的入口：Electron 暴露了 CDP 端点后，
 * 把 `devtoolsFrontendUrl`（devtools://…）粘到 Chrome 地址栏，就能对真实窗口
 * 用完整的 DevTools（Elements / Network / Performance / Sources 全都有），
 * 而且页面里是**真实数据**（window.api / IPC 都在）。
 *
 * 用法：
 *   node scripts/dev/inspect.mjs
 *   node scripts/dev/inspect.mjs --open          # 用默认浏览器打开 DevTools
 *
 * 注意：直接在 Chrome 里打开 http://localhost:5173 是**没有数据**的 ——
 * 那是纯浏览器环境，没有 preload 暴露的 window.api，页面会停在未连接状态。
 * 想要「浏览器里看到真实数据」，要么用下面的 DevTools 地址（推荐），
 * 要么做一层 IPC 桥（当前没做）。
 */
import { execFile } from 'node:child_process'
import { listTargets } from './cdp.mjs'

const port = Number(process.env.CDP_PORT || 9333)
const shouldOpen = process.argv.includes('--open')

const targets = await listTargets(port)
if (!targets.length) {
  console.error(`✖ 端口 ${port} 上没有可调试页面。dev 是否带 --remoteDebuggingPort ${port} 启动？`)
  process.exit(1)
}

console.log(`CDP 端口 ${port} · ${targets.length} 个页面\n`)
for (const target of targets) {
  const url = target.devtoolsFrontendUrl
  console.log(`▸ ${target.title || '(no title)'}`)
  console.log(`  page   ${target.url}`)
  console.log(`  ws     ${target.webSocketDebuggerUrl}`)
  console.log(`  devtools ${url}`)
  console.log(`  json   http://127.0.0.1:${port}/json/list\n`)
}

const first = targets.find((t) => t.devtoolsFrontendUrl)
if (shouldOpen && first) {
  const url = `http://127.0.0.1:${port}${first.devtoolsFrontendUrl.startsWith('/') ? '' : '/'}${first.devtoolsFrontendUrl}`
  console.log(`打开: ${url}`)
  execFile('cmd', ['/c', 'start', '', url], () => {})
} else if (!shouldOpen) {
  console.log('提示：把上面的 devtools 地址粘进 Chrome 地址栏即可用完整 DevTools 调试真实窗口。')
  console.log('      或加 --open 让默认浏览器打开。')
}
