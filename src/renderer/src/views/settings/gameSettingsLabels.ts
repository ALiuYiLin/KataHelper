/**
 * 英雄联盟游戏内设置的中文名（国服客户端文案）。
 *
 * ## 为什么需要这层映射
 *
 * `game.cfg` / `input.ini` 里只有**键名和值**（`ShadowQuality=4`、`evtPushToTalk=[x]`），
 * 没有任何本地化字段 —— 我扫过安装目录（`Game/Config`、`Game/DATA/cfg`、
 * `LeagueClient/DATA/CFG`）只有 `SettingsToPersist.json` 的白名单，没有中文字段。
 *
 * 所以中文名只能按**国服客户端 UI 的用词**人工对照：
 * - 设置 → 画面：阴影质量 / 环境质量 / 特效质量 / 角色质量 / 帧率上限 / 抗锯齿
 * - 设置 → 界面：界面缩放 / 小地图缩放 / 小地图在右侧 / 时间戳 / 召唤师名 / 飘字…
 * - 设置 → 音频：主音量 / 音乐 / 播报 / 环境音 / 音效 / 语音
 * - 设置 → 热键：快捷施法 / 快速信号 / 按键说话…（事件名见 LoL Wiki 的
 *   [Controls and Hotkeys](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys)
 *   的 "Config File Event Name" 列）
 *
 * 值也做本地化：`ShadowQuality` 的 1–5 → 很低 / 低 / 中 / 高 / 极高；
 * `NumericCooldownFormat` 的 1 / 2 → 秒 / 秒（一位小数）；布尔 0 / 1 → 关 / 开。
 */

export interface SettingMeta {
  label: string
  /** 值的翻译（不返回就用原值） */
  value?: (raw: string) => string
}

const onOff = (raw: string): string => (raw === '1' || raw === 'true' ? '开' : '关')

const QUALITY: Record<string, string> = {
  '1': '很低',
  '2': '低',
  '3': '中',
  '4': '高',
  '5': '极高'
}

const quality = (raw: string): string => QUALITY[raw] ?? raw

const percent = (raw: string): string => {
  const value = Number(raw)
  return Number.isFinite(value) ? `${Math.round(value * 100)}%` : raw
}

/** 小数：`0.7200000286102295` → `0.72`（LCU 回读的是 float32，直接显示会拖一串 0） */
const decimal = (raw: string): string => {
  const value = Number(raw)
  if (!Number.isFinite(value)) return raw
  const rounded = Math.round(value * 1000) / 1000
  return String(rounded)
}

/** 每个分区的中文名（详情表的分组标题用） */
export const SECTION_LABELS: Record<string, string> = {
  General: '通用与画面',
  Performance: '画面质量',
  HUD: '界面',
  TFTHUD: '云顶界面',
  Volume: '音频',
  Voice: '语音',
  FloatingText: '飘字',
  LossOfControl: '失控提示',
  ItemShop: '物品商店',
  Chat: '聊天',
  TFTChat: '云顶聊天',
  Accessibility: '无障碍',
  ColorPalette: '色盲模式',
  Replay: '回放与观战',
  GameEvents: '热键',
  HUDEvents: '界面热键',
  Quickbinds: '快捷绑定',
  ShopEvents: '商店热键',
  WASD: 'WASD 移动',
  PracticeToolEvents: '训练工具热键'
}

