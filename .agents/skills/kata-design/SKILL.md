---
name: kata-design
description: 设计侧（pencil / 设计 agent）改完 DESIGN/kata-helper.pen 后，把变更写进 DESIGN/todo.md、提示用户保存、并在用户回复「提交」后单独提交 DESIGN 目录。只改 DESIGN/，不碰 src/。
---

# kata-design：设计侧闭环

规则来源：`.agents/rules/design-loop.md`。**设计侧不写业务代码，只改 `DESIGN/`**。

## 1. 改画布之后必做三件事

1. **写台账**：把这一轮每条 UI 变更写进 `DESIGN/todo.md` 的「待实现」
2. **提示保存**：明确告诉用户

   > 请保存（在 pencil 里保存 `DESIGN/kata-helper.pen`），然后回复「提交」，我来提交这一轮设计变更。

3. **等「提交」**：用户没回复「提交」就**不要提交**（画布可能还在改）

## 2. 写 todo 的格式

沿用现有表格，编号接在最大号之后（**历史 #17–#35 已清空，新条从 #36 起**），**不复用、不跳号**：

```markdown
| 36 | 一句话说清改了什么（含关键数值/尺寸） | `frameId` 内 `节点名` |
```

要求：

- 一条 = 一个可独立验收的变更（能被对差器量到）
- 「画布位置」写 **frameId + 节点名**，用 `node DESIGN/pen-dump.cjs <frameId> --depth 6` 能定位
- 涉及颜色/间距时把变量名写出来（`$space-4`、`$dmg-magic`），实现侧才能落 token
- 新增/删除了资源（`DESIGN/kata-helper-assets/`）要单独提一句

反例（实现侧无法执行）：`| 36 | 样式优化 | 概览页 |`

## 3. 用户回复「提交」后

```bash
git status --short -- DESIGN/
git add -A -- DESIGN/
git commit -F "$env:TEMP/design-commit.txt"
```

提交消息模板：

```
design(<scope>): <一句话结论>

- 变更 #36：<摘要>（`frameId` 内 `节点名`）
- 变更 #37：<摘要>

画布：DESIGN/kata-helper.pen
用户确认：请保存 → 提交
```

`<scope>` 用屏名或区块名：`record` / `detail` / `events` / `timeline` / `settings` / `tokens`。

**只 `git add DESIGN/`**，绝不把 `src/` 混进来；也绝不 `git add -A .`。

## 4. 提交后回复

```
已提交 <hash>：<一句话>
todo 新增：#36 <摘要>、#37 <摘要>
等实现侧完成；他们实现后会直接从 todo 里删掉这两行（提交信息带 `todo #36`）。
```

## 5. 禁止

- 不修改 `src/`、`scripts/`、`docs/`（那是实现侧）
- 不重排/重编号已有条目（编号是两侧共用的契约）
- 不在用户没确认「提交」时提交
- 不把 `kata-helper-assets/`（已 gitignore 的资源缓存）当设计产物提交
