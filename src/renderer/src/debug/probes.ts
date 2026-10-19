/**
 * 对局详情的 5 个 tab 探针 + 主列表探针（**仅 dev 注册**）。
 *
 * 每个探针返回「设计稿会关心的那几项」：结构数量、关键几何、关键计算色、关键文案。
 * Step 2 的 `scripts/design-parity.mjs` 会把这里的输出与 `.pen` 帧里的规格逐项比对，
 * 所以**新增设计项时，先在这里加一行**——这是对差报告的覆盖面来源。
 *
 * 选择器与 `docs/archive/design-vs-implementation.md` 的「帧 ↔ 实现」表一一对应。
 */
import type { KataDebugApi, ProbeResult } from '@renderer/debug'

type DebugApi = KataDebugApi

function countAll(root: ParentNode, selector: string): number {
  return root.querySelectorAll(selector).length
}

function colors(api: DebugApi, selector: string, props: string[]): Record<string, string> | null {
  return api.style(selector, props)
}

function texts(root: ParentNode, selector: string, limit = 8): string[] {
  return [...root.querySelectorAll(selector)]
    .slice(0, limit)
    .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
}

/** 详情面板是否已打开（没打开时所有详情探针直接报 not-open，避免报一堆 null） */
function detailOpen(): boolean {
  return Boolean(document.querySelector('.detail'))
}

function base(): ProbeResult {
  return { open: detailOpen() }
}

/** 概览 tab（设计稿 i7WJ81） */
export function registerOverviewProbe(api: DebugApi): void {
  api.registerProbe('overview', () => {
    if (!detailOpen()) return { ...base(), tab: 'overview', hint: '详情面板未展开' }
    const row = document.querySelector('.detail .player')
    const rowChildren = row ? [...row.children].map((c) => Math.round(c.getBoundingClientRect().width)) : []
    return {
      ...base(),
      tab: 'overview',
      tabBar: api.rect('.detail__bar'),
      tabFontSize: api.style('.detail .segmented__item', ['font-size'])?.['font-size'] ?? null,
      replay: api.rect('.detail__replay'),
      replayFontSize: api.style('.detail__replay', ['font-size'])?.['font-size'] ?? null,
      tabs: countAll(document, '.detail .segmented__item'),
      tabIcons: countAll(document, '.detail .segmented__icon'),
      activeTab: (document.querySelector('.detail .segmented__item--active')?.textContent ?? '').trim(),
      teams: countAll(document, '.detail .team'),
      teamHead: api.rect('.detail .team__head'),
      teamBar: api.rect('.detail .team__bar'),
      teamResult: colors(api, '.detail .team__result', ['background-color', 'color']),
      teamName: colors(api, '.detail .team__name', ['color']),
      teamKda: colors(api, '.detail .team__kda', ['color']),
      teamGold: colors(api, '.detail .team__gold', ['color']),
      banLabel: colors(api, '.detail .team__bans-label', ['color']),
      ban: api.rect('.detail .ban'),
      banOpacity: api.style('.detail .ban', ['opacity'])?.['opacity'] ?? null,
      objectives: countAll(document, '.detail .obj'),
      objLabel: colors(api, '.detail .objectives__label', ['color']),
      objIcon: colors(api, '.detail .obj__icon', ['color']),
      objIconBox: api.rect('.detail .obj__icon'),
      objNum: colors(api, '.detail .obj b', ['color']),
      players: countAll(document, '.detail .player'),
      playerRow: api.rect('.detail .player'),
      avatar: api.rect('.detail .player .avatar'),
      cfgCols: countAll(document, '.detail .cfg__col'),
      spellIcons: countAll(document, '.detail .cfg__spell'),
      runeIcons: countAll(document, '.detail .cfg__rune'),
      cells: rowChildren,
      playerName: colors(api, '.detail .player .names__name', ['color']),
      playerRank: colors(api, '.detail .player .names__rank', ['color']),
      kdaKill: colors(api, '.detail .kda-row b:first-child', ['color']),
      kdaDeath: colors(api, '.detail .kda-row .kda-death', ['color']),
      kdaAssist: colors(api, '.detail .kda-row b:last-child', ['color']),
      kdaSub: colors(api, '.detail .kda-sub', ['color']),
      dmgDealt: colors(api, '.detail .dmg:not(.dmg--taken) .dmg__num', ['color']),
      dmgTaken: colors(api, '.detail .dmg--taken .dmg__num', ['color']),
      dmgSegs: countAll(document, '.detail .dmg__seg'),
      dmgBar: api.rect('.detail .dmg__bar'),
      dmgBarBg: colors(api, '.detail .dmg__bar', ['background-color']),
      csValue: colors(api, '.detail .cell--cs .cell__main', ['color']),
      csMeta: colors(api, '.detail .cell--cs .cell__sub', ['color']),
      goldValue: colors(api, '.detail .cell--gold .cell__main', ['color']),
      goldMeta: colors(api, '.detail .cell--gold .cell__sub', ['color']),
      items: countAll(document, '.detail .item'),
      itemBox: api.rect('.detail .item'),
      itemsRow: api.rect('.detail .items'),
      sampleTexts: texts(document, '.detail .team__kda', 2)
    }
  })
}

