# 英雄联盟游戏设置：配置文件键名 → 中文名对照

> 用途：快照详情面板（`fAd8B` Panel 3）里把 `General.Width` / `evtPushToTalk` 这类键翻译成玩家看得懂的中文。
> 实现：`src/renderer/src/views/settings/gameSettingsLabels.ts`

## 一、为什么需要人工对照

我把安装目录翻了一遍，配置文件里**只有键名和值，没有任何本地化字段**：

| 路径 | 内容 |
| --- | --- |
| `Game/Config/game.cfg` | 20 个分区、`ShadowQuality=4` 这类键值，纯 ASCII |
| `Game/Config/input.ini` | 237 个热键事件，`evtPushToTalk=[x]` |
| `Game/Config/PersistedSettings.json` | 上面两个文件的服务端持久化镜像（146 个白名单键） |
| `LeagueClient/DATA/CFG/defaults/SettingsToPersist.json` | 只列分区名，无中文字段 |
| `Game/DATA/cfg/*` | 默认值的副本，同样无中文 |

所以中文名只能按**国服客户端 UI 的用词**对照；热键的事件名出自
[LoL Wiki · Controls and Hotkeys](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys)
的 **Config File Event Name** 列（官方文件格式说明也在那一页）。

## 二、画面与通用（`[General]` / `[Performance]`）

对应客户端：**设置 → 画面**

| 键 | 中文名 | 值翻译 |
| --- | --- | --- |
| `General.Width` / `Height` | 分辨率（宽 / 高），详情里合并成一行「分辨率」 | `2560×1440` |
| `General.CursorScale` | 鼠标指针缩放 | 小数 3 位 |
| `General.WaitForVerticalSync` | 垂直同步 | 开 / 关 |
| `General.ThemeMusic` | 主题音乐 | 开 / 关 |
| `General.CameraMode` | 镜头模式 | — |
| `General.CameraLockMode` | 镜头锁定方式 | — |
| `General.CameraZoomOnMouseScroll` | 滚轮缩放镜头 | 开 / 关 |
| `General.OffsetEdgepanSpeed` | 边缘平移速度 | 小数 |
| `General.LearnSpellOnCast` | 施法时学习技能 | 开 / 关 |
| `General.SnapCameraOnRespawn` | 重生时镜头归位 | 开 / 关 |
| `General.ShowCursorLocator` | 显示光标定位 | 开 / 关 |
| `General.RelativeTeamColors` | 相对队伍颜色 | 开 / 关 |
| `General.PredictMovement` | 移动预测 | 开 / 关 |
| `General.OSXMouseAcceleration` | 鼠标加速（macOS） | 开 / 关 |
| `General.TargetChampionsOnlyAsToggle` | 只以英雄为目标（开关式） | 开 / 关 |
| `Performance.ShadowQuality` | **阴影质量** | 1–5 → 很低 / 低 / 中 / 高 / 极高 |
| `Performance.CharacterQuality` | **角色质量** | 同上 |
| `Performance.EnvironmentQuality` | **环境质量** | 同上 |
| `Performance.EffectsQuality` | **特效质量** | 同上 |
| `Performance.FrameCapType` | **帧率上限**（档位） | — |
| `Performance.EnableFXAA` | 抗锯齿（FXAA） | 开 / 关 |
| `Performance.EnableGrassSwaying` | 草丛摆动 | 开 / 关 |
| `Performance.EnableHUDAnimations` | 界面动画 | 开 / 关 |
| `Performance.AutoPerformanceSettings` | 自动调整画面 | 开 / 关 |

## 三、界面与 HUD（`[HUD]` / `[FloatingText]` / `[LossOfControl]`）

对应客户端：**设置 → 界面**

