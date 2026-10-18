# 图片资源：头像 / 英雄 / 装备 / 技能 / 符文 / 段位徽章 是怎么拿到的

界面里所有**真实**图片（召唤师头像、英雄头像、装备、召唤师技能、**英雄技能与被动**、符文）都来自 **DDragon**；
LCU 只提供**文字数据**（中文名、金币、图标路径）。唯一的例外是**段位徽章**：DDragon 没有，
改为主进程按需下载 + 缓存 + 自定义协议（见 4.7）。这份文档说明这些分工、每类资源的拼 URL 规则、
以及"图不出来"时的排查顺序。

- 图标 URL 生成： [`src/renderer/src/store/game.ts`](../src/renderer/src/store/game.ts)（`getProfileIconUrl` / `getItemIconUrl` / `getSpellIconUrl` / `getPRuneIconUrl`）、
  [`src/renderer/src/utils/icons.ts`](../src/renderer/src/utils/icons.ts)（`getChampionIconUrl`）、
  [`src/renderer/src/utils/rank.ts`](../src/renderer/src/utils/rank.ts)（`rankEmblem`）
- 段位徽章链路： [`src/main/utils/emblems.ts`](../src/main/utils/emblems.ts)（下载 + 缓存 + `kata-emblem://` 协议）
- 数据拉取： [`src/renderer/src/api/ddragon/index.ts`](../src/renderer/src/api/ddragon/index.ts)（DDragon JSON）、
  [`src/renderer/src/api/game-data.ts`](../src/renderer/src/api/game-data.ts)（LCU 本地游戏数据）
- 时序与自愈： [`src/renderer/src/utils/connection.ts`](../src/renderer/src/utils/connection.ts) 的 `loadGameData()`
- 首字占位组件： [`src/renderer/src/components/ui/Avatar.vue`](../src/renderer/src/components/ui/Avatar.vue)

---

## 0. 一句话结论

| 来源 | 负责什么 | 为什么 |
| --- | --- | --- |
| **DDragon**（`https://ddragon.leagueoflegends.com`） | **全部图片** | `index.html` 的 CSP `img-src` 只放行了 ddragon；LCU 的 `/lol-game-data/assets/v1/...` 图片路径（如 `champion-icons/1.png`）**会被 CSP 拦掉** |
| **LCU**（`https://127.0.0.1:{appPort}`） | 中文名、英文别名、装备金币、符文 id 等**文本数据** | 本地资源，版本与客户端天然一致，不依赖外网、不需要代理 |

也就是说：**图走外网 DDragon，字走本地 LCU**。这也解释了为什么代理一挂，界面文字还在、图全没了。

---

## 1. 总表

| 资源 | 生成函数 | URL 模板 | 依赖的数据（先有才能出图） | 实测 |
| --- | --- | --- | --- | --- |
| 召唤师头像 | `getProfileIconUrl(iconId)` | `…/cdn/{version}/img/profileicon/{iconId}.png` | `version` | ✅ 15.7 KB |
| 英雄头像 | `getChampionIconUrl(championId)` | `…/cdn/{version}/img/champion/{DDragon 别名}.png` | `version` + `champion.json`（**id → 别名反查**） | ✅ 28.5 KB |
| 装备 | `getItemIconUrl(itemId)` | `…/cdn/{version}/img/item/{itemId}.png` | `version` | ✅ 7.1 KB |
| 召唤师技能 | `getSpellIconUrl(spellId)` | `…/cdn/{version}/img/spell/{spell.id}.png` | `version` + `summoner.json`（**数字 key → id 字符串**） | ✅ 6.4 KB |
| 英雄技能 Q/W/E/R | （待加）`getAbilityIconUrl(fileName)` | `…/cdn/{version}/img/spell/{fileName}` | `version` + `champion/{别名}.json` 的 `spells[].image.full` | ✅ 173/173 英雄 |
| 英雄被动 | （待加）`getPassiveIconUrl(fileName)` | `…/cdn/{version}/img/passive/{fileName}` | 同上，`passive.image.full` | ✅ 173/173 英雄 |
| 符文 / 符文系 | `runeVisual()`（对局页自建）/ `getPRuneIconUrl()`（未使用） | `…/cdn/img/{rune.icon}`（**不带版本**） | `runesReforged.json` | ✅ 51.1 KB |
| 段位徽章 | `rankEmblem(tier)` → `kata-emblem://emblem/{tier}.png` | **主进程按需下载 + 本地缓存**（见 4.7） | 无（不依赖 DDragon，也不打包） | ✅ 首次 1.2 s / 80 KB，之后离线 |
| 界面背景 | Vite 打包 | `assets/images/kata.webp` | 无 | ✅ 118 KB |

