# 游戏设置快照 · 功能设计与实现方案

> 状态：**设计定稿，待实现**
> 调研与实验：2026-10-17（国服 WeGame 客户端，真实换号实测，结论见第 2 节）
> 相关记录：[换号配置实验](game-settings-experiment.md)

---

## 1. 背景与目标

### 1.1 用户问题

英雄联盟主播经常**换号开播**。换一个号，游戏内设置（分辨率、画质、音量、HUD 缩放、鼠标缩放、飘字、聊天、物品商店、按键…）就回到新号的默认值，每次都要重新配一遍，很费时间。

根因（实测确认）：**游戏设置是账号级、持久化在服务端的**。登录时客户端把该账号的服务端设置写进本地配置文件，覆盖上一个号的设置。

### 1.2 目标

| 目标 | 说明 |
| --- | --- |
| **一键快照** | 把当前账号的**全部**游戏内设置存成本地快照（不只是 LCU 能读到的那部分） |
| **一键应用** | 换号登录后，选一个快照点「应用」，游戏内设置立刻恢复到快照状态 |
| **可逆** | 应用前自动留还原点；任何时候能退回应用前的状态 |
| **可验证** | 应用后给出逐项比对结果（哪些键一致、哪些被拒），不靠「感觉生效了」 |
| **账号级持久** | 应用后同步到当前账号的服务端设置，下次登录不回退 |

### 1.3 非目标

- 不做「跟着账号自动应用」的守护进程（第一版靠手动点击）
- 不修改 `PersistedSettings.json`（客户端自动生成，见 6.4）
- 不做跨设备同步（快照只存本机）

---

## 2. 结论摘要（可行性已实测）

> **可实现，且不需要替换文件。** 用 LCU 的 `PATCH /lol-game-settings/v1/game-settings` 与 `/input-settings` 可以写入**任意分区、任意键**（包括 GET 响应里完全没有的），再用 `POST /lol-game-settings/v1/save` 落盘并同步到该账号服务端。

换号实测（夏福涛#32170 → 犀利哥#56399）结果：

| 验证项 | 结果 |
| --- | --- |
| 换号后配置文件是否变化 | **全部 3 个文件都被改写**，`game.cfg` 有 14 处设置不同 |
| 纯文件替换是否够 | **不够** —— 客户端 save 时会用内存态重写 `game.cfg`，把 LCU 未覆盖的键改回 |
| LCU PATCH 能否写未暴露的键 | **能**（`ShowAllChannelChat` / `NumericCooldownFormat` 回显+落盘均正确） |
| LCU PATCH 能否写未暴露的分区 | **能**（`Replay` 7/7、`ItemShop` 7/7、`Accessibility` 4/4、`ColorPalette` 1/1、`TFTHUD` 1/1、`Chat` 5/5、`TFTChat` 2/2） |
| 全量还原结果 | `game.cfg` **语义 100% 一致**（仅剩 `1` vs `1.0000` 格式差异）；按键 **220/221** |
| 客户端内存态 | 应用后即为快照值（`MasterVolume 0.39` / `GlobalScale 0.47` / `CursorScale 0.72`…） |
| 服务端持久化 | `PersistedSettings.json` 写入 `0.39`/`0.47`/`0.72` → 新号从此记住 |

---

## 3. 调研结果（实现依据）

### 3.1 配置文件在哪

