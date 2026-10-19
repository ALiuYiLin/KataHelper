/**
 * 提权相关：PowerShell 调用、是否管理员、以管理员重启。
 *
 * 从 `main/utils/lcu.ts` 拆出来（原来 L69..107 + L363）。LCU 以管理员权限运行时，
 * 非管理员进程拿不到客户端命令行里的凭据，所以要能判断并提示提权。
 */
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

function powershellCandidates(): string[] {
  const systemRoot = process.env.SystemRoot ?? 'C:\\Windows'
  return [
    join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    'powershell.exe',
    'pwsh.exe'
  ]
}

export async function runPowerShell(command: string): Promise<string> {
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