`{version}` = DDragon 当前版本号，实测 `16.20.1`（来自 `GET /api/versions.json` 的第一个元素）。

---

## 2. CSP：图片能加载的前提

```html
<!-- src/renderer/index.html -->
<meta http-equiv="Content-Security-Policy"
  content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
           img-src 'self' https://ddragon.leagueoflegends.com kata-emblem: https://127.0.0.1:64747 data:" />
```

| 指令 | 作用 |
| --- | --- |
| `img-src` | 决定 `<img src>` 和 **CSS `background-image`** 能用哪些来源。不在白名单里的图会被浏览器直接拦掉，**Network 面板里不出现请求**（这是和"404"最好区分的特征；自定义协议被拦时主进程的 `protocol.handle` 也不会被调用） |
| `'self'` | 打包进产物的图（`kata.webp`、svg） |
| `https://ddragon.leagueoflegends.com` | 所有游戏图（头像/英雄/装备/技能/符文） |
| `kata-emblem:` | **段位徽章**的自定义协议（主进程 `protocol.handle` 提供，见 4.7） |
| `https://127.0.0.1:64747` | ⚠️ **历史遗留**：全仓库搜不到任何代码在用这个端口（LCU 的端口是每次启动随机的 `appPort`，也不是 64747），推测是早期尝试本地图源时留下的 |
| `data:` | 预留给内联图，目前没有代码使用 |

> 换图源（比如改成走 LCU 的 `/lol-game-data/assets/v1/champion-icons/{id}.png`）必须同时改这一行，
> 而且要写死端口做不到（端口随机），得自定义协议或起本地中转 —— 这也是当初选择 DDragon 的原因。

---

## 3. 版本号从哪来、什么时候才有图

```
connect()（connection.ts）
  └─ loadGameData()
       ├─ getGameVersion() → /api/versions.json → gameStore.version = versions[0]
       └─ Promise.allSettled([ getSummonerSpell(), getPRunes(), getChampionInfo() ])
            → gameStore.summoner / gameStore.pRunes / championStore.champions
```

三个要点：

1. **所有 `getXxxIconUrl()` 在 `version` 为空时一律返回 `''`**（不是抛错）。返回空串 → `<Avatar>` 显示首字占位、`<img v-if="icon">` 干脆不渲染。
2. 拉不到就**保持空值**，页面自己降级；`startHealth()` 每 20 秒检查一次"游戏数据缺不缺"，缺了就重试 `loadGameData()`（这是把 `version` 补上的唯一自愈路径）。
3. 因此 **"图全都不出来" 的第一嫌疑永远是 `version` 没拿到**，而不是图片本身。典型触发：外网被代理挡住（见第 6 节）。

---

## 4. 逐类详解

### 4.1 召唤师头像（profileicon）

```ts
// store/game.ts
export function getProfileIconUrl(iconId?: number): string {
  if (!iconId || !gameStore.version) return ''
  return `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/profileicon/${iconId}.png`
}
```

- 数据源：`profileIconId` 来自 LCU（`/lol-summoner/v1/current-summoner`、`/lol-summoner/v2/summoners/puuid`、好友列表、`summoner-icons-by-puuids` 批量接口等）
- 调用点：`layout/Sidebar.vue`、`layout/TopBar.vue:374`、`views/settings/index.vue`、`views/record/index.vue:199`（看别人时换成对方的）、`views/rank/index.vue:278`、`views/game/useChampSelect.ts:434`（选人页队友/对手头像）
- ⚠️ `useChampSelect.ts:298` 有一份**内联的同样实现**（`profileIconUrl()`），和 store 里那个重复。改规则时要同步两处。

### 4.2 英雄头像（champion）—— 最容易踩的坑

DDragon 的英雄图**文件名是别名，不是数字 id**：

```
✅ https://ddragon.leagueoflegends.com/cdn/16.20.1/img/champion/Ahri.png    → 200
❌ https://ddragon.leagueoflegends.com/cdn/16.20.1/img/champion/103.png     → 403
```

