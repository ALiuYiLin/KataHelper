/**
 * LCU 凭据发现：进程命令行 → lockfile → Ux 日志，三条路依次尝试。
 *
 * 从 `main/utils/lcu.ts` 拆出来（其余部分）。`discoverLcuCredentials()` 是唯一对外入口，
 * 主进程的 gameSettings / automation / ipc 都调它。
 */
import axios from 'axios'
import https from 'node:https'
import { existsSync } from 'node:fs'
import { open, readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { candidateInstallDirs } from './installDir'
import { isElevated, runPowerShell } from './elevation'

const CLIENT_PROCESS_NAMES = ['LeagueClientUx.exe', 'LeagueClient.exe']
const TOKEN_REGEX = /--remoting-auth-token=["']?([^\s"']+)["']?/
const PORT_REGEX = /--app-port=["']?(\d+)["']?/

const insecureAgent = new https.Agent({ rejectUnauthorized: false })

export type LcuCredentialSource = 'process' | 'lockfile' | 'log'

export interface LcuCredentials {
  appPort: string
  remotingAuthToken: string
  source: LcuCredentialSource
}

export interface LcuDiscoveryResult {
  ok: boolean
  credentials?: LcuCredentials
  /** 是否检测到运行中的客户端进程 */
  clientRunning: boolean
  /** 客户端权限高于本程序，读不到命令行，需要以管理员身份运行本程序 */
  needsAdmin: boolean
  /** 本程序当前是否以管理员权限运行 */
  elevated: boolean
  error?: string
  /** 诊断信息，便于排查问题 */
  details: string[]
}

export function extractFromText(
  text: string
): { appPort: string; remotingAuthToken: string } | undefined {
  const token = TOKEN_REGEX.exec(text)?.[1]
  const port = PORT_REGEX.exec(text)?.[1]
  if (token && port) {
    return { appPort: port, remotingAuthToken: token }
  }
  return undefined
}

/**
 * 依次尝试可用的 PowerShell。优先用绝对路径，
 * 避免 PATH 被改坏（或被 pwsh 顶掉）时找不到解释器。
 */
interface ProcessProbe {
  running: boolean
  blocked: boolean
  credentials?: LcuCredentials
}

/** 用 PowerShell 的 CIM 查询进程命令行（不能用已被移除的 wmic） */
async function fromProcessCommandLine(): Promise<ProcessProbe> {
  const filter = CLIENT_PROCESS_NAMES.map((name) => `Name='${name}'`).join(' or ')
  const script = `
$procs = Get-CimInstance Win32_Process -Filter "${filter}"
if (-not $procs) { Write-Output 'LCU_NOT_RUNNING'; exit 0 }
$blocked = $false
foreach ($p in $procs) {
  if ($p.CommandLine) { Write-Output ('LCU_CMD=' + $p.CommandLine) } else { $blocked = $true }
}
if ($blocked) { Write-Output 'LCU_NO_ACCESS' }
`
  const output = await runPowerShell(script)
  const probe: ProcessProbe = { running: false, blocked: false }
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === 'LCU_NOT_RUNNING') {
      return { running: false, blocked: false }
    }
    if (line === 'LCU_NO_ACCESS') {
      probe.running = true
      probe.blocked = true
      continue
    }
    if (line.startsWith('LCU_CMD=')) {
      probe.running = true
      const credentials = extractFromText(line.slice('LCU_CMD='.length))
      if (credentials && !probe.credentials) {
        probe.credentials = { ...credentials, source: 'process' }
      }
    }
  }
  return probe
}

/**
 * 用户手动指定的安装目录（「未连接」卡片上的「手动选择路径」存下来的）。
 * 用户可能选的是安装根目录，也可能直接选了 `LeagueClient` 子目录，两个都算上。
 */
async function fromLockfile(
  dirs: string[],
  details: string[]
): Promise<LcuCredentials | undefined> {
  for (const dir of dirs) {
    for (const file of [join(dir, 'lockfile'), join(dir, 'LeagueClient', 'lockfile')]) {
      if (!existsSync(file)) {
        continue
      }
      try {
        const raw = (await readFile(file, 'utf8')).trim()
        if (!raw) {
          details.push(`lockfile 为空（客户端未写入）: ${file}`)
          continue
        }
        const parts = raw.split(':')
        if (parts.length >= 4 && parts[2] && parts[3]) {
          return { appPort: parts[2], remotingAuthToken: parts[3], source: 'lockfile' }
        }
      } catch (error) {
        details.push(`lockfile 读取失败: ${file} (${(error as Error).message})`)
      }
    }
  }
  return undefined
}

async function readHead(file: string, maxBytes: number): Promise<string> {
  const handle = await open(file, 'r')
  try {
    const buffer = Buffer.alloc(maxBytes)
    const { bytesRead } = await handle.read(buffer, 0, maxBytes, 0)
    return buffer.subarray(0, bytesRead).toString('utf8')
  } finally {
    await handle.close()
  }
}

