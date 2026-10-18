/**
 * 热键事件名 → 中文（`input.ini` 里 237 个 `evt*` 事件）。
 *
 * 事件名出自 LoL Wiki 的 Config File Event Name 列。
 */

/** 技能槽位 1–4 → Q/W/E/R */
export const SLOTS = ['Q', 'W', 'E', 'R']

/** 热键事件名的中文翻译（覆盖 input.ini 里 237 个键的绝大多数） */
export const KEYBIND_RULES: Array<{ test: RegExp; label: (match: RegExpExecArray) => string }> = [
  {
    test: /^evtSmartCastWithIndicatorSpell([1-4])$/,
    label: (m) => `快捷施法（带指示器） ${SLOTS[Number(m[1]) - 1]}`
  },
  {
    test: /^evtSmartPlusSelfCastWithIndicatorSpell([1-4])$/,
    label: (m) => `快捷施法 + 自我施法（带指示器） ${SLOTS[Number(m[1]) - 1]}`
  },
  {
    test: /^evtSmartPlusSelfCastSpell([1-4])$/,
    label: (m) => `快捷施法 + 自我施法 ${SLOTS[Number(m[1]) - 1]}`
  },
  { test: /^evtSmartCastSpell([1-4])$/, label: (m) => `快捷施法 ${SLOTS[Number(m[1]) - 1]}` },
  { test: /^evtSelfCastSpell([1-4])$/, label: (m) => `自我施法 ${SLOTS[Number(m[1]) - 1]}` },
  { test: /^evtCastSpell([1-4])$/, label: (m) => `施法 ${SLOTS[Number(m[1]) - 1]}` },
  {
    test: /^evtSmartCastWithIndicatorSummonerSpell([12])$/,
    label: (m) => `召唤师技能 ${m[1]}（带指示器）`
  },
  { test: /^evtSmartCastSummonerSpell([12])$/, label: (m) => `召唤师技能 ${m[1]}（快捷施法）` },
  { test: /^evtCastSummonerSpell([12])$/, label: (m) => `召唤师技能 ${m[1]}` },
  { test: /^evtSmartCastWithIndicatorItem([1-7])$/, label: (m) => `装备 ${m[1]}（带指示器）` },
  { test: /^evtSmartCastItem([1-7])$/, label: (m) => `装备 ${m[1]}（快捷施法）` },
  { test: /^evtUseItem([1-7])$/, label: (m) => `使用装备 ${m[1]}` },
  { test: /^evtSmartCastWithIndicatorVisionItem$/, label: () => '守卫（带指示器）' },
  { test: /^evtUseVisionItem$/, label: () => '使用守卫' },
  {
    test: /^evtPracticeTool(.+)$/,
    label: (m) => `训练工具 · ${m[1].replace(/([a-z0-9])([A-Z])/g, '$1 $2')}`
  }
]

/** 常见热键的固定中文名 */
export const KEYBIND_EXACT: Record<string, string> = {
  evtPlayerPing: '快速信号',
  evtPlayerPingDanger: '危险信号',
  evtPlayerPingCursor: '标记信号',
  evtPlayerPingCursorDanger: '标记危险信号',
  evtPlayerPingOnMyWay: '正在路上',
  evtPlayerPingAssistMe: '请求支援',
  evtPlayerPingFallback: '撤退信号',
  evtPushToTalk: '按键说话',
  evtPushToTalkTeam: '队伍按键说话',
  evtEmote: '表情',
  evtShowOff: '展示成就',
  evtReciprocate: '回应',
  evtOpenShop: '打开商店',
  evtOpenChat: '打开聊天',
  evtOpenChatAll: '打开全体聊天',
  evtChatHistory: '聊天记录',
  evtMakeScreenShot: '截图',
  evtToggleCameraLock: '锁定镜头',
  evtCenterChampion: '视角回到英雄',
  evtSelectSelf: '选中自己',
  evtShowOffEmote: '表情',
  evtLevelSpell1: '升级 Q',
  evtLevelSpell2: '升级 W',
  evtLevelSpell3: '升级 E',
  evtLevelSpell4: '升级 R',
  evtPlayerSelectClick: '选择目标',
  evtPlayerAttackMoveClick: '快捷攻击移动',
  evtPlayerAttackOnlyClick: '仅攻击',
  evtPlayerMoveClick: '移动',
  evtPlayerHoldPositionClick: '原地待命',
  evtToggleMinimap: '切换小地图',
  evntToggleHudMoveable: '允许拖动界面',
  evtVisionWard: '放置守卫',
  evtUseItem: '使用装备',
  evtSmartCastItem: '快捷施法装备',
  evtTargetChampionsOnly: '只以英雄为目标'
}

/** 热键事件 → 中文名（查不到就退回 `键位 · Push To Talk Team` 这种可读写法） */
export function keybindLabel(key: string): string {
  const exact = KEYBIND_EXACT[key]
  if (exact) return exact
  for (const rule of KEYBIND_RULES) {
    const match = rule.test.exec(key)
    if (match) return rule.label(match)
  }
  const stripped = key.replace(/^evt/, '').replace(/^evnt/, '')
  const spaced = stripped.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  return `键位 · ${spaced}`
}
