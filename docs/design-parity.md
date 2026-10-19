# 设计稿对差

设计稿 `DESIGN/kata-helper.pen` 是唯一真源，代码与它的偏差**只能靠工具量化**，不靠肉眼。

> 逐屏历史差异清单见 `docs/archive/design-vs-implementation.md`。

## 1. 怎么跑

```bash
node scripts/dev/design-parity.mjs --all            # 默认 Playwright
node scripts/dev/design-parity.mjs --all --cdp      # 连已开的浏览器
node scripts/dev/design-parity.mjs overview --open-match --json
node scripts/dev/design-parity.mjs overview --update   # 只在规格确实变了时用
```

判定：`✅ 一致 / ⚠️ 接近（容差内）/ ❌ 不一致 / ➖ 实测缺值 / ❓ 缺设计节点 / ⏭️ 不可比`

- **❌ 必须为 0** 才能提交
- **❓ 不是通过**：要么补 `SPECS`，要么显式 `skip + note`

## 2. 组成

| 文件 | 作用 |
| --- | --- |
| `src/renderer/src/debug/probes.ts` | 应用内探针，吐出几何/颜色/文案 |
| `scripts/dev/design-parity.mjs` | `SPECS` 规格表 + 比对 + 输出 |
| `DESIGN/pen-dump.cjs` | 读 `.pen` 节点规格（写 `SPECS` 时用） |

## 3. 加一条规格

```js
{ path: 'xxx.height', node: '设计节点名', parent: '祖先名', prop: 'height', tol: 1 }
```

颜色用 `color: true`；不可比用 `skip: true, note: '原因'`。加完跑一次：
节点指错 → `❓`；值不符 → `❌`。

## 4. 常见偏差原因（都真出现过）

| 现象 | 原因 |
| --- | --- |
| 行高比设计少 2px | flex 子项被压缩（缺 `flex: none`） |
| 内距为 0 | 写了 `padding: 0 12px` 覆盖掉设计 token |
| 色条只剩红色 | `display: block` 导致三段上下堆叠被裁 |
| 宽度对但看不见 | 只量 `width` 没量 `top/left` |
| 圆角偏小 | 用了 `radius-sm` 而设计是 `radius-3xl`（13.3） |
