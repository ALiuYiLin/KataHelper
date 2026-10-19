/**
 * 查看 / 清理 `fixtures/`（API 录制产物）。
 *
 * 用法：
 *   node scripts/dev/fixtures.mjs --stats            # 每个通道录了多少条、文件多大
 *   node scripts/dev/fixtures.mjs --list             # 最近 20 条（通道 + 参数摘要）
 *   node scripts/dev/fixtures.mjs --prune --keep=3   # 只保留最近 3 天
 */
import { readdir, readFile, stat, unlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const dir = join(root, 'fixtures')

const args = process.argv.slice(2)
const wantStats = args.includes('--stats') || args.length === 0
const wantList = args.includes('--list')
const wantPrune = args.includes('--prune')
const keep = Number(args.find((a) => a.startsWith('--keep='))?.slice('--keep='.length) ?? 3)

async function files() {
  try {
    return (await readdir(dir)).filter((name) => name.endsWith('.jsonl')).sort()
  } catch {
    return []
  }
}

const list = await files()
if (!list.length) {
  console.log('fixtures/ 里还没有录制文件。跑一次 `pnpm run dev`（dev 默认录制）即可。')
  process.exit(0)
}

const entries = []
for (const name of list) {
  const size = (await stat(join(dir, name))).size
  const text = await readFile(join(dir, name), 'utf8')
  const rows = text.split(/\r?\n/).filter(Boolean)
  entries.push({ name, size, rows })
}

if (wantStats) {
  const perChannel = new Map()
  let total = 0
  for (const file of entries) {
    for (const line of file.rows) {
      total += 1
      try {
        const entry = JSON.parse(line)
        const bucket = perChannel.get(entry.ch) ?? { count: 0, bytes: 0 }
        bucket.count += 1
        bucket.bytes += line.length
        perChannel.set(entry.ch, bucket)
      } catch {
        // 坏行忽略
      }
    }
  }

  console.log(`目录 ${dir}\n`)
  console.log('文件：')
  for (const file of entries) {
    console.log(`  ${file.name}  ${(file.size / 1024).toFixed(1)} KB  ${file.rows.length} 条`)
  }
  console.log(`\n通道（共 ${perChannel.size} 个 · ${total} 条）：`)
  const sorted = [...perChannel.entries()].sort((a, b) => b[1].count - a[1].count)
  for (const [channel, info] of sorted) {
    console.log(`  ${channel.padEnd(28)} ${String(info.count).padStart(5)} 条  ${(info.bytes / 1024).toFixed(0)} KB`)
  }
}

if (wantList) {
  const latest = entries.at(-1)
  const rows = latest.rows.slice(-20).map((line) => {
    try {
      const entry = JSON.parse(line)
      const preview = JSON.stringify(entry.args ?? []).slice(0, 110)
      return `  ${new Date(entry.at).toLocaleTimeString('zh-CN', { hour12: false })}  ${entry.ch.padEnd(26)} ${preview}`
    } catch {
      return '  <坏行>'
    }
  })
  console.log(`\n最近 20 条（${latest.name}）：\n${rows.join('\n')}`)
}

if (wantPrune) {
  const keepFiles = entries.slice(-keep).map((file) => file.name)
  const drop = entries.map((file) => file.name).filter((name) => !keepFiles.includes(name))
  for (const name of drop) await unlink(join(dir, name))
  console.log(`\n已删除 ${drop.length} 个文件，保留：${keepFiles.join(', ') || '（无）'}`)
}
