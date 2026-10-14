#!/usr/bin/env node
/**
 * 把 DESIGN/kata-helper.pen 里的某一帧展开成可读的、可直接照着写 Vue 的规格树。
 *
 * 用法：
 *   node DESIGN/pen-dump.cjs <帧id 或 名称关键字> [--depth N] [--light]
 *
 * 特性：
 *   - 把 $token 解析成真实色值（默认 dark 主题，即「赤刃」版本）
 *   - 展开 ref 组件实例（合并 descendants 覆盖），等价于 Vue 里的组件 + props
 *   - 输出文本 content、图标名、flex 布局、尺寸、圆角、配色
 *
 * 赤刃版 6 个页面的帧 id：
 *   xEBSa  战绩查询 · 赤刃
 *   FdsFG  对局助手 · 选人阶段（赤刃）
 *   QCDDF  英雄数据 · 版本梯队（赤刃）
 *   VLaxp  排行榜 · 巅峰榜单（赤刃）
 *   m7MIwd 自动化 · 客户端助手（赤刃）
 *   YTpuS  设置 · 偏好与外观（赤刃）
 */
const fs = require('fs')
const path = require('path')

const PEN = path.join(__dirname, 'kata-helper.pen')
const doc = JSON.parse(fs.readFileSync(PEN, 'utf8'))

const args = process.argv.slice(2)
const query = args[0]
const mode = args.includes('--light') ? 'light' : 'dark'
const depthIdx = args.indexOf('--depth')
const maxDepth = depthIdx >= 0 ? Number(args[depthIdx + 1]) : Infinity

if (!query) {
  console.error('用法: node DESIGN/pen-dump.cjs <帧id 或 名称关键字> [--depth N] [--light]')
  process.exit(1)
}

// ---------- 索引 ----------
const index = new Map()
const walkIndex = (n) => {
  index.set(n.id, n)
  for (const c of n.children || []) walkIndex(c)
}
for (const c of doc.children || []) walkIndex(c)

function resolveToken(value) {
  if (typeof value !== 'string' || !value.startsWith('$')) return value
  const def = doc.variables[value.slice(1)]
  if (!def) return value
  if (def.type === 'string') return def.value
  const arr = Array.isArray(def.value) ? def.value : [def.value]
  const themed = arr.find((v) => v && v.theme && v.theme.mode === mode)
  if (themed) return themed.value
  const plain = arr.find((v) => v && typeof v.value === 'string')
  return plain ? plain.value : value
}

function fillToString(fill) {
  if (!fill) return undefined
  if (typeof fill === 'string') return resolveToken(fill)
  if (fill.type === 'gradient') {
    const stops = (fill.colors || []).map((c) => `${resolveToken(c.color)} ${Math.round((c.position || 0) * 100)}%`)
    const kind = fill.gradientType === 'radial' ? 'radial-gradient' : `linear-gradient(${fill.rotation || 0}deg`
    const center = fill.center ? ` at ${fill.center.x * 100}% ${fill.center.y * 100}%` : ''
    return kind === 'radial-gradient'
      ? `radial-gradient(${stops.join(', ')})`
      : `${kind}${''} , ${stops.join(', ')})`
  }
  if (fill.type === 'image') return `image(${fill.url}) ${fill.mode || ''}`
  return JSON.stringify(fill)
}

// ---------- ref 展开 ----------
function expand(node, overrides) {
  const merged = { ...node }
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      // type/ref/id 属于实例自身的元信息，不能覆盖组件定义
      if (k === 'descendants' || k === 'type' || k === 'ref' || k === 'id') continue
      merged[k] = v
    }
  }
  const descendants = overrides && overrides.descendants
  if (descendants) {
    merged.children = (node.children || []).map((child) => {
      const patch = descendants[child.id]
      return patch ? expand(child, patch) : child
    })
  } else {
    merged.children = node.children || []
  }
  return merged
}

function resolveNode(n) {
  if (n.type === 'ref') {
    const target = index.get(n.ref)
    if (!target) return { ...n, type: 'MISSING_REF' }
    const expanded = expand(target, n)
    return { ...expanded, name: n.name || expanded.name, refOf: target.name }
  }
  return n
}

// ---------- 输出 ----------
const SIZE_KEYS = ['width', 'height']
const STYLE_KEYS = [
  'fill',
  'stroke',
  'strokeWidth',
  'cornerRadius',
  'opacity',
  'layout',
  'gap',
  'padding',
  'justifyContent',
  'alignItems',
  'direction',
  'fontSize',
  'fontWeight',
  'fontFamily',
  'textAlign',
  'icon',
  'rotate',
  'blur',
  'shadow',
  'clip',
  'textGrowth'
]

const lines = []
function dump(node, depth, parentLayout) {
  if (depth > maxDepth) return
  const pad = '  '.repeat(depth)
  const bits = []
  if (node.name) bits.push(`"${node.name}"`)
  if (node.refOf) bits.push(`[ref=${node.refOf}]`)
  // 只有父级是绝对定位（layout=none）时坐标才有意义
  const absolute = parentLayout === undefined || parentLayout === 'none'
  if (absolute && (node.x !== undefined || node.y !== undefined)) bits.push(`@${node.x ?? 0},${node.y ?? 0}`)
  for (const k of SIZE_KEYS) {
    if (node[k] !== undefined) bits.push(`${k}=${typeof node[k] === 'number' ? node[k] : String(node[k])}`)
  }
  for (const k of STYLE_KEYS) {
    if (node[k] === undefined) continue
    let v = node[k]
    if (k === 'fill' || k === 'stroke') v = fillToString(v)
    else if (k === 'strokeWidth' && typeof v === 'object') {
      v = Object.entries(v)
        .map(([side, w]) => `border-${side}=${w}`)
        .join(' ')
    } else if (typeof v === 'string') v = resolveToken(v)
    else if (Array.isArray(v)) v = `[${v.map((x) => resolveToken(x)).join(' ')}]`
    else if (typeof v === 'object') v = JSON.stringify(v)
    bits.push(`${k}=${v}`)
  }
  let text = ''
  if (node.content !== undefined) {
    const c = typeof node.content === 'string' ? node.content : JSON.stringify(node.content)
    text = ` CONTENT="${c.replace(/"/g, '\\"')}"`
  }
  lines.push(`${pad}${node.type} ${bits.join(' ')}${text}`)
  for (const c of node.children || []) {
    dump(resolveNode(c), depth + 1, node.layout || 'none')
  }
}

let root = index.get(query)
if (!root) {
  const hits = [...index.values()].filter((n) => n.name && n.name.includes(query) && n.type === 'frame')
  if (hits.length) {
    root = hits[0]
    console.error(`# 未找到 id "${query}"，按名称匹配到 "${root.name}" (${root.id})`)
  }
}
if (!root) {
  console.error(`找不到 "${query}"`)
  process.exit(1)
}

dump(resolveNode(root), 0)
process.stdout.write(lines.join('\n') + '\n')