/** 分区 → 键 → 中文名 */
const SETTINGS: Record<string, Record<string, SettingMeta>> = {
  General: {
    Width: { label: '分辨率宽' },
    Height: { label: '分辨率高' },
    CursorScale: { label: '鼠标指针缩放', value: decimal },
    ThemeMusic: { label: '主题音乐', value: onOff },
    WaitForVerticalSync: { label: '垂直同步', value: onOff },
    Windowed: { label: '窗口模式' },
    CameraMode: { label: '镜头模式' },
    CameraLockMode: { label: '镜头锁定方式' },
    CameraOffsetScale: { label: '镜头偏移', value: decimal },
    CameraZoomOnMouseScroll: { label: '滚轮缩放镜头', value: onOff },
    DynamicCameraSpeed: { label: '动态镜头速度', value: decimal },
    OffsetEdgepanSpeed: { label: '边缘平移速度', value: decimal },
    LearnSpellOnCast: { label: '施法时学习技能', value: onOff },
    DashHandlingType: { label: '位移处理方式' },
    PointAndClickUsesNewKeybinds: { label: '点选使用新键位', value: onOff },
    CameraModeWASD: { label: 'WASD 镜头模式' },
    WASDMovementRotation: { label: 'WASD 移动转向' },
    EnableScoutAheadPopOut: { label: '开启侦查镜头' },
    EnableScoutAheadFollowCharacterMovement: { label: '侦查镜头跟随英雄' },
    ShowCursor: { label: '显示光标', value: onOff },
    ShowCursorLocator: { label: '显示光标定位', value: onOff },
    RelativeTeamColors: { label: '相对队伍颜色', value: onOff },
    PredictMovement: { label: '移动预测', value: onOff },
    OSXMouseAcceleration: { label: '鼠标加速（macOS）', value: onOff },
    SnapCameraOnRespawn: { label: '重生时镜头归位', value: onOff },
    TargetChampionOnlyAsToggle: { label: '只以英雄为目标（开关式）', value: onOff },
    TargetChampionsOnlyAsToggle: { label: '只以英雄为目标（开关式）', value: onOff },
    TargetChampionOnly: { label: '只以英雄为目标', value: onOff },
    EnableScreenShake: { label: '画面震动', value: onOff },
    AutoAcquireTarget: { label: '自动选敌', value: onOff },
    ForceStandardCast: { label: '强制标准施法', value: onOff },
    ShowAttackRadius: { label: '显示攻击距离', value: onOff },
    SmartCastOnKeyRelease: { label: '按键释放时施法', value: onOff },
    MouseButtonDragScroll: { label: '鼠标按键拖动视野', value: onOff },
    MiddleMouseScrollSpeed: { label: '中键拖动视野速度' },
    KeyboardScrollSpeed: { label: '键盘平移速度' },
    ForceCameraLock: { label: '强制锁定镜头', value: onOff }
  },
  Performance: {
    ShadowQuality: { label: '阴影质量', value: quality },
    EnvironmentQuality: { label: '环境质量', value: quality },
    EffectsQuality: { label: '特效质量', value: quality },
    CharacterQuality: { label: '角色质量', value: quality },
    FrameCapType: { label: '帧率上限' },
    EnableHUDAnimations: { label: '界面动画', value: onOff },
    EnableGrassSwaying: { label: '草丛摆动', value: onOff },
    EnableFXAA: { label: '抗锯齿（FXAA）', value: onOff },
    AutoPerformanceSettings: { label: '自动调整画面', value: onOff }
  },
  HUD: {
    GlobalScale: { label: '界面缩放', value: percent },
    MinimapScale: { label: '小地图缩放', value: percent },
    FlipMiniMap: { label: '小地图在右侧', value: onOff },
    ShowTimestamps: { label: '显示时间戳', value: onOff },
    ShowSummonerNames: { label: '显示召唤师名' },
    ShowAllChannelChat: { label: '显示全频道聊天', value: onOff },
    NumericCooldownFormat: { label: '冷却时间格式' },
    ShowFPSAndLatency: { label: '显示 FPS 与延迟', value: onOff },
    MinimapOpacity: { label: '小地图不透明度', value: decimal },
    MinimapEnableAllTimers: { label: '小地图显示全部计时', value: onOff },
    ShowAutoAttackRangeIndicatorLine: { label: '显示普攻距离线', value: onOff },
    ShowLastHitAssist: { label: '补刀提示', value: onOff },
    ChatScale: { label: '聊天框缩放', value: decimal },
    ObjectiveVoteScale: { label: '决策投票缩放', value: decimal },
    ShowTeamFramesOnLeft: { label: '队友头像在左侧', value: onOff },
    DeathRecapNativeOffsetX: { label: '死亡回放水平位置', value: decimal },
    DeathRecapNativeOffsetY: { label: '死亡回放垂直位置', value: decimal },
    DeathRecapScale: { label: '死亡回放缩放', value: decimal }
  },
  Volume: {
    MasterVolume: { label: '主音量', value: percent },
    MusicVolume: { label: '音乐音量', value: percent },
    AnnouncerVolume: { label: '播报音量', value: percent },
    AmbienceVolume: { label: '环境音量', value: percent },
    SFXVolume: { label: '音效音量', value: percent },
    VoiceVolume: { label: '语音音量', value: percent }
  },
  Voice: {
    VoiceVolume: { label: '语音音量', value: percent },
    EnableVoice: { label: '开启语音', value: onOff }
  },
  FloatingText: {
    Damage_Enabled: { label: '伤害飘字', value: onOff },
    EnemyDamage_Enabled: { label: '敌方伤害飘字', value: onOff },
    Heal_Enabled: { label: '治疗飘字', value: onOff },
    Experience_Enabled: { label: '经验飘字', value: onOff },
    Gold_Enabled: { label: '金币飘字', value: onOff },
    Level_Enabled: { label: '等级飘字', value: onOff },
    Dodge_Enabled: { label: '闪避飘字', value: onOff },
    Invulnerable_Enabled: { label: '无敌飘字', value: onOff },
    ManaDamage_Enabled: { label: '法力伤害飘字', value: onOff },
    Score_Enabled: { label: '得分飘字', value: onOff },
    Special_Enabled: { label: '特殊飘字', value: onOff },
    QuestReceived_Enabled: { label: '任务飘字', value: onOff }
  },
  LossOfControl: {
    LossOfControlEnabled: { label: '失控提示', value: onOff },
    ShowSlows: { label: '显示减速', value: onOff }
  },
  ItemShop: {
    InvertDisplayOrder: { label: '反转显示顺序', value: onOff },
    InventoryPanelPinned: { label: '固定装备面板', value: onOff },
    ConsumablesPanelPinned: { label: '固定消耗品面板', value: onOff },
    BootsPanelPinned: { label: '固定鞋类面板', value: onOff },
    CurrentTab: { label: '默认页签' }
  },
  Chat: {
    EnableChatFilter: { label: '聊天过滤', value: onOff }
  },
  TFTChat: {
    EnableChatFilter: { label: '聊天过滤', value: onOff }
  },
  TFTHUD: {
    EnableChat: { label: '云顶聊天', value: onOff }
  },
  Accessibility: {
    ColorContrast: { label: '对比度' },
    ColorBrightness: { label: '亮度' },
    ColorLevel: { label: '色阶' },
    ColorGamma: { label: '伽马' }
  },
  ColorPalette: {
    ColorPalette: { label: '色盲模式' }
  },
  Replay: {
    ShowReplayTimeControls: { label: '回放时间控制', value: onOff },
    ShowReplayScoreboard: { label: '回放计分板', value: onOff },
    EnableDirectedCamera: { label: '自动导播镜头', value: onOff },
    MinimapBackgroundOpacity: { label: '小地图背景不透明度' },
    MinimapMapOpacity: { label: '小地图地图不透明度' },
    MinimapFrameEnabled: { label: '小地图边框', value: onOff },
    MinimapOptionsButtonEnabled: { label: '小地图设置按钮', value: onOff }
  }
}

