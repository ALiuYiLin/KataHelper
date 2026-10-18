/**
 * LCU 相关能力的门面（对外仍是 `main/utils/lcu`，调用方零改动）。
 *
 * 实现在 `main/utils/lcu/`：
 * - `credentials.ts` 凭据发现（进程命令行 → lockfile → Ux 日志）
 * - `installDir.ts`  安装目录候选（手选路径 → 各盘常见位置）
 * - `elevation.ts`   提权判断与以管理员重启
 */
export {
  discoverLcuCredentials,
  extractFromText,
  type LcuCredentialSource,
  type LcuCredentials,
  type LcuDiscoveryResult
} from './lcu/credentials'
export { candidateInstallDirs } from './lcu/installDir'
export { isElevated, relaunchAsAdmin } from './lcu/elevation'