所以必须先反查。反查表来自 `champion.json`（`/cdn/{version}/data/zh_CN/champion.json`，实测 195 KB）：

```jsonc
{ "data": { "Ahri": { "id": "Ahri", "key": "103", "name": "九尾妖狐", "title": "阿狸" } } }
//           ↑ 文件名/别名        ↑ 数字 id（和 LCU 的 championId 一致）
```

```ts
// utils/icons.ts —— 用数字 id 反查 data 的 key（别名）
const name = Object.keys(championStore.champions).find(
  (c) => championStore.champions[c]['key'] === id.toString()
)
if (!name || !gameStore.version) return ''
return `.../cdn/${gameStore.version}/img/champion/${name}.png`
```

注意事项：

- `championStore.champions` 是**整包**缓存的（一次 `champion.json` 全英雄），所以反查是内存里的 O(n)；没加载完就返回 `''`。
- `views/champions/index.vue:230` 另外包了一层 `championIcon()`，里面还有一句 `url.includes('undefined') ? undefined : url` 的**历史防御**——当前实现已经不会拼出 `undefined.png` 了，但这段防御留着无害。
- 顺带一个 DDragon 中文包的坑（不涉及图片，但同一个文件）：**中文的 `name` / `title` 与英文是反的** —— 英文 `name="Ahri"` / `title="the Nine-Tailed Fox"`，中文 `name="九尾妖狐"` / `title="阿狸"`。项目里英雄名优先取 LCU 网格的中文名，只有兜底才用 DDragon 的 `name`。

### 4.3 装备（item）

```ts
export function getItemIconUrl(itemId: number): string {
  if (!gameStore.version) return ''
  return `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/item/${itemId}.png`
}
```

- **这里用的就是数字 itemId，不需要反查**（`img/item/3031.png` 实测 200）。
- 装备的**名字和金币**不走 DDragon，而是 LCU 的 `/lol-game-data/assets/v1/items.json`（实测 870 条，含 `priceTotal`/`iconPath`；`iconPath` 那个字段**没用**，因为它是 LCU 路径，会被 CSP 拦）。
- 调用点：`MatchRow.vue`、`MatchDetail.vue`、`Scoreboard.vue`、`ChampionPanel.vue`（推荐出装）、`useChampSelect.ts:992`（拿不到图标就显示序号占位）、`useMatchDetail.ts:432`（6 件装备 + `item6` 饰品）。

### 4.4 召唤师技能（spell）

LCU 给的是**数字 spellId**（如 `4` = 闪现），DDragon 的图**文件名是字符串 id**（`SummonerFlash`），中间靠 `summoner.json` 的 `key` 字段搭桥：

```jsonc
{ "data": { "SummonerFlash": { "id": "SummonerFlash", "key": "4", "name": "闪现" } } }
//            ↑ 文件名                   ↑ 和 LCU 的 spell1Id/spell2Id 对应
```

```ts
// store/game.ts
const list = Object.values(gameStore.summoner?.data ?? {})
const spell = list.find((s) => s.key === spellId.toString())
if (spell && gameStore.version) return `.../cdn/${version}/img/spell/${spell.id}.png`
return ''
```

- `summoner.json` 没加载时返回 `''`（`store/game.ts` 的注释里专门记了这个：早期 `summoner` 初始值是 `{}`，`Object.values(undefined)` 会在 render 里抛错）。
- 调用点：`useMatchDetail.ts:402`（对局详情两个人的技能）、`useChampSelect.ts:687`。

### 4.5 英雄技能 Q/W/E/R + 被动（和召唤师技能**共用 `img/spell/` 目录**）

和召唤师技能不同，**文件名不能拼**，必须查英雄详情 JSON：

| | URL | 文件名来源 | 实测 |
| --- | --- | --- | --- |
| Q/W/E/R | `…/cdn/{version}/img/spell/{fileName}` | `champion/{别名}.json` → `spells[0..3].image.full` | 173/173 英雄全 200（64×64） |
| 被动 | `…/cdn/{version}/img/passive/{fileName}` | 同上 → `passive.image.full` | 173/173，64×64（Rengar 首测瞬时失败，重试即 200） |

**四个必须知道的坑**（都是 173 个英雄全量扫描出来的）：