/** 技能槽位 1–4 → Q/W/E/R */
const SLOTS = ['Q', 'W', 'E', 'R']

/** 热键事件名的中文翻译（覆盖 input.ini 里 237 个键的绝大多数） */
const KEYBIND_RULES: Array<{ test: RegExp; label: (match: RegExpExecArray) => string }> = [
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
const KEYBIND_EXACT: Record<string, string> = {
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

/** 设置项的中文名 + 值翻译；查不到返回 null（调用方给兜底文案） */
export function gameSettingLabel(
  section: string,
  key: string
): { label: string; value?: (raw: string) => string } | null {
  const bag = SETTINGS[section]
  if (!bag) {
    // 某些版本会往未收录的分区里塞新键：`NativeOffsetX/Y` 这类通用键
    if (/^NativeOffset[XY]$/.test(key))
      return { label: key === 'NativeOffsetX' ? '水平偏移' : '垂直偏移' }
    if (/^ReplayNativeOffset[XY]$/.test(key))
      return { label: key.endsWith('X') ? '回放水平偏移' : '回放垂直偏移' }
    return null
  }
  const meta = bag[key]
  if (meta) return meta
  if (/^NativeOffset[XY]$/.test(key))
    return { label: key === 'NativeOffsetX' ? '水平偏移' : '垂直偏移' }
  if (/^ReplayNativeOffset[XY]$/.test(key))
    return { label: key.endsWith('X') ? '回放水平偏移' : '回放垂直偏移' }
  return null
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

/** 分区中文名 */
export function sectionLabel(section: string): string {
  return SECTION_LABELS[section] ?? section
}

/**
 * 详情表的「重要项」顺序（设计稿 Panel 3 的示例只列这类关键设置：
 * 分辨率 / 画质 / 帧率 / 键位方案 / 快捷施法 / 鼠标灵敏度 / 界面缩放 / 飘字 / 主音量 / 聊天过滤）。
 * 其余差异收进「其他 N 项」，不干扰阅读。
 */
export const IMPORTANT_ORDER: string[] = [
  'General.Resolution',
  'Performance.ShadowQuality',
  'Performance.CharacterQuality',
  'Performance.EnvironmentQuality',
  'Performance.EffectsQuality',
  'Performance.FrameCapType',
  'General.Width',
  'General.Height',
  'General.CursorScale',
  'GameEvents.evtSmartCastSpell1',
  'GameEvents.evtSmartCastSpell2',
  'GameEvents.evtSmartCastSpell3',
  'GameEvents.evtSmartCastSpell4',
  'GameEvents.evtPlayerPing',
  'GameEvents.evtPushToTalk',
  'GameEvents.evtPushToTalkTeam',
  'HUD.GlobalScale',
  'HUD.MinimapScale',
  'HUD.FlipMiniMap',
  'FloatingText.Damage_Enabled',
  'Volume.MasterVolume',
  'Volume.MusicVolume',
  'Chat.EnableChatFilter'
]