| 区服 | 路径 |
| --- | --- |
| **国服 / WeGame**（本机实测） | `<安装目录>\Game\Config\`，如 `E:\WeGameApps\英雄联盟\Game\Config` |
| 国际服 / Riot 客户端 | `%LOCALAPPDATA%\Riot Games\League of Legends\Config\` |

目录内与本功能相关的文件：

| 文件 | 大小（实测） | 作用 | 我们是否写 |
| --- | --- | --- | --- |
| `game.cfg` | 5.5 KB | **游戏内设置本体**（20 个分区，含持久化的 14 个） | ❌ 不写（用 PATCH） |
| `input.ini` | 7.5–7.7 KB | **按键**（6 个分区 / 221 键） | ❌ 不写（用 PATCH） |
| `PersistedSettings.json` | 60–68 KB | 客户端生成的**服务端持久化镜像**（头部写明「不建议编辑」） | ❌ 只读，绝不写 |
| `SettingsToPersist.json` | 4.9 KB | 客户端自带白名单：`Game.cfg` 14 分区 + `Input.ini` 全部 | ❌ 只读 |

**安装目录怎么找**（复用现有 `src/main/utils/lcu.ts`）：

1. 用户手动指定（`userData/lcu-path.json`）
2. 各盘符常见路径：`<盘>:\Riot Games\League of Legends`、`<盘>:\WeGameApps\*`
3. 从 LCU 凭证来源反推（`_LeagueClientUx.log` 所在目录 → 上级 = 安装目录）

> ⚠️ `/lol-patch/v1/products/league_of_legends/state` 在国服返回 **404**，不能用它拿 `installDirectory`。

### 3.2 谁会写这些文件（实测时序）

```
登录（换号）
  └─ 客户端从服务端拉取该账号设置
       └─ 重写 game.cfg / input.ini / PersistedSettings.json   ← 换号丢设置就发生在这
进游戏
  └─ 游戏进程读 game.cfg + input.ini
游戏结束
  └─ 游戏进程写回 game.cfg（会话内改的设置）
客户端 save（POST /lol-game-settings/v1/save）
  ├─ 有改动时：用【客户端内存态】重写 game.cfg + PersistedSettings.json
  └─ 无改动时：不写盘（实测 mtime 不变）
```

**关键推论**：`客户端内存态` 是权威。只替换文件、不改内存态 → 下一次 save 就被冲掉。

### 3.3 换号到底丢什么

`SettingsToPersist.json` 声明服务端持久化的范围，实测 `PersistedSettings.json` 内含 **146 个键 / 14 个分区**：

| 分区 | 持久化键数 | 分区 | 持久化键数 |
| --- | --- | --- | --- |
| HUD | 63 | Volume | 16 |
| General | 28 | FloatingText | 12 |
| ItemShop | 7 | Chat | 5 |
| Accessibility | 4 | Replay | 2 |
| LossOfControl / Voice / TFTChat | 2 / 2 / 2 | ColorPalette / Performance / TFTHUD | 1 / 1 / 1 |

**换号时实测的 14 处差异**（可作为验收基准）：

```
[General] Width/Height          2560×1440 → 1920×1080
[General] CursorScale           0.72 → 1.04
[General] ThemeMusic            1 → 0
[HUD]     GlobalScale           0.47 → 1.00
[HUD]     ShowSummonerNames     1 → 2
[HUD]     ShowTimestamps        1 → 0
[HUD]     ShowAllChannelChat    0 → 1
[HUD]     NumericCooldownFormat 2 → 1
[Volume]  MasterVolume          0.39 → 1.00
[Volume]  MusicVolume           0.75 → 0.40
[Volume]  AnnouncerVolume       0.50 → 0.75
+ 3 处纯格式（1 vs 1.0000）
```

> 注意：分辨率 / 画质这类键**不在**持久化白名单里，属于「本机设置」，换号**不丢**。
> 但为了「快照即完整」，快照仍然全量采集（见 4.3）。

### 3.4 LCU 能力矩阵（实测）

| 端点 | 方法 | 结果 | 说明 |
| --- | --- | --- | --- |
| `/lol-game-settings/v1/game-settings` | GET | 200，2.5 KB | **只返回 7 个分区**（FloatingText / General / HUD / LossOfControl / Performance / Voice / Volume） |
| `/lol-game-settings/v1/game-settings` | **PATCH** | 200 | **合并语义**（只改送上去的键），**接受任意分区/键**，返回更新后全量 |
| `/lol-game-settings/v1/game-settings` | PUT / POST | 405 | 不支持 |
| `/lol-game-settings/v1/input-settings` | GET | 200，6.4 KB | 5 个分区（GameEvents / HUDEvents / Quickbinds / ShopEvents / WASD） |
| `/lol-game-settings/v1/input-settings` | **PATCH** | 200 | 同上，合并 + 接受任意键 |
| `/lol-game-settings/v1/save` | **POST** | 200 `true` | 落盘 + 同步服务端；**无改动时不写盘** |
| `/lol-settings/v1/account/lol-game-settings` | GET | 200 `{data:null}` | 账号级云设置容器（本功能用不到） |

**PATCH 合并语义实测**：只送 `{ Volume: <当前值> }`，其余 6 个分区逐字节不变（`changedSections: []`）。

### 3.5 为什么不走「纯文件替换」

实测流程与结果：

```
1. 覆盖 game.cfg + input.ini（= 快照）
2. POST /save                       → 文件没被改回（哈希仍 = 快照）
3. PATCH 几个内存态键 + POST /save  → 客户端【用内存态重写 game.cfg】
   ├─ ShowAllChannelChat    0 → 1   （被改回）
   └─ NumericCooldownFormat 2 → 1   （被改回）