| 键 | 中文名 | 值翻译 |
| --- | --- | --- |
| `HUD.GlobalScale` | **界面缩放** | 百分比 |
| `HUD.MinimapScale` | **小地图缩放** | 百分比 |
| `HUD.FlipMiniMap` | **小地图在右侧** | 开 / 关 |
| `HUD.ShowTimestamps` | 显示时间戳 | 开 / 关 |
| `HUD.ShowSummonerNames` | 显示召唤师名 | — |
| `HUD.ShowAllChannelChat` | 显示全频道聊天 | 开 / 关 |
| `HUD.NumericCooldownFormat` | 冷却时间格式 | — |
| `HUD.ShowFPSAndLatency` | 显示 FPS 与延迟 | 开 / 关 |
| `HUD.MinimapOpacity` | 小地图不透明度 | 小数 |
| `HUD.MinimapEnableAllTimers` | 小地图显示全部计时 | 开 / 关 |
| `HUD.ShowAutoAttackRangeIndicatorLine` | 显示普攻距离线 | 开 / 关 |
| `HUD.ShowLastHitAssist` | 补刀提示 | 开 / 关 |
| `HUD.ChatScale` | 聊天框缩放 | 小数 |
| `HUD.ObjectiveVoteScale` | 决策投票缩放 | 小数 |
| `HUD.ShowTeamFramesOnLeft` | 队友头像在左侧 | 开 / 关 |
| `HUD.DeathRecapScale` / `NativeOffsetX/Y` | 死亡回放缩放 / 水平位置 / 垂直位置 | 小数 |
| `FloatingText.Damage_Enabled` | **伤害飘字** | 开 / 关 |
| `FloatingText.Heal_Enabled` | 治疗飘字 | 开 / 关 |
| `FloatingText.Experience_Enabled` | 经验飘字 | 开 / 关 |
| `FloatingText.Gold_Enabled` | 金币飘字 | 开 / 关 |
| `FloatingText.Level_Enabled` | 等级飘字 | 开 / 关 |
| `FloatingText.Dodge_Enabled` | 闪避飘字 | 开 / 关 |
| `FloatingText.Invulnerable_Enabled` | 无敌飘字 | 开 / 关 |
| `FloatingText.ManaDamage_Enabled` | 法力伤害飘字 | 开 / 关 |
| `FloatingText.Score_Enabled` | 得分飘字 | 开 / 关 |
| `FloatingText.Special_Enabled` | 特殊飘字 | 开 / 关 |
| `FloatingText.EnemyDamage_Enabled` | 敌方伤害飘字 | 开 / 关 |
| `FloatingText.QuestReceived_Enabled` | 任务飘字 | 开 / 关 |
| `LossOfControl.LossOfControlEnabled` | 失控提示 | 开 / 关 |
| `LossOfControl.ShowSlows` | 显示减速 | 开 / 关 |

## 四、音频（`[Volume]` / `[Voice]`）

对应客户端：**设置 → 音频**

| 键 | 中文名 | 值翻译 |
| --- | --- | --- |
| `Volume.MasterVolume` | **主音量** | 百分比 |
| `Volume.MusicVolume` | 音乐音量 | 百分比 |
| `Volume.AnnouncerVolume` | 播报音量 | 百分比 |
| `Volume.AmbienceVolume` | 环境音量 | 百分比 |
| `Volume.SFXVolume` | 音效音量 | 百分比 |
| `Volume.VoiceVolume` | 语音音量 | 百分比 |

## 五、聊天 / 商店 / 无障碍 / 回放