1. **文件名不能靠别名推**：`{别名}{Q/W/E/R}.png` 只对 **111/173** 个英雄成立。老英雄是历史命名 ——
   艾尼维亚 Q = `FlashFrost.png`、机器人 Q = `RocketGrab.png`、诺手 Q = `DariusCleave.png`；
   还有 Wrapper 后缀 —— 亚索 Q = `YasuoQ1Wrapper.png`、阿兹尔 Q = `AzirQWrapper.png`。
   ⚠️ 连设计稿里那 6 个英雄都有 2 个中招（亚索、李青 = `LeeSinQOne/WOne/EOne.png`）。
   唯一可靠做法：读 `champion/{别名}.json` 的 `spells[].image.full`。
2. **被动在 `img/passive/`，不是 `img/spell/`**：`img/spell/Ahri_SoulEater2.png` → **403**，
   `img/passive/Ahri_SoulEater2.png` → 200。
3. **必须带版本号**：`cdn/img/spell/AhriQ.png` → **403**（这点和第 4.6 节的符文**相反**，符文才是无版本路径）。
4. **列表用的 `champion.json` 里没有技能字段**（只有 `image` 头像），技能只在详情 JSON（`champion/{别名}.json`）里。
   详情 JSON 每个约 10~30 KB × 173 个 → **按需拉 + 内存缓存，别全量预取**（和 `useMatchDetail` 的 `itemCache` 一个模式）。

**DDragon 给的客户端原图，没有画质损失**：`img/spell/AhriQ.png` 与 LCU 本地
`/lol-game-data/assets/ASSETS/Characters/Ahri/HUD/Icons2D/Icons_Ahri_Q.png`
**SHA256 完全相同**（`D4007421…`，都是 64×64 / 5,817 B）。所以没必要为了"更原始"去走 LCU（何况 LCU 图片会被 CSP 拦）。

**拿不到的**：客户端英雄详情里那张大的技能演示图（LCU JSON 的 `abilityVideoImagePath`，
形如 `champion-abilities/0103/ability_0103_Q1.jpg`）—— LCU 三个候选路径全 **400**、Community Dragon **404**。

代码骨架（沿用 4.4 的约定：缺数据返回 `''`，交给占位）：

```ts
// api/ddragon/index.ts
export const getChampionDetail = async <T>(alias: string): Promise<T> =>
  requestDdragon({ url: `/cdn/${gameStore.version}/data/zh_CN/champion/${alias}.json`, method: 'get' })

// store/game.ts
export function getAbilityIconUrl(fileName?: string): string {
  return fileName && gameStore.version
    ? `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/spell/${fileName}`
    : ''
}
export function getPassiveIconUrl(fileName?: string): string {
  return fileName && gameStore.version
    ? `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/passive/${fileName}`
    : ''
}
```

顺带：DDragon 的 `spells` 数组**按 Q/W/E/R 顺序**，173/173 都是 4 个（变身系 Elise/Jayce 也是 4 个，
两种形态的名字用 `/` 合并，如「神经毒素 / 剧毒之蜇」），所以不需要额外的 `spellKey` 映射
（LCU 那份 JSON 倒是显式给了 `spellKey: q/w/e/r`，但图片和 DDragon 是同一张）。

### 4.6 符文（rune）—— 唯一"不带版本"的图

符文图走 DDragon 的**无版本路径** `cdn/img/`（符文图在 DDragon 里是按 `perk-images/...` 目录发布的，不分版本）：

```ts
// useMatchDetail.ts（对局页自建，覆盖全部符文）
const DDRAGON_RUNE_IMG = 'https://ddragon.leagueoflegends.com/cdn/img'
icon: `${DDRAGON_RUNE_IMG}/${hit.icon}`   // hit.icon 形如 perk-images/Styles/Precision/Conqueror/Conqueror.png
```

数据来自 `GET /cdn/{version}/data/zh_CN/runesReforged.json`，结构是 **5 个符文系 → slots → runes**：

```jsonc
[ { "id": 8000, "name": "精密", "icon": "perk-images/Styles/7201_Precision.png",
    "slots": [ { "runes": [ { "id": 8010, "name": "征服者",
                              "icon": "perk-images/Styles/Precision/Conqueror/Conqueror.png" } ] } ] } ]
```

三个必须知道的点：