/** 事件 tab（设计稿 z56QY8） */
export function registerEventsProbe(api: DebugApi): void {
  api.registerProbe('events', () => {
    if (!detailOpen()) return { ...base(), tab: 'events', hint: '详情面板未展开' }
    const first = document.querySelector('.detail .ev:not(.ev--anchor)')
    return {
      ...base(),
      tab: 'events',
      anchor: api.rect('.detail .ev--anchor'),
      row: api.rect('.detail .ev:not(.ev--anchor)'),
      rows: countAll(document, '.detail .ev'),
      rail: api.rect('.detail .ev .ev__rail'),
      dot: api.rect('.detail .ev .ev__dot'),
      time: api.rect('.detail .ev .ev__time'),
      firstTime: (first?.querySelector('.ev__time')?.textContent ?? '').trim(),
      killerAvatar: api.rect('.detail .ev .ev__av'),
      assistAvatars: countAll(document, '.detail .ev .ev__av--assist'),
      chip: api.rect('.detail .ev .ev__chip'),
      chipBg: colors(api, '.detail .ev .ev__chip', ['background-color', 'color']),
      chipRadius: api.style('.detail .ev .ev__chip', ['border-radius'])?.['border-radius'] ?? null,
      nameFontSize: api.style('.detail .ev__name', ['font-size'])?.['font-size'] ?? null,
      names: texts(document, '.detail .ev__name', 3),
      victims: texts(document, '.detail .ev__victim', 3),
      tags: countAll(document, '.detail .ev__tag'),
      damageTags: countAll(document, '.detail .ev__damage-tag'),
      posTags: countAll(document, '.detail .ev__pos-tag')
    }
  })
}