```

结论：文件替换只能覆盖「客户端内存里没有变化的那部分」，不能作为主方案。
**只能作为兜底**（针对 PATCH 被拒的个别键，见 6.3）。

---

## 4. 功能设计

### 4.1 用户流程

```
① 换号前（或任意时刻）
   设置 → 游戏设置快照 → 「保存当前设置为快照」→ 填名字（默认「<账号名> · <时间>」）

② 换号登录后（客户端已连上）
   设置 → 游戏设置快照 → 选中快照 → 「应用」
   ├─ 弹确认框：列出「将修改 N 项」+「应用前会自动保存还原点」
   ├─ 应用中：进度（读取 → PATCH 游戏设置 → PATCH 按键 → save → 回读校验）
   └─ 完成：报告「游戏设置 146/146 项一致 · 按键 220/221 项一致 · 1 项被拒（按键说话）」

③ 后悔了
   同一列表里点「还原点（自动）」→ 应用 → 回到应用前的状态
```

### 4.2 界面设计

放在**设置页**，一个新卡片「游戏设置快照」（与「自动化」风格一致）。

```
┌──────────────────────────────────────────────────────────────┐
│ 🎛  游戏设置快照                                    [保存当前] │
│    把当前账号的游戏内设置存成本地快照，换号后一键恢复          │
├──────────────────────────────────────────────────────────────┤
│ 名称                    来源账号        时间        大小       │
│ ──────────────────────────────────────────────────────────── │
│ 直播用 · 高画质         夏福涛#32170    10-17 21:21  60 KB   │
│                                        [应用] [详情] [删除]   │
│ 还原点 · 应用前（自动）  犀利哥#56399   10-17 21:25  67 KB   │
│                                        [应用] [详情] [删除]   │
└──────────────────────────────────────────────────────────────┘
```

**状态与禁用规则**

| 状态 | 「应用」按钮 |
| --- | --- |
| 客户端未连接（LCU 不可用） | 禁用，提示「需要先启动客户端」 |
| 对局进行中（`gameflow.phase === 'InProgress'`） | 禁用，提示「对局结束后再应用」 |
| 采集中 / 正在应用 | 禁用 |
| 快照文件损坏 / 版本不兼容 | 禁用并标红 |

**「详情」抽屉**：分区级统计（HUD 63 键 / Volume 16 键…）+ 与当前值的差异列表（最多展示 30 条）+ 按键差异。

### 4.3 快照数据结构

存 `userData/game-settings/<id>/`：

```jsonc
// meta.json
{
  "id": "20261017-212138",              // 目录名 = id
  "label": "直播用 · 高画质",
  "kind": "manual",                     // manual | restore-point
  "createdAt": 1760700000000,
  "sourceAccount": {                    // 采集时的账号（仅展示用）
    "gameName": "夏福涛",
    "tagLine": "32170",
    "puuid": "aea6fc9d-…",
    "summonerLevel": 645
  },
  "clientVersion": "16.20.1",           // 采集时的客户端版本
  "counts": { "gameSettings": 146, "inputSettings": 221, "sections": 14 },
  "files": {                            // 原始文件指纹（仅诊断用，不参与应用）
    "game.cfg": { "sha256": "…", "size": 5579, "mtime": 1760700000000 },
    "input.ini": { "sha256": "…", "size": 7741, "mtime": 1760700000000 }
  }
}