1. **`gameStore.pRunes` 存的是"5 个符文系"这个数组**，不是扁平符文列表。所以对局页在 `useMatchDetail.ts:249` 自建了一个 `runeIndex: Map<perkId, …>`，把系 + 每个 slot 里的符文都塞进去，才能用 `perk0..perk5`（基石/小符文 id）取到名字和图标。
2. **`store/game.ts` 的 `getPRuneIconUrl(perkId)` 只匹配符文系的 id**（`.find((p) => p.id === perkId)`，没有展开 `slots`），传基石 id（如 8010）会返回 `''`。而且**全仓库没有任何地方调用它**——真正在用的是上面那个 `runeIndex`。要么补上 slots 展开，要么删掉，别让它继续误导人。
3. ⚠️ **`getPRunes()` 里的版本号是硬编码的 `15.16.1`**（[`api/ddragon/index.ts:48`](../src/renderer/src/api/ddragon/index.ts#L48)），而当前游戏版本是 `16.20.1`。实测两个版本都能 200（`15.16.1` 35.5 KB / `16.20.1` 36.2 KB），所以图还能出来，但**拿到的是 15.16.1 的符文名单**——新符文、改名、图标调整都会滞后。建议改成 `gameStore.version`（当前版本的 `runesReforged.json` 实测存在）。

### 4.7 段位徽章（唯一"不打包、也不走 DDragon"的资源）

徽章**不在打包产物里**，也不再从 DDragon 取（DDragon 根本没有段位徽章）。链路是：

```
渲染层 <img src="kata-emblem://emblem/gold.png">
   └─ 主进程 protocol.handle('kata-emblem')        src/main/utils/emblems.ts
        ├─ 命中 userData/emblems/gold.png 且未过期 → 直接返回本地文件
        └─ 否则 net.fetch 从 Community Dragon 下载（重试 3 次）→ 落盘 → 返回
```

```ts
// utils/rank.ts
const EMBLEM_TIERS = { IRON: 'iron', …, CHALLENGER: 'challenger' }
export function rankEmblem(tier?: string | null): string {
  const asset = EMBLEM_TIERS[tier?.toUpperCase() ?? '']
  return asset ? `kata-emblem://emblem/${asset}.png` : ''
}
```

为什么是 Community Dragon（这是逐个实测排除后的唯一选择）：

| 来源 | 段位徽章 | 实测 |
| --- | --- | --- |
| Riot Data Dragon | ❌ | `img/ranked-emblem/*`、`img/emblem/*` 全 **403** |
| LCU 本地 assets | ❌ | `ranked-emblem/emblem-gold.png` → **400 `Failed to serve`**（但 `champion-icons/1.png` 是 200，说明服务本身支持图片） |
| 腾讯官方 CDN | ❌ | [官方清单](https://lol.qq.com/cguide/Guide/PublicResources/Images.html)只有 LOGO/皮肤/炫彩/英雄/道具；猜的段位路径全 404 |
| 101 数据站 | ❌ | 纯 JS 应用，没有公开图片接口 |
| **Community Dragon** | ✅ 10 个 | 实测全部可取（32.9 KB ~ 230 KB） |

工程上必须注意的三点（都在 `src/main/utils/emblems.ts` 里处理了）：

1. **CDragon 有偶发失败**（实测同一张图连击 12 次失败 1 次，首批 6 张挂了 4 张）→ 下载重试 3 次；
   有旧缓存时更新失败就继续用旧的，绝不让图变成空白。
2. **用 Electron 的 `net.fetch` 而不是 axios** —— axios 会自动吃 `HTTP_PROXY`/`HTTPS_PROXY` 环境变量
   （就是本项目外网请求踩过的那个坑），`net.fetch` 走 Chromium 网络栈，实测把 `HTTP_PROXY` 指到死端口也能正常下载。
3. **缓存 14 天 TTL**，过期后在下次请求时**静默更新**（失败仍用旧图）；设置页的"清除缓存"会一起删掉
   `userData/emblems`，成为"换赛季想立刻换图"的手动入口。

拿不到图时（首次离线 / CDragon 挂了），`<img>` 触发 error，记录页会退回 `shield` 图标占位（`failedEmblems`），不留裂图。

> 另一个坑：**这两个源的路径历史上变过**（CDragon 现在是
> `.../global/default/images/ranked-emblem/emblem-{tier}.png`，旧版是 `.../global/default/ranked-emblem/`，两者现在都还能 200）。
> 万一以后 404，先来这里核对路径和文件名。

### 4.8 其它本地图

| 资源 | 位置 | 用途 |
| --- | --- | --- |
| `kata.webp`（118 KB） | `assets/images/` | `layout/index.vue` 的 `background-image`（赤刃主题壁纸） |
| `resources/icon.png`（35 KB） | 仓库根 `resources/` | 应用图标（`main/index.ts` 的 `icon` asset） |

> `assets/images/rank/`（10 张段位徽章，4.89 MB）**已删除** —— 改成 `kata-emblem://` 按需下载，见 4.7。

**界面上的小图标不走图片文件**：`components/AppIcon.vue` 用的是 **`@lucide/vue` 的 SVG 组件**（按 `home` / `radio` / `trophy` 这类 kebab-case 名字查注册表，查不到就画一个虚线占位方块）。所以下面这些是**没人引用的遗留文件**，别误以为它们在用：

| 遗留文件 | 说明 |
| --- | --- |
| `assets/icons/sider/*.svg`、`assets/icons/options/*.svg` | 脚手架时期的图标；全仓库没有任何代码引用（既没有路径引用，也没有 `#icon-*` sprite 引用） |
| `assets/images/logo-public.png`（19 KB） | 没有任何代码引用 |
| `assets/electron.svg`、`assets/wavy-lines.svg` | electron-vite 模板自带，未引用 |
| `vite-plugin-svg-icons` 配置 + `virtual:svg-icons-register` | `electron.vite.config.ts:21` 仍在把上面那些 svg 打成 sprite 并注入 DOM，但**没有任何组件用 `#icon-*`** —— 属于可以整体删掉的死配置 |

---

### 4.8 地图底图（事件「查看位置」用）

| 用途 | URL | 实测 |
| --- | --- | --- |
| 峡谷地图预览图 | `https://ddragon.leagueoflegends.com/cdn/{version}/img/map/map11.png` | 200 · 69KB · **512×512** |

- 这是**客户端同款的「地图预览图」**（风格化，带河道/两座基地，没有车道细节），
  拿来当「事件位置」小窗的底图够用
- 已下载到 `src/renderer/src/assets/maps/map11.png`（Riot 素材，走 DDragon 官方 CDN）
- 想要带车道纹理的**真·小地图**：DDragon 没有；CommunityDragon 的
  `game/assets/maps/info/map11/` 只有 fog/装饰件（`2dlevelminimap_*_sticker.png`、
  `fogofwaroverlay*.png`、`grasstint*.png`），没有基础底图。要真图得从客户端本地
  `/lol-game-data/assets/` 里取，或自行拼装

**坐标变换**（LCU 事件里的 `position` 是峡谷世界坐标，实测 x/y 各约 0~15000）：

```
px = x / 15000 * 512
py = 512 - (y / 15000) * 512      // 世界坐标 y 向上，图片 y 向下
```

校验：蓝方基地 ≈ (400,400) → (13.6, 498) 落在图**左下**；红方 ≈ (14000,14000) → (478, 34) 落在**右上** —— 与地图朝向一致。

### 4.9 资源可达性清单（2026-01 实测）

逐类实测过的结果，**避免以后重复踩 403/404**：

| 资源 | URL 模板 | 实测 | 尺寸 | 说明 |
| --- | --- | --- | --- | --- |
| 英雄头像 | `ddragon …/img/champion/{别名}.png` | ✅ 200 | 128×128 | 已在用 |
| 英雄技能 Q/W/E/R | `ddragon …/img/spell/{image.full}` | ✅ 200 | 64×64 | 文件名必须读详情 JSON |
| **英雄被动** | `ddragon …/img/passive/{passive.image.full}` | ✅ 200 | 64×64 | **目录是 passive，塞 spell 会 403** |
| 召唤师技能 | `ddragon …/img/spell/{spell.id}.png` | ✅ 200 | 64×64 | 走 summoner.json 映射 |
| 装备 | `ddragon …/img/item/{itemId}.png` | ✅ 200 | 64×64 | 已在用 |
| 头像框 | `ddragon …/img/profileicon/{id}.png` | ✅ 200 | 300×300 | 尺寸偏大，列表里按需缩 |
| 地图 | `ddragon …/img/map/map11.png` | ✅ 200 | 512×512 | 已在用（风格化预览图） |
| 符文 | `ddragon …/img/perk-images/{hit.icon}`（无版本号段） | ✅ 200 | — | 应用里已有常量 DDRAGON_RUNE_IMG |
| **分路图标** | `communitydragon/latest/game/assets/ux/lol/rolequest_icon{top,jungle,mid,bot,support}32.png` | ✅ 200 | 32×32 | **已下载到 `src/renderer/src/assets/lanes/`**，白色描边图，可上色 |
| **段位徽章** | `communitydragon/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/{tier}.png` | ✅ 200 | 80×80 | 已下载 iron/bronze/silver/gold/platinum/diamond/master/grandmaster/challenger |
| 段位徽章·**emerald** | 同上 `emerald.png` | ❌ 404 | — | 翡翠段位这张缺，需另找（或自绘） |
| **普攻图标** | — | ❌ 无 | — | DDragon 无（`img/spell/SummonerBasicAttack.png` = **403**）；`ux/common/basicattack.png` = 404；`ux/lol/lol_ingame_hit.png` 是 1024×512 的**命中特效图集**，不能当图标 → 建议用项目内 SVG `swords` 兜底 |
| 峡谷真·小地图 | `maps/info/map11/*` | ❌ 仅装饰件 | — | 只有 fog/贴纸/草色，没有基础底图 |

**结论**：分路图标与段位徽章能拿到（CommunityDragon）；**普攻图标官方没有**，
这是唯一需要自绘/用 SVG 兜底的一类。

## 5. 图片的加载与缓存链路

```
游戏图（DDragon）
  <Avatar :src> / <img :src>  →  Chromium 网络栈（渲染进程）
                                   ├─ 走系统代理（Electron 默认读系统代理设置；项目没有 setProxy）
                                   └─ 落 Electron 的 HTTP 磁盘缓存（userData/Cache）

段位徽章（kata-emblem://）
  <img :src>  →  主进程 protocol.handle  →  userData/emblems/{tier}.png（自己管 TTL）
```

- DDragon 的图**不经过主进程 axios**，所以不受 `HTTP_PROXY` 环境变量/`no_proxy` 那套逻辑影响，而是受 **Windows 系统代理**影响 —— 两者可能是同一个代理，但机制不同。
- 徽章走的是**主进程下载**（`net.fetch`，同样不受环境代理影响）+ 自己的缓存文件，不依赖 Chromium 的 HTTP 缓存。
- 设置页的"缓存"卡统计 `Cache / Code Cache / GPUCache / DawnCache / blob_storage / emblems`（`app:cacheStats`），"清缓存"走 `session.defaultSession.clearCache()` + 删 `emblems` 目录（`main/index.ts`）。清掉之后图片会重新下。
- 实测 DDragon 的图片响应**没有 `Cache-Control`**，但有 `ETag`（`Server: AmazonS3`）—— 所以由 Chromium 的启发式缓存 + 条件请求（`If-None-Match` → 304）决定，不会每次都完整重下，但也别指望它像带 `max-age` 那样稳定。

---

## 6. "图不出来"的排查顺序

按嫌疑从大到小：

| # | 症状 | 原因 | 怎么确认 |
| --- | --- | --- | --- |
| 1 | **图全空、但文字正常**（占位是首字/空白） | `gameStore.version === ''`：`/api/versions.json` 没拉到（代理、断网、DDragon 慢） | 看 `connection.ts` 的 `loadGameData` 是否成功；或看设置页有没有版本号。**这就是之前 `https_proxy` 挂掉那次的症状** |
| 2 | 部分图缺失、控制台有 CSP 报错、**Network 里没有该请求** | 用了不在 `img-src` 里的域名（例如 LCU 的 `assets/v1` 路径） | DevTools Console 搜 `Content Security Policy` |
| 3 | 图 403 | **路径拼错**（DDragon 对不存在的图片返回 **403 而不是 404**）。典型：英雄用了数字 id、版本号是错的（`cdn/0.0.0/...` 也是 403）、**技能图标用别名拼**（只对 111/173 个英雄成立）、**被动图放进了 `img/spell/`**（应在 `img/passive/`） | curl 一下 URL（见下） |
| 4 | 只有符文/英雄名不对 | `runesReforged.json` 硬编码 15.16.1；或英雄反查没命中（`champions` 没加载完） | 看 `pRunes` / `championStore.champions` 的长度 |
| 5 | 图片偶发不刷新 | 磁盘缓存里的旧图 | 设置页「清缓存」 |
| 6 | **只有段位徽章是 shield 占位** | 首次下载失败（CDragon 抽风 / 断网 / 被墙），或 `kata-emblem:` 不在 CSP 里 | 看 `userData/emblems/` 有没有 `{tier}.png`；主进程日志里有 `[emblems] … 取图失败` |

### 快速验证 URL（不需要开客户端）

```powershell
$ver = (Invoke-RestMethod 'https://ddragon.leagueoflegends.com/api/versions.json')[0]
# 逐条看状态码：200 = 正常；403 = 路径/版本不对
foreach ($u in @(
  "https://ddragon.leagueoflegends.com/cdn/$ver/img/profileicon/29.png",
  "https://ddragon.leagueoflegends.com/cdn/$ver/img/champion/Ahri.png",
  "https://ddragon.leagueoflegends.com/cdn/$ver/img/item/3031.png",
  "https://ddragon.leagueoflegends.com/cdn/$ver/img/spell/SummonerFlash.png",
  "https://ddragon.leagueoflegends.com/cdn/$ver/img/spell/AhriQ.png",      # 英雄技能
  "https://ddragon.leagueoflegends.com/cdn/$ver/img/passive/Ahri_SoulEater2.png",  # 被动（注意目录）
  'https://ddragon.leagueoflegends.com/cdn/img/perk-images/Styles/Precision/Conqueror/Conqueror.png'
)) {
  $r = Invoke-WebRequest $u -SkipHttpErrorCheck
  "{0}  {1,7} B  {2}" -f $r.StatusCode, $r.RawContentLength, $u
}
```

---

## 7. 已知问题 / 可以改的地方

1. **`getPRuneIconUrl` 是死代码且逻辑不完整**（只覆盖 5 个符文系，无调用方）。要么展开 `slots`，要么删除，避免以后有人用它取基石图标拿到空串。
2. **符文数据版本硬编码 `15.16.1`**，应改成 `gameStore.version`（实测当前版本有该文件）。
3. **`useChampSelect.ts:298` 与 `store/game.ts` 的头像 URL 逻辑重复**，可合并。
4. **`Avatar.vue` 没有加载失败兜底**：它只在 `src` 为空时显示首字，没有 `@error`；一旦 URL 拼错（403）或 ddragon 被拦，就会出现裂图而不是降级占位。加一个 `@error="failed = true"` 就能统一降级（段位徽章已经在记录页这么做了，见 `failedEmblems`）。
5. `index.html` 的 `img-src` 里 `https://127.0.0.1:64747` 无人使用，可清理（或明确标注为"预留本地图源"）。
6. ~~段位徽章 10 张共 4.89 MB 直接进包~~ → **已改为 `kata-emblem://` 按需下载 + 缓存**（见 4.7），产物里不再有这些 png；`assets/images/rank/` 已删除。
7. **一批死资源/死配置可以清掉**：`assets/icons/**`、`assets/images/logo-public.png`、`assets/electron.svg`、`assets/wavy-lines.svg`，以及 `electron.vite.config.ts` 里的 `vite-plugin-svg-icons` + `main.ts` 的 `virtual:svg-icons-register`（没有任何组件用 sprite）。
8. 召唤师头像的 URL 规则在 `store/game.ts` 和 `useChampSelect.ts:298` 各写了一份，改规则时容易漏。
9. 徽章图源是**个人第三方站点**（Community Dragon 首页自己在挂"服务器老化、靠捐赠"的公告）。如果哪天它挂了：缓存里的图还能继续用，新段位会退回 shield 占位；届时的备选是把 `BASE` 换成自建镜像或从客户端 wad 解包后随包分发。
10. **英雄技能图标目前只有方案、还没有代码**（见 4.5）：要加 `getChampionDetail()` + `getAbilityIconUrl()` / `getPassiveIconUrl()`，
    并给详情 JSON 做**按需拉取 + 内存缓存**（173 个英雄全量预取没必要）。设计稿那页「1–18 级逐级方块」
    现在用的还是 `views/match/mock.ts` 里的字母方块，真图标（64×64）已经在 `DESIGN/kata-helper-assets/abilities/` 里备好了。

---

## 8. 相关文档

- 推荐出装 / 推荐符文的图标来源讨论：[`docs/champion-build-runes-api.md`](champion-build-runes-api.md)（那里也记了 LCU 的 `iconPath` 为什么不能用）
- 外网请求与代理的坑：[`docs/lcu-game-timeline-api.md`](lcu-game-timeline-api.md) 第 9 节
- DDragon 数据接口：[`docs/api.md`](api.md)
