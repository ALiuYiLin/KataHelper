/**
 * 调试用 Chrome 的**隔离**启动器：只用独立 user-data-dir，且只杀自己起的那个进程。
 *
 * ## 为什么有这个脚本（教训）
 *
 * 之前为了关掉自己起的 headless Chrome，用了 `Get-Process -Name chrome | Stop-Process -Force`，
 * 结果把使用者**所有** Chrome 窗口一起关掉了。按进程名杀是最粗暴也最危险的做法。
 *
 * 规则：
 * 1. 启动时用专用 `--user-data-dir`（<系统临时目录>/kata-debug-chrome），与日常浏览器完全隔离
 * 2. 启动时记下 PID（写进 <临时目录>/kata-debug-chrome.json）
 * 3. 停止时**只**结束那个 PID 的进程树（`taskkill /PID <pid> /T /F`），绝不按名字杀
 * 4. PID 对不上（进程已退出 / PID 被复用）就什么都不做
 *
 * 用法：
 *   node scripts/dev/browser.mjs start      # 起 headless Chrome（端口 9334）
 *   node scripts/dev/browser.mjs status     # 看当前调试浏览器
 *   node scripts/dev/browser.mjs stop       # 只关自己起的那一个
 *   node scripts/dev/browser.mjs open       # 起一个可见窗口（不 headless）
 */
import { execFile } from 'node:child_process'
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

async function isAlive(pid) {
  return await new Promise((resolve) => {
    execFile('tasklist', ['/FI', `PID eq ${pid}`], (error, stdout) => {
      if (error) return resolve(false)
      resolve(String(stdout).includes(String(pid)))
    })
  })
}

async function start(headless) {
  const previous = readState()
  if (previous?.pid && (await isAlive(previous.pid))) {
    console.log(`已有一个调试浏览器在跑（PID ${previous.pid}, 端口 ${previous.port}）`)
    return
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
  const child = execFile(binary, args, { detached: true, stdio: 'ignore' })
  child.unref()
  const pid = child.pid
  writeFileSync(STATE, JSON.stringify({ pid, port: PORT, profile: PROFILE, url: TARGET_URL }, null, 2))
  // 等 CDP 就绪
  for (let i = 0; i < 30; i += 1) {
    await new Promise((r) => setTimeout(r, 500))
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      if (res.ok) {
        const list = await res.json()
        const pages = list.filter((t) => String(t.url).includes('localhost:5173'))
        if (pages.length) {
          console.log(`调试浏览器已就绪：PID ${pid} · 端口 ${PORT} · ${pages.length} 个页面`)
          return
        }
      }
    } catch {
      // 还没起来，继续等
    }
  }
  console.log(`已启动 PID ${pid}，但 ${PORT} 端口 15s 内没就绪（可能被安全策略拦了）`)
}

async function stop() {
  const state = readState()
  if (!state?.pid) {
    console.log('没有记录到调试浏览器（可能已经关了）')
    if (existsSync(STATE)) rmSync(STATE)
    return
  }
  if (!(await isAlive(state.pid))) {
    console.log(`PID ${state.pid} 已经不在了，清理记录`)
    rmSync(STATE, { force: true })
    return
  }
  // 只杀这个 PID 的进程树，绝不按名字杀
  await new Promise((resolve) => {
    execFile('taskkill', ['/PID', String(state.pid), '/T', '/F'], () => resolve())
  })
  rmSync(STATE, { force: true })
  console.log(`已关闭调试浏览器（PID ${state.pid}）—— 你自己的浏览器窗口不受影响`)
}

async function status() {
  const state = readState()
  if (!state?.pid) {
    console.log('没有调试浏览器在跑')
    return
  }
  const alive = await isAlive(state.pid)
  let pages = 0
  try {
    const list = await (await fetch(`http://127.0.0.1:${state.port}/json/list`)).json()
    pages = list.filter((t) => String(t.url).includes('localhost:5173')).length
  } catch {
    pages = 0
  }
  console.log(
    `PID ${state.pid} · ${alive ? '运行中' : '已退出'} · 端口 ${state.port} · ${pages} 个页面 · profile ${state.profile}`
  )
}

const command = process.argv[2] ?? 'status'
if (command === 'start') await start(true)
else if (command === 'open') await start(false)
else if (command === 'stop') await stop()
else await status()