// settings.json —— 应用时真正 PATCH 的内容
{
  "gameSettings": {                     // 由 game.cfg 解析，14 个持久化分区
    "General":   { "CursorScale": "0.7200", "ThemeMusic": "1", … },
    "HUD":       { "GlobalScale": "0.4700", "ShowSummonerNames": "1", … },
    "Volume":    { "MasterVolume": "0.3900", … },
    "Chat": { … }, "ItemShop": { … }, "Accessibility": { … },
    "Replay": { … }, "ColorPalette": { … }, "TFTHUD": { … },
    "TFTChat": { … }, "FloatingText": { … }, "LossOfControl": { … },
    "Performance": { … }, "Voice": { … }
  },
  "inputSettings": {                    // 由 input.ini 解析
    "GameEvents": { "evntPlayerPing": "[Alt][Button 1]", … },
    "Quickbinds": { … }, "HUDEvents": { … },
    "ShopEvents": { … }, "WASD": { … },
    "PracticeToolEvents": { … }
  },
  // 可选：采集时的 LCU 视图（客户端 schema 里的 7 分区），用于「差异来自哪一层」的诊断
  "lcuView": { "gameSettings": { … }, "inputSettings": { … } }
}
```

### 4.4 应用流程（含校验与兜底）

```
apply(snapshotId):
  0. 前置检查
     - LCU 可用？gameflow.phase 不是 InProgress？
     - 快照存在且可解析？
     - 自动生成还原点快照（kind=restore-point，label「还原点 · 应用前（自动）」）★ 失败则中止
  1. 读取现状：LCU GET game-settings / input-settings + 解析 game.cfg / input.ini
  2. 计算差异：diff = snapshot 与现状的逐键比较（按分区/键名）
     - 若 diff 为空 → 直接返回「已一致，无需应用」
  3. PATCH game-settings（只送 diff 里的键；值是字符串，按原样送）
     - 200 → 继续；405/5xx → 记录错误并按分区继续（尽量多成功）
  4. PATCH input-settings（同上）
  5. POST /save（落盘 + 同步服务端）
  6. 回读校验
     - LCU GET 两接口：逐键比对
     - 解析 game.cfg / input.ini：逐键比对（归一化 `1` vs `1.0000`、`[ ]` vs `<Unbound>`）
  7. 生成报告：{ gameSettings: {ok, mismatched[]}, inputSettings: {ok, mismatched[]},
                 rejected: [{section, key, want, got}] }
  8. 若存在 rejected 且用户开启「文件兜底」→ 写文件 + 提示「需重启客户端生效」
```

**兜底策略（可选开关）**

| 情况 | 处理 |
| --- | --- |
| PATCH 后回读不一致（如 `evtPushToTalk`） | 记录到 `rejected`；若开启兜底：把该键写进 `game.cfg`/`input.ini` 并提示重启客户端 |
| 快照版本与当前客户端版本不同 | 允许应用，但顶部警告「快照来自 16.20，当前 16.21，可能有新键未覆盖」 |
| 快照里有、当前客户端已删除的键 | 跳过并计入 `skipped`（不报错） |

### 4.5 边界与错误处理

| 场景 | 行为 |
| --- | --- |
| 客户端未启动 | 快照可列表/删除；「保存」与「应用」禁用（需要 LCU 读账号 + 写设置） |
| 对局进行中 | 「应用」禁用 |
| 换号进行中（`gameflow.phase === 'Reconnect'` / 客户端重启） | 提示稍后重试 |
| `game.cfg` 不存在（从没进过游戏） | 保存快照时只存 LCU 视图，并在 UI 标「不完整」 |
| 磁盘满 / 写快照失败 | 明确报错，不产出半成品（先写临时目录再原子重命名） |
| 快照数量过多 | 列表按时间倒序；自动还原点最多保留 5 个，超出删最旧的 |

---

## 5. 技术实现方案

### 5.1 模块划分

```
src/main/utils/gameSettings/
  paths.ts        配置目录定位（复用 lcu.ts 的 candidateInstallDirs）
  parse.ts        ini 解析 / 序列化（game.cfg、input.ini）+ 值归一化
  whitelist.ts    读取 SettingsToPersist.json（可选，用于标注「哪些键会被服务端记住」）
  snapshot.ts     采集 / 列表 / 删除 / 读 meta
  apply.ts        diff → PATCH → save → 回读校验 → 报告
  index.ts        对外导出
