---
id: kata-helper
title: 卡特助手
summary: 英雄联盟对局助手：战绩查询、对局详情、设置快照与恢复、选人助手与悬浮小窗，数据来自真实客户端。
category: 桌面应用
catalog: work
order: 4
featured: 1
recommend: true
accent: clay
icon: https://static.10coding.com/works/assets/icon-kata-helper.png
cover: https://static.10coding.com/works/assets/cover-kata-helper-v2.jpg
platforms:
  - Windows
  - 桌面
tags:
  - Electron
  - Vue 3
  - TypeScript
  - 英雄联盟
  - LCU
  - 数据可视化
date: 2026-12-14
lang: 中文
version: 1.0.1
actions:
  - label: GitHub
    icon: github
    href: https://github.com/ALiuYiLin/KataHelper
  - label: 下载安装包
    icon: link
    href: https://github.com/ALiuYiLin/KataHelper/releases/latest
tabs:
  - 概览
  - 功能
  - 技术栈
---

一个把《英雄联盟》客户端里的数据整理成可读界面的桌面助手：战绩列表从真实对局开始，点开能看到 10 人数据、伤害构成、出装与时间线；选人阶段可以直接看推荐出装、符文和对方阵容。

::::tabs
:::tab
## 概览

![卡特助手 · 战绩查询](https://static.10coding.com/works/assets/cover-kata-helper-v2.jpg)

做这个项目的出发点很简单：客户端里明明有数据，但想看清楚「这局为什么赢 / 输」要翻好几个界面。卡特助手把 LCU（客户端本地 REST）和 SGP（官方私有接口）的数据收拢到同一个窗口里，用统一的口径展示。

**数据都来自真实客户端**，不是截图或 mock：

- **LCU**：当前召唤师、对局列表、选人会话、好友与最近队友、客户端设置
- **SGP**：整页对局摘要（一次请求带 10 人 stats / 分路 / 伤害）
- **Data Dragon**：英雄、技能、装备、符文图标与游戏版本
- **101 数据站**：英雄胜率 / 登场率 / 分路统计

界面是 Electron 原生窗口：无边框顶栏、Windows 材质背景、可置顶的悬浮小窗，主题跟窗口一起换。

### 对局详情

点开任意一场真实对局，五个 tab 各有各的视角：

![概览](https://static.10coding.com/works/assets/shot-kata-helper-overview-v2.jpg)

**概览**：双方队伍、禁用、战略点、10 人记分板、伤害条。

![构建](https://static.10coding.com/works/assets/shot-kata-helper-build-v2.jpg)

**构建**：技能加点、装备购买顺序、符文。

![事件](https://static.10coding.com/works/assets/shot-kata-helper-events-v2.jpg)

**事件**：击杀 / 团战时间轴，击杀者、受害者、助攻与「伤害明细」入口。

![时间线](https://static.10coding.com/works/assets/shot-kata-helper-timeline-v2.jpg)

**时间线**：金币差、经验差、伤害曲线（ECharts），可切换数据类型与对比对象。

![详尽](https://static.10coding.com/works/assets/shot-kata-helper-details-v2.jpg)

**详尽**：全部选手的完整数据表，按分组逐项展开。

### 其他页面

![英雄数据](https://static.10coding.com/works/assets/shot-kata-helper-champions-v2.jpg)

**英雄数据**：国服 101 数据站的胜率 / 登场率 / 禁用率 / 梯队，本地每日快照算涨跌与走势。

![排行榜](https://static.10coding.com/works/assets/shot-kata-helper-rank-v2.jpg)

**排行榜**：巅峰榜单、好友排名、段位分布与我的排名。

![自动化](https://static.10coding.com/works/assets/shot-kata-helper-automation-v2.jpg)

**自动化**：自动接受对局、自动交换位置、自动禁用 / 选择英雄、对局结束点赞、自动导入符文、自动关闭客户端等规则。

**为什么做成桌面端**：LCU 和 SGP 的凭据只在客户端运行时可发现，token 必须留在主进程；Electron 同时满足「读本地客户端」和「做原生窗口」两件事。
:::
:::tab
## 功能

**战绩查询**

- 对局列表：胜负、英雄、双招 / 符文、KDA、伤害占比、补刀、经济、装备、标签
- 每行右侧展开整局 10 人名单（蓝 / 红两列），点任意玩家可查他的战绩
- 队列筛选、分页、采集模式；列表直接消费真实对局，训练 / 异常对局按真实字段展示

**对局助手**

- 选人阶段识别己方 / 对方阵容，推荐出装、符文与召唤师技能
- 悬浮小窗：无边框、置顶、不占任务栏，游戏内也能看

**游戏设置快照与恢复**

这是项目里比较特有的一块：把「当前账号的游戏内设置」整个存下来，换号或重装后一键搬回去。

![游戏设置快照](https://static.10coding.com/works/assets/shot-kata-helper-snapshot-v2.jpg)

- 保存范围覆盖 **视频 / 按键映射 / HUD / 音频 / 聊天** 五组，按需勾选
- 应用前会自动生成一条「应用前」还原点；写坏了随时回滚
- 详情弹窗按分组对比「当前 vs 快照」，只高亮有差异的项
- 支持导出 / 导入 `.kata-snapshot` 文件，换机也能搬；导入时校验客户端版本
- 快照只存本机，不上传、不同步

**设置与外观**

- 深色 / 浅色 / 赤刃 / 红刃 / 暗金 5 套主题（同一套 token，切换只改 `data-theme`）
- 界面密度、客户端设置、自动化开关
:::
:::tab
## 技术栈

- **桌面**：Electron 37 + electron-vite（main / preload / renderer 三份构建）
- **前端**：Vue 3 + TypeScript + Pinia + vue-router
- **样式**：Tailwind CSS v4 + shadcn-vue / reka-ui；设计 token 集中在 `styles/tokens.css`
- **图表**：ECharts 6（时间线 / 伤害构成）
- **主进程**：LCU 客户端（自签证书）、SGP 请求（token / 子区 / 401 重试都在主进程）、凭据发现（lockfile / 进程 / 日志）
- **安全边界**：SGP / LCU token 不下发渲染层，渲染层只通过 IPC / 包化 surface 取数据
- **数据源**：LCU、SGP、Data Dragon、101 数据站、Community Dragon
- **打包**：electron-builder（Windows 安装包）
- **设计**：`.pen` 设计稿 → 代码里的 token / 组件，逐帧对差
:::
::::
