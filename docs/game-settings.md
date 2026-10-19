# 游戏设置速查

目标：读/改客户端本地的 `PersistedSettings.json`，做「配置快照 / 换号迁移 / 一键应用」。

> 完整方案、字段快照、逐键中文对照见
> `docs/archive/game-settings-snapshot.md`、`docs/archive/game-settings-experiment.md`、
> `docs/archive/lol-settings-zh.md`。

## 1. 文件在哪

`<游戏安装目录>/Game/Config/PersistedSettings.json`（账号相关部分还涉及 `Config/` 下按账号分的文件）

- 路径来自 LCU 的安装目录探测（`main/utils/lcu/installDir`）
- **写入前必须备份**，客户端运行中写入可能被覆盖 → 建议「退出客户端后应用」

## 2. 结构要点

- 顶层按分区：`files` / `game` / `input` / `performance` / `HUD` / `General` …
- 每个键是 `{ name, value }`，键名是英文（`MinimapScale`、`ShowCursor`…）
- 中文对照表在 `docs/archive/lol-settings-zh.md`

## 3. 当前能力

| 能力 | 状态 |
| --- | --- |
| 读取 + 展示（按分区折叠） | ✅ 已实现（设置页） |
| 导出/导入 JSON 快照 | ✅ |
| 写回（应用快照） | ⚠️ 需要客户端退出，且有被覆盖风险 → 只在用户显式确认后执行 |

## 4. 安全规则

1. 永远先备份到 `userData/backups/<timestamp>.json`
2. 只改白名单键（显示类），**不要**改输入/反作弊相关
3. 写回失败要能回滚（恢复备份）