src/main/index.ts        ipcMain.handle 注册（约 8 个通道）
src/preload/index.ts     window.api.gameSettings.*
src/renderer/src/views/settings/GameSettingsSnapshotCard.vue   列表 + 操作
```

### 5.2 关键接口

```ts
// src/main/utils/gameSettings/types.ts
export interface SnapshotMeta {
  id: string
  label: string
  kind: 'manual' | 'restore-point'
  createdAt: number
  sourceAccount?: { gameName: string; tagLine: string; puuid?: string; summonerLevel?: number }
  clientVersion?: string
  counts: { gameSettings: number; inputSettings: number; sections: number }
  files?: Record<string, { sha256: string; size: number; mtime: number }>
  incomplete?: boolean
}

export interface SnapshotPayload {
  gameSettings: Record<string, Record<string, string>>
  inputSettings: Record<string, Record<string, string>>
  lcuView?: { gameSettings: unknown; inputSettings: unknown }
}

export interface ApplyReport {
  ok: boolean
  changed: number
  rejected: Array<{ section: string; key: string; wanted: string | null; got: string | null }>
  skipped: Array<{ section: string; key: string; reason: string }>
  verified: { gameSettings: boolean; inputSettings: boolean }
  durationMs: number
}
```

```ts
// 采集
export async function createSnapshot(input: {
  label: string
  kind: 'manual' | 'restore-point'
}): Promise<SnapshotMeta>

// 列表 / 详情 / 删除
export async function listSnapshots(): Promise<SnapshotMeta[]>
export async function readSnapshot(id: string): Promise<{ meta: SnapshotMeta; payload: SnapshotPayload }>
export async function removeSnapshot(id: string): Promise<void>

// 应用
export async function applySnapshot(id: string, options?: {
  saveRestorePoint?: boolean      // 默认 true
  fileFallback?: boolean          // 默认 false（写文件 + 提示重启）
}): Promise<ApplyReport>

