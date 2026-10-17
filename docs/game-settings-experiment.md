# 换号配置实验 · 操作手册

> 生成时间：2026-10-17 21:21
> 快照目录：`C:\Users\Administrator\AppData\Roaming\kata-helper\game-settings-snapshots\20261017-212138-pre-switch`

## 一、为什么做这个实验

目标：验证「**文件替换**能不能把游戏内设置完整还原」（LCU 只能覆盖 146 个持久化键里的 ~94 个，不够）。

本机已实测的部分：

| 结论 | 证据 |
| --- | --- |
| 配置文件位置 | `E:\WeGameApps\英雄联盟\Game\Config\`（`game.cfg` / `input.ini` / `PersistedSettings.json`） |
| 换号会丢什么 | 只有 `PersistedSettings.json` 里标「服务端持久化」的 **146 键 / 14 分区**；画质、分辨率等是本机设置，换号不丢 |
| 手改 `game.cfg` 会不会被客户端覆盖 | **不会** —— 改 `ShadowQuality=4→3` 后跑 `PATCH`+`POST /save` 两轮，文件仍是 3 |
| LCU 写入 | `PATCH /lol-game-settings/v1/game-settings` 与 `/input-settings` = 200（合并语义）；`POST /lol-game-settings/v1/save` = 200 并落盘 |

**唯一没验的**：换号登录时，客户端是否用「新账号的服务端设置」覆盖 `game.cfg`。这决定了「应用快照」的正确时机。

## 二、快照内容（已保存）

| 文件 | 大小 | SHA256（前 16 位） |
| --- | --- | --- |
| `game.cfg` | 5,579 B | `CC619F97E8FBBF7B` |
| `input.ini` | 7,741 B | `53D0C6752D6FFB92` |
| `PersistedSettings.json` | 59,743 B | `A9A7688897895858` |

来源账号：**夏福涛#32170**（Lv.645，puuid `aea6fc9d…`）

## 三、换号后请重点核对的设置（人工可查）

| 设置 | 快照值 | 在客户端哪里看 |
| --- | --- | --- |
| 分辨率 | 2560 × 1440 | 设置 → 画面 |
| 阴影质量 | 4（很高） | 设置 → 画面 |
| 环境/特效/角色质量 | 都是 4 | 设置 → 画面 |
| 帧率上限 | 60（`Highlights.VideoFrameRate`） | 设置 → 画面 |
| 主音量 | 0.39 | 设置 → 音频 |
| 小地图左右 | 左侧（`FlipMiniMap=0`） | 设置 → 界面 |
| 聊天缩放 | 100 | 设置 → 界面 |
| 经验飘字 | 关（`Experience_Enabled=0`） | 设置 → 界面 → 飘字 |
| 伤害飘字 | 开 | 设置 → 界面 → 飘字 |
| 快速信号键 | `Alt + 左键`（`evntPlayerPing`） | 设置 → 热键 |

> 建议你换号后**先看一眼这几项**（记下来），我替换后再看一次，就能判断是否生效。

## 四、实验步骤

1. **（已完成）** 保存快照 + 指纹
2. **你：换号登录**（登出 → 换另一个号进客户端）→ **通知我**
3. **我：先诊断**（不动手）——
   - 比对三个文件的 SHA256 是否变化 → 判断客户端是否覆盖
   - 读 `game.cfg` 的上面那几项 → 看新账号的默认值是什么
   - 用 LCU 读新账号的 `game-settings`（7 分区）
4. **我：替换**（带回滚）——
   - 先把新账号现状存成「还原点」快照
   - 覆盖 `game.cfg` + `input.ini`
   - `POST /lol-game-settings/v1/save`（让客户端把这套上传到新账号的服务端）
   - 回读 SHA256 校验 = 快照一致
5. **你：核验**——
   - 客户端 → 设置 → 画面/音频/界面，对照第三节的表格
   - 有条件的话**进一局训练模式**看游戏内 HUD、飘字、按键
6. 结论：一致 = 文件替换方案成立；不一致 = 我们改用 LCU+文件混合，或调整应用时机（如客户端关闭时写）

## 五、回滚方式（随时可用）

```powershell
# 把当前（新账号）配置先备份，再覆盖回快照
$cfg = 'E:\WeGameApps\英雄联盟\Game\Config'
$snap = 'C:\Users\Administrator\AppData\Roaming\kata-helper\game-settings-snapshots\20261017-212138-pre-switch'
Copy-Item "$snap\game.cfg" "$cfg\game.cfg" -Force
Copy-Item "$snap\input.ini" "$cfg\input.ini" -Force
```

（`PersistedSettings.json` 不在回滚范围内 —— 它是客户端生成的镜像，不建议手写。）

## 六、风险提示

- 应用时**不要在游戏进行中**（下次进游戏才生效）
- 应用后**不要立刻登出**，否则客户端可能用服务端旧设置覆盖回来
- 国服 WeGame 侧有 `pallas_*.ini` 之类的额外注入，实测若发现画质被重置，我会记录到方案里