| 键 | 中文名 | 值翻译 |
| --- | --- | --- |
| `Chat.EnableChatFilter` | **聊天过滤**（屏蔽不当语言） | 开 / 关 |
| `TFTChat.EnableChatFilter` | 云顶聊天过滤 | 开 / 关 |
| `TFTHUD.EnableChat` | 云顶聊天 | 开 / 关 |
| `ItemShop.InvertDisplayOrder` | 反转显示顺序 | 开 / 关 |
| `ItemShop.InventoryPanelPinned` | 固定装备面板 | 开 / 关 |
| `ItemShop.ConsumablesPanelPinned` | 固定消耗品面板 | 开 / 关 |
| `ItemShop.BootsPanelPinned` | 固定鞋类面板 | 开 / 关 |
| `ItemShop.CurrentTab` | 默认页签 | — |
| `Accessibility.ColorContrast` | 对比度 | — |
| `Accessibility.ColorBrightness` | 亮度 | — |
| `Accessibility.ColorLevel` | 色阶 | — |
| `Accessibility.ColorGamma` | 伽马 | — |
| `ColorPalette.ColorPalette` | 色盲模式 | — |
| `Replay.ShowReplayTimeControls` | 回放时间控制 | 开 / 关 |
| `Replay.ShowReplayScoreboard` | 回放计分板 | 开 / 关 |
| `Replay.EnableDirectedCamera` | 自动导播镜头 | 开 / 关 |
| `Replay.MinimapBackgroundOpacity` / `MinimapMapOpacity` | 小地图背景 / 地图不透明度 | — |

## 六、热键（`[GameEvents]` / `[HUDEvents]` / `[Quickbinds]` / `[WASD]`）

对应客户端：**设置 → 热键**。事件名来自 LoL Wiki 的 Config File Event Name 列。

| 事件 | 中文名 |
| --- | --- |
| `evtSmartCastSpell1..4` | **快捷施法 Q / W / E / R** |
| `evtSmartCastWithIndicatorSpell1..4` | 快捷施法（带指示器）Q / W / E / R |
| `evtSmartPlusSelfCastSpell1..4` | 快捷施法 + 自我施法 Q / W / E / R |
| `evtSelfCastSpell1..4` | 自我施法 Q / W / E / R |
| `evtCastSpell1..4` | 施法 Q / W / E / R |
| `evtLevelSpell1..4` | 升级 Q / W / E / R |
| `evtSmartCastSummonerSpell1..2` | 召唤师技能 1 / 2（快捷施法） |
| `evtUseItem1..7` | 使用装备 1–7 |
| `evtSmartCastItem1..7` | 装备 1–7（快捷施法） |
| `evtPlayerPing` | **快速信号**（默认 Alt + 左键） |
| `evtPlayerPingDanger` | 危险信号 |
| `evtPlayerPingOnMyWay` | 正在路上 |
| `evtPlayerPingAssistMe` | 请求支援 |
| `evtPlayerPingFallback` | 撤退信号 |
| `evtPushToTalk` | **按键说话** |
| `evtPushToTalkTeam` | 队伍按键说话 |
| `evtOpenShop` | 打开商店 |
| `evtOpenChat` / `evtOpenChatAll` | 打开聊天 / 打开全体聊天 |
| `evtChatHistory` | 聊天记录 |
| `evtPlayerAttackMoveClick` | 快捷攻击移动 |
| `evtPlayerMoveClick` | 移动 |
| `evtPlayerHoldPositionClick` | 原地待命 |
| `evtToggleCameraLock` | 锁定镜头 |
| `evtCenterChampion` | 视角回到英雄 |
| `evtEmote` / `evtShowOff` | 表情 / 展示成就 |
| `evtMakeScreenShot` | 截图 |
| `evtTargetChampionsOnly` | 只以英雄为目标 |
| `evtPracticeTool*` | 训练工具 · 原事件名（拆驼峰显示） |

未收录的事件统一显示成 **`键位 · Push To Talk Team`**（去掉 `evt` 前缀 + 拆驼峰），
不会出现裸的 `evtXxx`。

## 七、值的本地化规则

| 原始值 | 显示 |
| --- | --- |
| `0` / `1`（布尔类键） | 关 / 开 |
| `1`–`5`（画质类键） | 很低 / 低 / 中 / 高 / 极高 |
| `0.3900`（音量类键） | 39% |
| `0.7200000286102295`（float32 噪声） | 0.72（保留 3 位小数） |
| `true` / `false`（LCU 回读） | 与 `1` / `0` 视为同一值，不当作差异 |
