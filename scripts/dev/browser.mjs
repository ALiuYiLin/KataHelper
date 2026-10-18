/**
 * 调试用 Chrome 的**隔离**启动器：独立 user-data-dir + 只按端口定位进程。
 *
 * ## 两条必须守住的规则（都踩过坑）
 *
 * 1. **绝不按进程名杀**。曾经为了关自己起的 headless Chrome 用了
 *    `Get-Process -Name chrome | Stop-Process -Force`，把使用者**所有** Chrome 窗口一起关了。
 *    这里改成「按调试端口 9334 找到监听进程 → 再结束它」，只认我们自己的端口。
 * 2. **启动后命令必须立刻返回**。之前 `cmd /c start` 被 Chrome 继承了 stdio，
 *    `execFile` 回调永远不返回，命令就「卡住」——现在用 `spawn(..., { stdio: 'ignore' })`
 *    且不等待，起完就退出。
 *
 * 用法：
 *   node scripts/dev/browser.mjs start    # headless（端口 9334）
 *   node scripts/dev/browser.mjs open     # 可见窗口
 *   node scripts/dev/browser.mjs status
 *   node scripts/dev/browser.mjs stop     # 只关监听 9334 的那个进程树
 */
import { execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const PORT = Number(process.env.KATA_BROWSER_PORT || 9334)
const PROFILE = path.join(tmpdir(), 'kata-debug-chrome')
const STATE = path.join(tmpdir(), 'kata-debug-chrome.json')
const TARGET_URL = process.env.KATA_BROWSER_URL || 'http://localhost:5173/record'

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  path.join(process.env.LOCALAPPDATA ?? '', 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean)

function findBrowser() {
  const hit = CANDIDATES.find((candidate) => existsSync(candidate))
  if (!hit) throw new Error('没找到 Chrome / Edge，可用 CHROME_PATH 指定')
  return hit
}

function readState() {
  if (!existsSync(STATE)) return null
  try {
    return JSON.parse(readFileSync(STATE, 'utf8'))
  } catch {
    return null
  }
}

function run(file, args) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: 8000 }, (error, stdout) => resolve(error ? '' : String(stdout)))
  })
}

/** 用 netstat 找出监听调试端口的 PID（只认这个端口，绝不按名字） */
async function pidOnPort(port) {
  const output = await run('netstat', ['-ano'])
  for (const line of output.split(/\r?\n/)) {
    if (!line.includes(`:${port}`) || !/LISTENING/i.test(line)) continue
    const parts = line.trim().split(/\s+/)
    const pid = Number(parts[parts.length - 1])
    if (Number.isFinite(pid) && pid > 0) return pid
  }
  return 0
}

async function pagesOnPort(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`)
    const list = await response.json()
    return list.filter((t) => String(t.url).includes('localhost:5173')).length
  } catch {
    return 0
  }
}

async function start(headless) {
  const alive = await pidOnPort(PORT)
  if (alive) {
    console.log(`端口 ${PORT} 上已经有调试浏览器（PID ${alive}），不重复启动`)
    return true
  }
  const binary = findBrowser()
  const args = [
    ...(headless ? ['--headless=new'] : []),
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--no-first-run',
    '--no-default-browser-check',
    TARGET_URL
  ]
  // cmd /c start "" <exe> <args…>：第一个空串是窗口标题，可执行文件必须显式跟在后面
  const launcher = spawn('cmd', ['/c', 'start', '', binary, ...args], {
    detached: true,
    stdio: 'ignore'
  })
  launcher.unref()

  for (let i = 0; i < 30; i += 1) {
    await new Promise((r) => setTimeout(r, 400))
    const pid = await pidOnPort(PORT)
    const pages = await pagesOnPort(PORT)
    if (pid && pages) {
      writeFileSync(STATE, JSON.stringify({ pid, port: PORT, profile: PROFILE, url: TARGET_URL }, null, 2))
      console.log(`调试浏览器就绪：PID ${pid} · 端口 ${PORT} · ${pages} 个页面`)
      return true
    }
  }
  console.log(`启动后 ${PORT} 端口 12s 内没就绪（profile 被占用 / 被安全策略拦了？）`)
  return false
}

async function stop() {
  const pid = await pidOnPort(PORT)
  if (!pid) {
    rmSync(STATE, { force: true })
    console.log(`端口 ${PORT} 上没有监听进程，无需关闭`)
    return true
  }
  await run('taskkill', ['/PID', String(pid), '/T', '/F'])
  rmSync(STATE, { force: true })
  const still = await pidOnPort(PORT)
  console.log(
    still ? `PID ${pid} 仍在运行（可能权限不足）` : `已关闭调试浏览器（PID ${pid}）—— 你自己的窗口不受影响`
  )
  return !still
}

async function status() {
  const pid = await pidOnPort(PORT)
  const pages = await pagesOnPort(PORT)
  const state = readState()
  if (!pid) {
    console.log(`没有调试浏览器在跑（端口 ${PORT} 空闲）`)
    return
  }
  console.log(`PID ${pid} · 运行中 · 端口 ${PORT} · ${pages} 个页面 · profile ${state?.profile ?? PROFILE}`)
}

const command = process.argv[2] ?? 'status'
if (command === 'start') await start(true)
else if (command === 'open') await start(false)
else if (command === 'stop') await stop()
else await status()

// 显式退出：undici 的 keep-alive 连接会让 node 看起来「卡住不返回」
process.exit(process.exitCode ?? 0)