/** 构建 tab（设计稿 d0Ve37） */
export function registerBuildsProbe(api: DebugApi): void {
  api.registerProbe('builds', () => {
    if (!detailOpen()) return { ...base(), tab: 'builds', hint: '详情面板未展开' }
    const squares = [...document.querySelectorAll('.detail .skill__sq')]
    const icons = squares
      .map((sq) => sq.querySelector('img'))
      .filter((img): img is HTMLImageElement => Boolean(img))
    return {
      ...base(),
      tab: 'builds',
      picker: countAll(document, '.detail .picker__av'),
      pickerAvatar: api.rect('.detail .picker__av'),
      meBadgeBox: api.rect('.detail .picker__me'),
      meBadge: (document.querySelector('.detail .picker__me')?.textContent ?? '').trim(),
      current: (document.querySelector('.detail .picker__current')?.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim(),
      skillSection: api.rect('.detail .skill'),
      skillSquare: api.rect('.detail .skill__sq'),
      skillCells: squares.length,
      skillIcons: icons.length,
      skillIconsLoaded: icons.filter((img) => img.complete && img.naturalWidth > 0).length,
      keyBadge: api.rect('.detail .skill__key'),
      keyBadgeBg: colors(api, '.detail .skill__key', ['background-color']),
      keyBadgeRadius: api.style('.detail .skill__key', ['border-radius'])?.['border-radius'] ?? null,
      maxOrder: (document.querySelector('.detail .section__note')?.textContent ?? '').trim(),
      buyIcons: countAll(document, '.detail .buy__icon')
    }
  })
}

/** 时间线 tab（设计稿 gSxRz） */
export function registerTimelineProbe(api: DebugApi): void {
  api.registerProbe('timeline', () => {
    if (!detailOpen()) return { ...base(), tab: 'timeline', hint: '详情面板未展开' }
    return {
      ...base(),
      tab: 'timeline',
      side: api.rect('.detail .side'),
      sideRows: countAll(document, '.detail .side__row'),
      sideRowBox: api.rect('.detail .side__row'),
      sideLabels: texts(document, '.detail .side__label', 3),
      chartCard: api.rect('.detail .timeline .chart'),
      chartHead: api.rect('.detail .chart__head'),
      chartTitleSize: api.style('.detail .chart__title', ['font-size'])?.['font-size'] ?? null,
      legendDot: api.rect('.detail .chart .dot'),
      plot: api.rect('.detail .timeline svg'),
      sideRadius: api.style('.detail .side', ['border-radius'])?.['border-radius'] ?? null,
      sidePaddingTop: api.style('.detail .side', ['padding-top'])?.['padding-top'] ?? null,
      chartPaths: countAll(document, '.detail .timeline svg path'),
      chartHeight: api.rect('.detail .timeline svg')?.height ?? null,
      hasSgpTag: countAll(document, '.detail .side__tag'),
      hasSgpHint: countAll(document, '.detail .side__hint')
    }
  })
}

/** 详尽 tab（设计稿 ILtsw） */
export function registerDetailsProbe(api: DebugApi): void {
  api.registerProbe('details', () => {
    if (!detailOpen()) return { ...base(), tab: 'detail', hint: '详情面板未展开' }
    const groups = [...document.querySelectorAll('.detail .group')]
    return {
      ...base(),
      tab: 'detail',
      head: api.rect('.detail .details__head'),
      caption: (document.querySelector('.detail .details__caption')?.textContent ?? '').trim(),
      playerCols: countAll(document, '.detail .details__col'),
      headerAvatar: api.rect('.detail .details__av'),
      groups: groups.length,
      groupHead: api.rect('.detail .group'),
      groupBg: groups.slice(0, 2).map((g) => getComputedStyle(g).backgroundColor),
      groupChev: countAll(document, '.detail .group__chev'),
      groupDot: api.rect('.detail .group__dot'),
      groupSlugColor: colors(api, '.detail .group__slug', ['color']),
      rowLabelWidth: api.rect('.detail .row__label')?.width ?? null,
      rows: countAll(document, '.detail .row'),
      row: api.rect('.detail .row')
    }
  })
}

/** 主列表（战绩页的行、工具栏、侧栏） */
export function registerRecordProbe(api: DebugApi): void {
  api.registerProbe('record', () => ({
    route: api.route,
    rows: countAll(document, '.row-wrap'),
    matchRows: countAll(document, '.mrow'),
    toolbar: api.rect('.toolbar'),
    rail: countAll(document, '.rail .card')
  }))
}

/** 全部注册（main.ts 里 dev 调用） */
export function registerAllProbes(api: DebugApi): void {
  registerOverviewProbe(api)
  registerEventsProbe(api)
  registerBuildsProbe(api)
  registerTimelineProbe(api)
  registerDetailsProbe(api)
  registerRecordProbe(api)
}