// 预览差异（不写）
export async function previewDiff(id: string): Promise<{
  gameSettings: DiffEntry[]
  inputSettings: DiffEntry[]
}>
```

### 5.3 采集流程（伪代码）

```ts
async function createSnapshot({ label, kind }) {
  const dir = await resolveConfigDir()            // 第 3.1 节三种方式
  const gameCfgText = await readText(join(dir, 'game.cfg')).catch(() => '')
  const inputIniText = await readText(join(dir, 'input.ini')).catch(() => '')

  // 1) 文件 → 分区键值（这是「全量」，含 LCU 不暴露的 7 个分区）
  const gameSettings = parseIni(gameCfgText)      // 保留字符串原样
  const inputSettings = parseIni(inputIniText)

  // 2) 只保留服务端持久化白名单里的分区（可选，减少噪声；键数 146）
  const persisted = await readPersistWhitelist(dir)   // SettingsToPersist.json
  const filtered = pickSections(gameSettings, persisted)

  // 3) LCU 视图（诊断用；LCU 不可用则跳过）
  const lcuView = await lcuAvailable()
    ? { gameSettings: await lcuGet('/lol-game-settings/v1/game-settings'),
        inputSettings: await lcuGet('/lol-game-settings/v1/input-settings') }
    : undefined

  // 4) 账号信息 + 版本
  const me = await lcuGet('/lol-summoner/v1/current-summoner').catch(() => undefined)
  const version = await lcuGet('/lol-patch/v1/game-version').catch(() => undefined)

  // 5) 原子写盘
  const tmp = join(snapshotsRoot, `.tmp-${id}`)
  await mkdirp(tmp)
  await writeJson(join(tmp, 'meta.json'), meta)
  await writeJson(join(tmp, 'settings.json'), payload)
  await rename(tmp, join(snapshotsRoot, id))
}
```

### 5.4 应用流程（伪代码）

```ts
async function applySnapshot(id, { saveRestorePoint = true, fileFallback = false }) {
  assertLcuReady()
  const phase = await lcuGet('/lol-gameflow/v1/gameflow-phase')
  if (phase === 'InProgress') throw new UserError('对局进行中，结束后再应用')

  const { payload } = await readSnapshot(id)
  if (saveRestorePoint) await createSnapshot({ label: '还原点 · 应用前（自动）', kind: 'restore-point' })

  // --- 计算 diff（只送变化的键，避免无谓写盘） ---
  const live = await lcuGet('/lol-game-settings/v1/game-settings')
  const liveInput = await lcuGet('/lol-game-settings/v1/input-settings')
  const patchGame = diffOnly(live, payload.gameSettings)
  const patchInput = diffOnly(liveInput, payload.inputSettings)

  const rejected = []
  if (Object.keys(patchGame).length) {
    const res = await lcuPatch('/lol-game-settings/v1/game-settings', patchGame)
    if (!res.ok) throw new UserError('写入游戏设置失败：' + res.message)
  }
  if (Object.keys(patchInput).length) await lcuPatch('/lol-game-settings/v1/input-settings', patchInput)

  // --- 落盘 + 同步服务端 ---
  await lcuPost('/lol-game-settings/v1/save')

  // --- 回读校验（内存态 + 磁盘） ---
  const after = await lcuGet('/lol-game-settings/v1/game-settings')
  const afterInput = await lcuGet('/lol-game-settings/v1/input-settings')
  const disk = parseIni(await readText(join(await resolveConfigDir(), 'game.cfg')))
  for (const [section, kv] of Object.entries(payload.gameSettings)) {
    for (const [key, want] of Object.entries(kv)) {
      const got = after?.[section]?.[key] ?? disk?.[section]?.[key]
      if (!valuesEqual(got, want)) rejected.push({ section, key, wanted: want, got: got ?? null })
    }
  }
  // 按键同理

  // --- 可选兜底 ---
  if (fileFallback && rejected.length) {
    await patchIniFile('game.cfg', payload.gameSettings, rejected.filter(byGameCfg))
    await patchIniFile('input.ini', payload.inputSettings, rejected.filter(byInputIni))
    report.needsClientRestart = true
  }

  return report
}
```

### 5.5 值归一化（校验时必做，否则误报）

| 现象 | 归一化规则 |
| --- | --- |
| 数字 `1` vs `1.0000` | 两边都能 `parseFloat` 时按数值比较 |
| 空绑定 `[ ]` / `null` / `<Unbound>` | 统一视为「未绑定」 |
| 修饰键空格 `[Ctrl] [l]` vs `[Ctrl][l]` | 去掉 `]` 与 `[` 之间的空格 |
| 大小写 | 按原样比较（键名区分大小写） |

### 5.6 IPC 与 preload

```ts
// main
ipcMain.handle('gameSettings:create', (_e, label) => createSnapshot({ label, kind: 'manual' }))
ipcMain.handle('gameSettings:list', () => listSnapshots())
ipcMain.handle('gameSettings:read', (_e, id) => readSnapshot(id))
ipcMain.handle('gameSettings:remove', (_e, id) => removeSnapshot(id))
ipcMain.handle('gameSettings:preview', (_e, id) => previewDiff(id))
ipcMain.handle('gameSettings:apply', (_e, id, options) => applySnapshot(id, options))
ipcMain.handle('gameSettings:status', () => ({ ready: lcuConnected(), phase: gameflowPhase(), configDir: resolveConfigDir() }))
```

```ts
// preload
gameSettings: {
  create: (label: string) => ipcRenderer.invoke('gameSettings:create', label),
  list: () => ipcRenderer.invoke('gameSettings:list'),
  read: (id: string) => ipcRenderer.invoke('gameSettings:read', id),
  remove: (id: string) => ipcRenderer.invoke('gameSettings:remove', id),
  preview: (id: string) => ipcRenderer.invoke('gameSettings:preview', id),
  apply: (id: string, options?: ApplyOptions) => ipcRenderer.invoke('gameSettings:apply', id, options),
  status: () => ipcRenderer.invoke('gameSettings:status')
}
```

### 5.7 渲染层

- 「保存当前」按钮 → `create(label)` → 刷新列表（默认名字 `<账号名> · <HH:mm>`，可编辑）
- 列表项：名称 / 来源账号 / 时间 / 大小 / `[应用] [详情] [删除]`
- 「应用」→ 先 `preview(id)` 拿差异条数 → 确认框「将修改 42 项设置，并自动保存还原点」→ `apply(id)`
- 结果面板：`✓ 游戏设置 146/146 · 按键 220/221`，被拒项折叠展示（`section.key 期望 x 实际 y`）+ 「写文件兜底」按钮
- 空状态：「还没有快照。先点右上角『保存当前』。」

---

## 6. 关键技术细节与坑

### 6.1 PATCH 是合并语义

只改送上去的键；**但反过来说：快照里没有的键不会被清空**。
若用户中途删掉过某键，需要在 PATCH 里显式给空值，或接受「多出来的键保留」。
第一版策略：**只写差异键，不清空**（安全优先）。

### 6.2 一定要先读文件再 PATCH

`GET /game-settings` 只有 7 个分区，`Chat` / `ItemShop` / `Accessibility` / `Replay` / `ColorPalette` / `TFTHUD` / `TFTChat` 拿不到。
所以**快照必须从 `game.cfg` 解析**，LCU GET 只用于 diff 与诊断。

### 6.3 少数键 PATCH 会被拒（需要兜底）

实测被拒：

| 键 | 期望 | 结果 |
| --- | --- | --- |
| `GameEvents.evtPushToTalk` | `[x]` | `<Unbound>` |
| `GameEvents.evtPushToTalkTeam` | `[0]` | `null` |

推测是客户端对语音键做了占用/合法性校验。这类键只能靠文件兜底（写 `input.ini`）+ 提示重启客户端。

### 6.4 绝不写 `PersistedSettings.json`

文件头部写明「The settings in this file are persisted server-side. This file is generated automatically. Editing it is not recommended.」
它是客户端 save 的产物；我们要的是「通过 PATCH + save 让客户端自己生成它」。

### 6.5 时机

| 时机 | 是否可行 |
| --- | --- |
| 已登录目标账号 + 客户端在跑 | ✅ 推荐 |
| 对局进行中 | ❌ 禁止（可能导致游戏内设置错乱） |
| 客户端关闭 | ⚠️ 只能写文件（无 LCU），且下次登录会被覆盖 → 第一版不支持 |
| 换号前（上一个号） | ✅ 只用于「保存快照」 |

### 6.6 版本差异

客户端版本升级可能新增键。策略：

- 快照记录 `clientVersion`
- 应用时版本不一致 → 顶部黄条提示，但仍允许应用
- 当前客户端有、快照没有的键 → 保持现状（不重置）

---

## 7. 验收标准（用本次实测数据）

| 用例 | 期望 |
| --- | --- |
| 保存快照 | 生成目录 + `meta.json` + `settings.json`；`counts.gameSettings === 146`、`counts.inputSettings === 221` |
| 换号后应用 | 报告 `gameSettings 146/146`、`inputSettings 220/221`；被拒 1 项 = `evtPushToTalk` |
| 应用后磁盘 | `game.cfg` 与快照**逐键语义一致**（允许 `1` vs `1.0000`） |
| 应用后客户端 | `GET /game-settings` 的 7 分区 = 快照值 |
| 应用后服务端 | `PersistedSettings.json` 含快照里的音量/HUD 值 |
| 还原点 | 应用前自动生成；应用还原点可回到前一天的状态 |
| 对局中 | 「应用」按钮禁用，IPC 层也拒绝（双保险） |
| 无客户端 | 列表可用，保存/应用禁用并提示 |

---

## 8. 工作量拆分

| 里程碑 | 内容 | 预估 |
| --- | --- | --- |
| M1 | `paths` + `parse` + `snapshot`（采集/列表/删除）+ IPC + 设置页卡片（保存 & 列表 & 删除） | 1 轮 |
| M2 | `apply`（diff → PATCH → save → 校验 → 报告）+ 应用确认框 + 结果面板 + 自动还原点 | 1 轮 |
| M3 | `preview` 差异抽屉、文件兜底、版本提示、还原点自动清理（保留 5 个） | 0.5 轮 |
| M4 | 验证脚本（`scripts/verify-game-settings.mjs`：采集→改几个键→应用→比对）+ 文档 | 0.5 轮 |

---

## 9. 风险与限制

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 国服 WeGame 侧 `pallas_*.ini` 注入 | 个别设置可能被腾讯侧覆盖 | 已实测画质/音量不受影响；若发现再加针对性处理 |
| 客户端更新改变 schema | 新键未覆盖 | 版本提示 + 「当前客户端有、快照没有 → 保持现状」 |
| 极少数键 PATCH 被拒 | 个别设置不生效 | 报告里明示 + 可选文件兜底 |
| 用户在对局中应用 | 游戏内设置错乱 | 双重拦截（UI + IPC） |
| 快照被误删 | 无法恢复 | 还原点独立保留；删除需二次确认 |
| 反作弊/ToS | 用的是客户端自己的 LCU 接口，非注入、非改内存 | 只读写官方接口 + 只读文件 |

---

## 10. 附录：本次实测的原始数据

### 10.1 实验文件

| 快照 | 路径 | 用途 |
| --- | --- | --- |
| 夏福涛（切换前） | `userData/game-settings-snapshots/20261017-212138-pre-switch/` | 源快照 |
| 犀利哥（还原点） | `userData/game-settings-snapshots/20261017-212534-account2-restore/` | 回滚用 |

### 10.2 复现命令（开发期调试用）

```powershell
# 读游戏设置（7 分区）
npx electron scripts/probe-lcu-endpoints.cjs --call GET '/lol-game-settings/v1/game-settings'

# 读按键
npx electron scripts/probe-lcu-endpoints.cjs --call GET '/lol-game-settings/v1/input-settings'

# 安全写入探测（GET → 同内容 PATCH/POST）
npx electron scripts/probe-lcu-endpoints.cjs --replay PATCH '/lol-game-settings/v1/game-settings'

# 落盘
npx electron scripts/probe-lcu-endpoints.cjs --call POST '/lol-game-settings/v1/save'
```

### 10.3 实测结论快照

```
换号后：game.cfg 14 处差异 / input.ini 空绑定写法变化 / PersistedSettings 59.7KB → 67.6KB
纯文件替换：save 后被内存态覆盖（ShowAllChannelChat 0→1、NumericCooldownFormat 2→1）
PATCH 未暴露键：ShowAllChannelChat / NumericCooldownFormat 生效
PATCH 未暴露分区：Replay 7/7、ItemShop 7/7、Accessibility 4/4、ColorPalette 1/1、TFTHUD 1/1、Chat 5/5、TFTChat 2/2
PATCH input-settings：220/221（被拒 evtPushToTalk / evtPushToTalkTeam）
最终：game.cfg 语义 100% 一致；客户端内存态 = 快照值；PersistedSettings 已记录
```
