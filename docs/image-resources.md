# 图片资源速查

结论：**能用 DDragon 的全用 DDragon**（跟着客户端版本走），官方没有的（普攻 / 小兵 / 野怪 /
防御塔）自绘 SVG。

> 逐类实测（每张图的 URL、状态码、尺寸）见 `docs/archive/image-resources.md`。

## 1. 总表

| 资源 | URL 模板 | 尺寸 | 获取方式 |
| --- | --- | --- | --- |
| 英雄头像 | `ddragon/{ver}/img/champion/{alias}.png` | 128 | `getChampionIconUrl` |
| 技能 Q/W/E/R | `ddragon/{ver}/img/spell/{image.full}` | 64 | 读 `champion/{alias}.json` 的 `spells[].image.full`（**不能拼别名**） |
| 被动 | `ddragon/{ver}/img/passive/{passive.image.full}` | 64 | 同详情 JSON；**放 `spell/` 会 403** |
| 召唤师技能 | `ddragon/{ver}/img/spell/{spell.id}.png` | 64 | `summoner.json` |
| 装备 | `ddragon/{ver}/img/item/{id}.png` | 64 | LCU `items.json` 给 id→中文名 |
| 符文 | `ddragon/img/perk-images/{hit.icon}` | — | `DDRAGON_RUNE_IMG` |
| 地图 | `ddragon/{ver}/img/map/map11.png` | 512 | 本地副本 `assets/maps/map11.png` |
| 头像框 | `ddragon/{ver}/img/profileicon/{id}.png` | 300 | `getProfileIconUrl` |
| **分路图标** | CDragon `game/assets/ux/lol/rolequest_icon{top,jungle,mid,bot,support}32.png` | 32 | 已下载 `assets/lanes/`，白色描边可上色 |
| **段位徽章** | CDragon `plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/{tier}.png` | 80 | 已下载 `assets/tiers/`（**emerald 404**） |

## 2. 官方没有的（自绘）

`src/renderer/src/assets/icons/common/`，规格统一 **24 网格 / 2px 描边 / 圆角端点 / `stroke=currentColor`**：

| 文件 | 用途 |
| --- | --- |
| `basicattack.svg` | 普攻（DDragon `SummonerBasicAttack.png` = 403） |
| `minion.svg` | 小兵 |
| `monster.svg` | 野怪（大龙/小龙/石甲虫通用） |
| `turret.svg` | 防御塔 |

## 3. CSP 与版本号（两个必踩的坑）

1. **渲染层 `fetch` DDragon 会被 CSP 拦**（`script-src 'self'`）→
   版本号从 `useGameStore().version` 取，拿不到就走主进程 `window.api.request`
2. **没有版本号的 DDragon 路径 404**（`img/spell` / `img/item` 都要带版本），
   只有 `img/perk-images`、`api/versions.json` 不带版本

## 4. “图不出来”的排查顺序

```
1) 控制台是 403 还是 404？
   403 → 路径类型错（被动塞进 spell/、旧符文路径 img/rune/…）
   404 → 版本号没拿到 / 该 id 在 DDragon 不存在（新英雄、特效 id）
2) 元素上有没有 src？（组件里 getXxxIconUrl 返回空串会渲染成空 img）
3) 尺寸是否为 0（被 flex 压扁 / 父容器 display:none）
4) 是否 CSP 拦了请求（Network 面板里 blocked）
```

## 5. 已知缺口

- 装备「特效 id」（如 `xxxactive` 里的非基础 id）在 DDragon 没有图
- 段位徽章缺 `emerald`
- 峡谷真·小地图：CDragon 只有雾效/贴纸，没有底图 → 用 DDragon 的风格化预览图