/** LeagueClientUx 启动时会把完整命令行（含 token/端口）写进自己的日志 */
async function fromUxLog(dirs: string[], details: string[]): Promise<LcuCredentials | undefined> {
  const candidates: { file: string; mtimeMs: number }[] = []
  for (const dir of dirs) {
    const logDir = join(dir, 'LeagueClient')
    if (!existsSync(logDir)) {
      continue
    }
    try {
      for (const entry of await readdir(logDir, { withFileTypes: true })) {
        if (!entry.isFile() || !/_LeagueClientUx\.log$/i.test(entry.name)) {
          continue
        }
        const file = join(logDir, entry.name)
        const info = await stat(file)
        if (info.size > 0) {
          candidates.push({ file, mtimeMs: info.mtimeMs })
        }
      }
    } catch {
      // 目录不可读时忽略
    }
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs)
  for (const candidate of candidates.slice(0, 8)) {
    try {
      const credentials = extractFromText(await readHead(candidate.file, 512 * 1024))
      if (credentials) {
        return { ...credentials, source: 'log' }
      }
    } catch (error) {
      details.push(`Ux 日志读取失败: ${candidate.file} (${(error as Error).message})`)
    }
  }
  return undefined
}

/**
 * 校验凭证是否真的能连上客户端。
 * 401/403 才算凭证错误；404 说明只是路径不存在，认证是通的。
 * 日志里的 token 可能是上一次会话的旧值，所以必须校验。
 */
async function credentialsWork(credentials: LcuCredentials): Promise<boolean> {
  try {
    await axios.get(`https://127.0.0.1:${credentials.appPort}/lol-summoner/v1/current-summoner`, {
      auth: { username: 'riot', password: credentials.remotingAuthToken },
      httpsAgent: insecureAgent,
      timeout: 5000,
      validateStatus: (status) => status !== 401 && status !== 403
    })
    return true
  } catch {
    return false
  }
}

/**
 * 凭据发现的短 TTL 缓存。
 *
 * 每次 LCU 请求都会调 `discoverLcuCredentials()`，而它要枚举进程命令行、
 * 读 lockfile、解析日志 —— 实测单次要 1~3 秒，于是每个请求都被拖慢。
 * 客户端重启时端口/token 会变，所以缓存只保留 10 秒，且失败时不缓存。
 */
const DISCOVERY_TTL_MS = 10_000
let discoveryCache: { at: number; result: LcuDiscoveryResult } | null = null

export async function discoverLcuCredentials(): Promise<LcuDiscoveryResult> {
  if (discoveryCache && Date.now() - discoveryCache.at < DISCOVERY_TTL_MS) {
    return discoveryCache.result
  }
  const result = await discoverLcuCredentialsUncached()
  if (result.credentials) discoveryCache = { at: Date.now(), result }
  return result
}

async function discoverLcuCredentialsUncached(): Promise<LcuDiscoveryResult> {
  const details: string[] = []
  const elevated = await isElevated()
  const candidates: LcuCredentials[] = []
  let clientRunning = false
  let needsAdmin = false

  // 1) 客户端进程命令行：端口和 token 都在里面，最可靠
  try {
    const probe = await fromProcessCommandLine()
    clientRunning = probe.running
    if (probe.credentials) {
      candidates.push(probe.credentials)
    }
    if (probe.running && probe.blocked) {
      needsAdmin = !elevated
      details.push('检测到客户端进程，但系统拒绝读取其命令行（客户端权限高于本程序）')
    }
  } catch (error) {
    details.push(`命令行读取失败: ${(error as Error).message}`)
  }

  const dirs = await candidateInstallDirs()

  // 2) lockfile
  const lockfileCredentials = await fromLockfile(dirs, details)
  if (lockfileCredentials) {
    candidates.push(lockfileCredentials)
  }

  // 3) Ux 日志
  const logCredentials = await fromUxLog(dirs, details)
  if (logCredentials) {
    candidates.push(logCredentials)
  }

  // 逐个校验，返回第一个真正可用的凭证
  const checked = new Set<string>()
  for (const candidate of candidates) {
    const key = `${candidate.appPort}:${candidate.remotingAuthToken}`
    if (checked.has(key)) {
      continue
    }
    checked.add(key)
    if (await credentialsWork(candidate)) {
      return {
        ok: true,
        credentials: candidate,
        clientRunning: true,
        needsAdmin,
        elevated,
        details
      }
    }
    details.push(
      `凭证校验失败（多半是上次会话的旧 token）: 端口 ${candidate.appPort}，来源 ${candidate.source}`
    )
  }

  let error: string
  if (needsAdmin) {
    error =
      '客户端以管理员权限运行，本程序权限不足，读不到登录凭证。请以管理员身份重新运行本程序（若是 pnpm dev，请用管理员身份打开终端后重新执行）。'
  } else if (!clientRunning) {
    error = '未检测到英雄联盟客户端进程，请先启动客户端并登录。'
  } else if (candidates.length > 0) {
    error =
      '拿到的凭证连不上客户端（多半是客户端重启过、token 已失效）。请重启客户端后再点一次手动连接。'
  } else {
    error =
      '已检测到客户端，但没能拿到 LCU 端口与 token（lockfile 与日志中都没有）。请尝试重启客户端。'
  }
  return { ok: false, clientRunning, needsAdmin, elevated, error, details }
}

/** 以管理员身份重启本程序（仅打包后可用；开发模式下请手动用管理员终端启动） */
