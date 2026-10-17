#!/usr/bin/env node
/**
 * 摸清 .pen 里到底有哪些屏、每屏多大了。
 *
 *   node DESIGN/pen-survey.cjs            # 列出所有顶层 frame
 *   node DESIGN/pen-survey.cjs <帧id>     # 该帧的文本内容（用来判断这屏是做什么的）
 */
const fs = require('fs')
const path = require('path')

const doc = JSON.parse(fs.readFileSync(path.join(__dirname, 'kata-helper.pen'), 'utf8'))
const args = process.argv.slice(2)

function walk(node, cb, depth = 0) {
  cb(node, depth)
  for (const c of node.children || []) walk(c, cb, depth + 1)
}

function count(n) {
  let c = 0
  walk(n, () => c++)
  return c - 1
}

function texts(n, limit = 400) {
  const out = []
  walk(n, (x, d) => {
    if (typeof x.content === 'string' && x.content.trim()) out.push(`${'  '.repeat(Math.min(d, 6))}${x.content.trim()}`)
  })
  return out.slice(0, limit)
}

const root = doc.children || []

if (!args.length) {
  console.log(`# .pen 顶层 node ${root.length} 个，variables ${Object.keys(doc.variables || {}).length} 个`)
  console.log('')
  console.log('| id | 名称 | 位置 | 尺寸 | 子节点 |')
  console.log('| --- | --- | --- | --- | --- |')
  for (const f of root) {
    const w = f.width ?? ''
    const h = f.height ?? ''
    console.log(`| ${f.id} | ${f.name || '(无名)'} | ${f.x ?? 0}, ${f.y ?? 0} | ${w}×${h} | ${count(f)} |`)
  }
  process.exit(0)
}

// --node <名字>：按名称找节点（任意深度），打它的树 + 文本，用来照着写页面
if (args[0] === '--node') {
  const want = args[1]
  const maxDepth = Number(args[2] || '5')
  let hit = null
  walk({ children: root }, (n) => {
    if (!hit && n.name === want) hit = n
  })
  if (!hit) {
    console.error(`找不到名为 ${want} 的节点`)
    process.exit(1)
  }
  const dump = (node, depth) => {
    if (depth > maxDepth) return
    const pad = '  '.repeat(depth)
    if (typeof node.content === 'string' && node.content.trim()) {
      console.log(`${pad}"${node.content.trim().replace(/\n/g, ' / ')}"`)
      return
    }
    if (node.icon) {
      console.log(`${pad}icon:${node.icon}${node.width ? ` ${node.width}×${node.height}` : ''}`)
      return
    }
    const leaf = !(node.children && node.children.length)
    if (leaf) return
    const size = node.width !== undefined ? ` ${node.width}×${node.height}` : ''
    const kind = node.type === 'ref' ? ' [ref]' : ''
    console.log(`${pad}${node.name || node.type}${size}${kind}`)
    for (const c of node.children || []) dump(c, depth + 1)
  }
  console.log(`# ${hit.name} (${hit.id})  ${hit.width ?? ''}×${hit.height ?? ''}`)
  console.log('')
  for (const c of hit.children || []) dump(c, 0)
  process.exit(0)
}

// 按 id 或名称找帧，打印它的文本
const q = args[0]
let target = null
walk({ children: root }, (n) => {
  if (target) return
  if (n.id === q || (n.type === 'frame' && n.name && n.name.includes(q))) target = n
})
if (!target) {
  console.error(`找不到 ${q}`)
  process.exit(1)
}

// --sections：只打结构（frame/ref 的名字与尺寸），不打文本，用来快速看模块骨架
if (args.includes('--sections')) {
  const maxDepth = Number((args[args.indexOf('--sections') + 1] || '').trim()) || 3
  console.log(`# ${target.name} (${target.id})  ${target.width}×${target.height}`)
  console.log('')
  const dump = (node, depth) => {
    if (depth > maxDepth) return
    const isContainer = node.type === 'frame' || node.type === 'ref' || node.type === 'group'
    if (!isContainer) return
    const size = node.width !== undefined ? ` ${node.width}×${node.height}` : ''
    const kind = node.type === 'ref' ? ' [ref]' : ''
    console.log(`${'  '.repeat(depth)}${node.name || node.type}${size}${kind}`)
    for (const c of node.children || []) dump(c, depth + 1)
  }
  dump(target, 0)
  process.exit(0)
}

// --content：跳过 Sidebar/TopBar 这层样板，直接从 Content 里面打（默认 4 层）
if (args.includes('--content')) {
  const maxDepth = Number((args[args.indexOf('--content') + 1] || '').trim()) || 4
  let content = null
  walk(target, (n) => {
    if (!content && n.name === 'Content') content = n
  })
  const start = content || target
  console.log(`# ${target.name} (${target.id})  ${target.width}×${target.height}`)
  console.log('')
  const dump = (node, depth) => {
    if (depth > maxDepth) return
    const isContainer = node.type === 'frame' || node.type === 'ref' || node.type === 'group'
    if (!isContainer) return
    if (['Sidebar', 'TopBar', 'NavGap', 'Logo', 'Spacer', 'LcuStatus', 'UserRow'].includes(node.name)) return
    const size = node.width !== undefined ? ` ${node.width}×${node.height}` : ''
    const kind = node.type === 'ref' ? ' [ref]' : ''
    console.log(`${'  '.repeat(depth)}${node.name || node.type}${size}${kind}`)
    for (const c of node.children || []) dump(c, depth + 1)
  }
  for (const c of start.children || []) dump(c, 0)
  process.exit(0)
}

console.log(`# ${target.name} (${target.id})  ${target.width}×${target.height}  子节点 ${count(target)}`)
console.log('')
for (const t of texts(target)) console.log(t)
