# 设计 ↔ 实现 闭环

两侧角色不同，规则也不同。**设计侧只改 `.pen` + 写 todo；实现侧只读 todo + 改代码 + 销项。**

```
设计侧（pencil / 设计 agent）
  改 DESIGN/kata-helper.pen
    → 把这一轮变更写进 DESIGN/todo.md「待实现」
    → 提示用户「请保存」
    → 用户回复「提交」后，由设计侧执行提交（只 add DESIGN/）
         ↓
实现侧（编码 agent）
  读 DESIGN/todo.md「待实现」
    → 对差（docs/design-parity.md）+ 改代码
    → 落地后把该行从「待实现」移到「已实现」并填提交号
    → 提交代码（不碰 DESIGN/）
```

## 1. `DESIGN/todo.md` 结构（固定）

```markdown
# kata-helper — UI 变更说明

## 待实现（本轮）
| # | UI 变更 | 画布位置 |
| --- | --- | --- |
| 36 | …… | `frameId` 内 `节点名` |

## 已实现
| # | UI 变更 | 实现提交 |
| --- | --- | --- |
| 27 | 事件行伤害明细浮层 | `ef754b7` |

## 交互与产品约定
## 开发约束
```

规则：

- **编号单调递增**，不复用；实现侧只移动行、不改编号
- 「画布位置」必须写到 **frameId + 节点名**（`node DESIGN/pen-dump.cjs <id>` 能定位）
- 一条 = 一个可独立验收的 UI 变更；不要写“优化一下样式”这种无法对差的条目
- 实现侧销项时必须填**提交 hash**，形成 UI 变更 → 代码的历史链

## 2. 提交权限（重要）

| 谁 | 可以改 | 可以提交 |
| --- | --- | --- |
| 设计侧 | `DESIGN/**`（含 `todo.md`、`.pen`、`assets/`） | ✅ 仅在用户回复「提交」后，且只 add `DESIGN/` |
| 实现侧 | `src/**`、`scripts/**`、`docs/**` | ✅ 常规提交，**不带 `DESIGN/`** |

这条取代了早期“任何人都不提交 DESIGN”的红线：**DESIGN 由设计侧在用户确认后单独提交**，
这样 `.pen` 有版本历史，`todo.md` 有变更台账。

## 3. 设计侧动作清单

见技能 `.agents/skills/kata-design/SKILL.md`。要点：

1. 改完 `.pen` 立刻写 `todo.md`（不写等于没交付）
2. 提示用户 **「请保存」**（用户在 pencil 里保存画布）
3. 用户回复 **「提交」** 后执行：

   ```bash
   git add -A -- DESIGN/
   git commit -F <msg>      # 消息格式见下
   ```

4. 提交后回一句：`已提交 <hash>：<一句话>`，并说明 todo 里新增了哪几条

设计侧提交消息：

```
design(<scope>): <一句话>

- 变更 #36：<摘要>（`frameId` 内 `节点名`）
- 变更 #37：……

用户确认：请保存 → 提交
```

## 4. 实现侧动作清单

见技能 `.agents/skills/kata-todo/SKILL.md`。要点：

1. 读 `DESIGN/todo.md` 的「待实现」，按编号从小到大做
2. 每条先 `node DESIGN/pen-dump.cjs <frameId> --depth 8` 拿规格，再改代码
3. 做完跑 `design-parity.mjs --all`（❌ 必须 0）
4. 销项：把该行搬到「已实现」并填 `hash`；**不要**改编号与文案
5. 提交代码（不带 `DESIGN/`）

## 5. 什么时候算“实现了”

同时满足：

- [ ] 对差器里该屏/该节点 ✅ 或已显式 `skip + note`
- [ ] 三种状态（空 / 加载 / 出错）都有真实表现
- [ ] 提交里贴了实测数字或截图路径

只改样式不验证 = 未实现，不要销项。
