import { execFile } from 'child_process'
import { promisify } from 'util'
import { existsSync } from 'fs'
import { open, readdir, readFile, stat } from 'fs/promises'
import { join } from 'path'
import { app } from 'electron'
import https from 'https'
import axios from 'axios'

const execFileAsync = promisify(execFile)

/**
 * LCU 凭证发现
 *
 * 端口和 token 只会出现在下面三个地方：
 *  1. 客户端进程（LeagueClientUx.exe）的命令行参数 --app-port / --remoting-auth-token
 *  2. 安装目录下的 lockfile（部分区服/版本才有，国服通常不写，一直是 0 字节）
 *  3. LeagueClientUx 自己的日志（启动时会打印一次完整命令行）
 *
 * 注意：国服客户端带 ACE 反作弊，是以管理员权限运行的。
 * 读取别的进程的命令行需要 PROCESS_VM_READ 权限，普通权限会被系统拒绝（错误 5），
 * 这时只能靠 2/3，或者让本程序也以管理员身份运行。
 *
 * 注意：不能用 wmic 查询命令行 —— Windows 11 24H2 起系统已移除 wmic。
 */
const CLIENT_PROCESS_NAMES = ['LeagueClientUx.exe', 'LeagueClient.exe']
const TOKEN_REGEX = /--remoting-auth-token=["']?([^\s"']+)["']?/
const PORT_REGEX = /--app-port=["']?(\d+)["']?/
const DRIVE_LETTERS = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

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
function powershellCandidates(): string[] {
  const systemRoot = process.env.SystemRoot ?? 'C:\\Windows'
  return [
    join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    'powershell.exe',
    'pwsh.exe'
  ]
}

async function runPowerShell(command: string): Promise<string> {
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command]
  let lastError: unknown
  for (const shell of powershellCandidates()) {
    try {
      const { stdout } = await execFileAsync(shell, args, {
        windowsHide: true,
        timeout: 20000,
        maxBuffer: 2 * 1024 * 1024
      })
      return stdout
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('无法调用 PowerShell')
}

export async function isElevated(): Promise<boolean> {
  try {
    const output = await runPowerShell(
      '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)'
    )
    return output.trim().toLowerCase() === 'true'
  } catch {
    return false
  }
}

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
async function manualInstallDirs(): Promise<string[]> {
  try {
    const raw = await readFile(join(app.getPath('userData'), 'lcu-path.json'), 'utf8')
    const parsed = JSON.parse(raw) as { path?: string }
    const chosen = typeof parsed?.path === 'string' ? parsed.path : ''
    if (!chosen) return []
    return [chosen, join(chosen, '..')]
  } catch {
    // 没设过就忽略
    return []
  }
}

/** 猜测可能的客户端安装目录（用户手选 > 官方启动器 > 国服 WeGame） */
async function candidateInstallDirs(): Promise<string[]> {
  const dirs: string[] = []
  dirs.push(...(await manualInstallDirs()))
  for (const letter of DRIVE_LETTERS) {
    const root = `${letter}:\\`
    if (!existsSync(root)) {
      continue
    }
    dirs.push(join(root, 'Riot Games', 'League of Legends'))
    dirs.push(join(root, 'Program Files', 'Riot Games', 'League of Legends'))
    const wegame = join(root, 'WeGameApps')
    if (existsSync(wegame)) {
      try {
        for (const entry of await readdir(wegame, { withFileTypes: true })) {
          if (entry.isDirectory()) {
            dirs.push(join(wegame, entry.name))
          }
        }
      } catch {
        // 目录不可读时忽略
      }
    }
  }
  return dirs
}

/** lockfile 格式：name:pid:port:password:protocol */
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

export async function discoverLcuCredentials(): Promise<LcuDiscoveryResult> {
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
export function relaunchAsAdmin(): boolean {
  if (!existsSync(process.execPath)) {
    return false
  }
  try {
    execFile(
      powershellCandidates()[0],
      ['-NoProfile', '-Command', `Start-Process -FilePath "${process.execPath}" -Verb RunAs`],
      { windowsHide: true },
      () => {
        // 提权结果无需处理，调用方随后会退出进程
      }
    )
    return true
  } catch {
    return false
  }
}
