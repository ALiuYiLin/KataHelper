---
name: kata-todo
description: 实现侧按 DESIGN/todo.md 的「待实现」逐条落地 UI 变更、跑对差、并把条目移到「已实现」填提交号。开始做设计稿相关 UI 改动时用。
---

# kata-todo：实现侧闭环

规则来源：`.agents/rules/design-loop.md`。实现侧**只读 todo、只改代码、不碰 `DESIGN/`**。

## 1. 读取任务

```bash
cat DESIGN/todo.md
```

- 只做「待实现」里的条目，**按编号从小到大**
- 每条先确认「画布位置」里的 `frameId` 与节点名能定位：

  ```bash
  node DESIGN/pen-dump.cjs <frameId> --depth 8 | grep -n "<节点名>"
  ```

- 定位不到就回报设计侧（不要自己猜节点）

## 2. 落地

按 `.agents/skills/kata-ui/SKILL.md` 的流程：读规格 → 量现状 → 改 → 对差 → 截图。

补充要求（来自 todo 的「开发约束」）：

- 颜色/间距/圆角/字号只用变量与 token（`$space-*`、`$radius-*`、`--fs-*`）
- 同一条变更涉及多个屏时逐屏核对，不要只改一屏就销项

## 3. 验收（缺一不可）

```bash
npm run typecheck && npm run lint && npm run build
node scripts/dev/design-parity.mjs --all      # ❌ 必须 0
```

再留证据：元素截图（`%TEMP%/*.png`）+ 关键几何/颜色数字。

## 4. 销项（关键动作）

把该行从「待实现」搬到「已实现」，**编号与文案原样保留**，只补提交号：

```markdown
| 27 | 事件行「伤害明细」浮层 …… | `z56QY8` 内 `DamageLayer` |
```
→
```markdown
| # | UI 变更 | 实现提交 |
| 27 | 事件行「伤害明细」浮层 …… | `ef754b7` |
```

规则：

- **不改编号**（编号是两侧共用的契约）
- 一次提交可以销多项，逐行补同一个 hash
- 没跑对差、没留证据 → **不销项**（宁可留着）

## 5. 提交

```bash
git add -A -- src/ docs/ .agents/
git commit -F <msg>
```

- **不带 `DESIGN/`**（那是设计侧的提交范围）
- 提交消息里写清「实现了 todo #N」，例如：

```
feat(ui): 实现 DESIGN/todo #32 符文 tab

- 变更 #32：新增「符文」tab，TabBar 5 → 6
- 对差：✅ 41 · ❌ 0
- 截图：%TEMP%/runes-tab.png
```

## 6. 收尾回报

```
已完成 #32（提交 abc1234）：<一句话>
todo 已把 #32 移到「已实现」。
剩余待实现：#26 #28 #30 #34
```

## 7. 禁止

- 不改 `DESIGN/todo.md` 的「交互与产品约定」「开发约束」两节（那是设计侧维护的）
- 不删除条目（只能移动到「已实现」）
- 不修改 `.pen`（需要改设计就回报，等设计侧给新条目）
