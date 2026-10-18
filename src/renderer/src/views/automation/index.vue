<script setup lang="ts">
/**
 * 自动化 · 客户端助手（设计稿帧 m7MIwd · 赤刃）
 *
 * 规则引擎在**主进程**（`src/main/utils/automationEngine.ts`），所以窗口隐藏/最小化到托盘
 * 时规则照样工作。本页只负责展示与改开关：
 *   window.api.automationGet()         → 规则配置 + 运行日志 + 哪些规则真的接入了
 *   window.api.automationSet()         → 总开关
 *   window.api.automationToggleRule()  → 单条规则
 *   window.api.automationUpdateRule()  → 规则参数（延迟、候选英雄 id…）
 *
 * 已接入的 4 条：自动接受 / 自动禁用 / 自动选择 / 自动导入符文。
 * 其余 4 条（换位 / 点赞 / 文案 / 关客户端）**端点没在本项目里实测过**，
 * 页面上标「未接入」，开关点了也不会做任何事 —— 不假装。
 *
 * 另外真实可用的还有权限与连接探测：
 *   window.api.isElevated()      → 当前是否管理员权限
 *   window.api.gameInfo()        → 重新探测 LCU 连接
 *   window.api.relaunchAsAdmin() → 以管理员身份重启
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import AutomationMasterCard from '@renderer/business/automation/AutomationMasterCard.vue'
import AutomationRuleCard from '@renderer/business/automation/AutomationRuleCard.vue'
import AutomationHotkeysCard from '@renderer/business/automation/AutomationHotkeysCard.vue'
import AutomationLogCard from '@renderer/business/automation/AutomationLogCard.vue'
import type { AutomationMasterVm } from '@renderer/business/automation/AutomationMasterCard.vue'
import type { AutomationLogVm } from '@renderer/business/automation/AutomationLogCard.vue'
import { useConfigStore } from '@renderer/store/config'
import { useConnection } from '@renderer/utils/connection'

/** 直接复用 preload 暴露的返回类型，避免跨进程 import main 的实现 */
type GameInfoResult = Awaited<ReturnType<typeof window.api.gameInfo>>
type RuleId = Awaited<ReturnType<typeof window.api.automationGet>>['implemented'][number]

interface AutoRule {
  id: string
  /** 主进程的规则 id（submit 到 automationToggleRule 用） */
  ruleId: RuleId
  /** 设计稿里的 kebab-case Lucide 图标名 */
  icon: string
  title: string
  desc: string
  /** 卡片底部配置条文案 */
  config: string
  enabled: boolean
  /** 这条规则是否真的接入了引擎（false = 界面上标「未接入」） */
  implemented: boolean
}

/**
 * 8 条规则的**展示元数据**（图标 / 说明 / 配置条文案）。
 * 开关状态与参数都来自主进程（见 `automationState`），这里只放不会变的部分。
 */
const RULE_META: Omit<AutoRule, 'enabled' | 'implemented'>[] = [
  {
    id: 'accept',
    ruleId: 'autoAccept',
    icon: 'zap',
    title: '自动接受对局',
    desc: '匹配成功后立即接受，省去手动点击的等待时间。',
    config: '延迟 0.5 秒后接受'
  },
  {
    id: 'ban',
    ruleId: 'autoBan',
    icon: 'ban',
    title: '自动禁用英雄',
    desc: '按预设优先级禁用英雄，避免误 ban 队友的核心英雄。',
    config: '优先级：亚托克斯 › 卡莎 › 亚索'
  },
  {
    id: 'pick',
    ruleId: 'autoPick',
    icon: 'target',
    title: '自动选择英雄',
    desc: '选人阶段自动锁定首选英雄，被抢后按备选顺序补位。',
    config: '首选：劫 · 备选：亚索 / 阿狸'
  },
  {
    id: 'runes',
    ruleId: 'autoRunes',
    icon: 'sparkles',
    title: '自动导入符文',
    desc: '进入选人阶段自动写入推荐符文页与召唤师技能。',
    config: '同步 OP.GG 钻石+ 推荐'
  },
  {
    id: 'swap',
    ruleId: 'autoSwap',
    icon: 'arrow-left-right',
    title: '自动交换位置',
    desc: '队友发起换位请求时自动同意，快速完成位置分配。',
    config: '仅接受同位置互换'
  },
  {
    id: 'honor',
    ruleId: 'autoHonor',
    icon: 'heart',
    title: '对局结束自动点赞',
    desc: '结算界面自动为队友点赞，节省操作时间。',
    config: '仅点赞表现良好的队友'
  },
  {
    id: 'chat',
    ruleId: 'autoChat',
    icon: 'message-square',
    title: '自动发送游戏内文案',
    desc: '开局与结束时发送预设文案，如 GLHF / GG。',
    config: '已配置 3 条预设文案'
  },
  {
    id: 'quit',
    ruleId: 'autoQuitClient',
    icon: 'power',
    title: '自动关闭客户端',
    desc: '对局结束后自动退出英雄联盟客户端进程。',
    config: '延迟 30 秒后关闭'
  }
]

/**
 * 快捷键：**尚未注册**（主进程还没接 globalShortcut）。规则本身由引擎自动触发，不依赖热键，
 * 所以这里只按设计稿展示键位，并在卡片副标题上写明「未注册」，不假装能按。
 */
const HOTKEYS = [
  { label: '自动接受对局', keys: '⌥ A' },
  { label: '显示 / 隐藏窗口', keys: '⌥ H' },
  { label: '一键导入符文', keys: '⌥ R' },
  { label: '重新连接客户端', keys: '⌥ C' }
]

/**
 * 运行日志：**真实**来自主进程的引擎（`automationEngine` 每触发一条规则就 pushLog 一条）。
 * 每隔 2 秒拉一次；页面不常驻时引擎仍然在工作并记录。
 */
const activityLog = ref<{ text: string; time: string; tone: string }[]>([])
const automationRunning = ref(false)
const implementedRules = ref<string[]>([])

/** 主进程的规则状态 → 页面用的 RULES */
const RULES = computed<AutoRule[]>(() =>
  RULE_META.map((meta) => ({
    ...meta,
    enabled: Boolean(automationRules.value[meta.ruleId]?.enabled),
    implemented: implementedRules.value.includes(meta.ruleId)
  }))
)

const configStore = useConfigStore()

/** 主进程返回的规则状态（`ruleId → {enabled, params}`） */
const automationRules = ref<Record<string, { enabled: boolean; params: Record<string, unknown> }>>(
  {}
)
/** 总开关：真值来自主进程 */
const masterEnabled = computed({
  get: () => Boolean(automationMaster.value),
  set: (value: boolean) => void setMaster(value)
})
const automationMaster = ref(true)

/** 真实数据：本程序当前是否以管理员权限运行 */
const elevated = ref(false)
const relaunching = ref(false)

/**
 * 真实数据：LCU 连接探测 + 权限探测。
 * 设计稿本页没有「客户端连接 / 权限 / 重新检测」区块（骨架里也没有），
 * 所以把真实状态放进设计稿已有面板里的合理位置，不额外新增设计稿之外的面板：
 *   - 总开关副标题：当前权限（isElevated）
 *   - 运行日志卡片头右侧的「清空」→ 改为真实的「重新检测」（gameInfo），
 *     并在日志列表上方插一行连接状态（真实端口 / 错误原因）
 */
const connection = ref<GameInfoResult | null>(null)
const probing = ref(false)

const enabledCount = computed(() => RULES.value.filter((rule) => rule.enabled).length)
const totalCount = computed(() => RULES.value.length)

/** true 表示连上了 LCU（configStore 里的端口来自主进程发现结果） */
const connected = computed(
  () => Boolean(connection.value?.ok) || Boolean(configStore.appPort.value)
)

const authorityText = computed(() => (elevated.value ? '管理员权限' : '普通用户'))

/** 总开关：关掉后主进程会停掉引擎（不再有任何自动化动作） */
async function setMaster(value: boolean): Promise<void> {
  automationMaster.value = value
  await window.api.automationSet({ master: value })
  await loadAutomation()
}

/** 单条规则：写主进程 + 用返回的真实状态回填 */
async function toggleRule(rule: AutoRule): Promise<void> {
  if (!masterEnabled.value || !rule.implemented) return
  const result = await window.api.automationToggleRule(rule.ruleId, !rule.enabled)
  automationRules.value = result.settings.rules
}

/** 拉一次规则配置 + 日志（日志由引擎在主进程写） */
async function loadAutomation(): Promise<void> {
  const state = await window.api.automationGet()
  automationMaster.value = state.settings.master
  automationRules.value = state.settings.rules
  automationRunning.value = state.running
  implementedRules.value = state.implemented
  activityLog.value = state.logs.map((entry) => ({
    text: entry.text,
    time: new Date(entry.at).toLocaleTimeString('zh-CN', { hour12: false }).slice(0, 5),
    tone: entry.tone
  }))
}

/** 导出 / 导入规则配置（写固定文件，不走原生对话框） */
async function exportConfig(): Promise<void> {
  await window.api.automationExport()
  await loadAutomation()
}

async function importConfig(): Promise<void> {
  await window.api.automationImport()
  await loadAutomation()
}

async function clearActivityLog(): Promise<void> {
  await window.api.automationClearLogs()
  activityLog.value = []
}

let logTimer: number | undefined

async function refreshConnection(): Promise<void> {
  if (probing.value) return
  probing.value = true
  // TODO(功能): 这里只做探测，探测成功后应当把凭证交给实现自动化的事件订阅层
  const result = await window.api.gameInfo()
  connection.value = result
  elevated.value = result.elevated
  configStore.appPort.value = result.credentials?.appPort ?? null
  configStore.remotingAuthToken.value = result.credentials?.remotingAuthToken ?? null
  probing.value = false
}

async function relaunchElevated(): Promise<void> {
  if (relaunching.value) return
  relaunching.value = true
  // 真实能力：以管理员身份重启本程序（打包后生效）
  await window.api.relaunchAsAdmin()
  relaunching.value = false
}

onMounted(async () => {
  elevated.value = await window.api.isElevated()
  await refreshConnection()
  // 规则状态与运行日志都来自主进程；日志每 2 秒刷一次
  await loadAutomation()
  logTimer = window.setInterval(() => void loadAutomation(), 2000)
})

onBeforeUnmount(() => {
  if (logTimer !== undefined) window.clearInterval(logTimer)
})

/* ---------------- 未连接态（设计稿 D6h8C） ---------------- */

/**
 * 全局自动连接的 LCU 状态（`utils/connection`）。本页上面那套 `connection` / `connected`
 * 是页面自己的探测结果，保留不动，这里用 `lcuConnected` 区分。
 * 未连接时整页只显示状态卡：本页 8 条规则都基于 LCU 事件，连不上就没有意义。
 * `lcuChecking`（正在发现客户端）走加载态，避免刚启动就报「未检测到客户端」。
 */
const {
  connected: lcuConnected,
  checking: lcuChecking,
  error: lcuError,
  reconnect,
  pickInstallPath
} = useConnection()

/** StatusCard 抛出的动作 key：reconnect / pick-path（其余 key 本页没有） */
/* ---------------- 抽到 business/automation/ 的视图模型 ---------------- */

const masterVm = computed<AutomationMasterVm>(() => ({
  enabledCount: enabledCount.value,
  totalCount: totalCount.value,
  authorityText: authorityText.value,
  elevated: elevated.value,
  relaunching: relaunching.value,
  running: automationRunning.value,
  masterEnabled: masterEnabled.value
}))

const logVm = computed<AutomationLogVm>(() => ({
  connected: connected.value,
  appPort: configStore.appPort.value,
  error: connection.value?.error,
  entries: activityLog.value
}))

async function onStatusAction(key: string): Promise<void> {
  if (key === 'reconnect') await reconnect()
  if (key === 'pick-path') await pickInstallPath()
}
</script>

<template>
  <div class="page" :class="{ 'page--status': !lcuConnected }">
    <!-- 未连接态（设计稿 D6h8C）：整页覆盖，下面的规则卡片与右栏不渲染 -->
    <StatusCard
      v-if="!lcuConnected"
      :state="lcuChecking ? 'loading' : 'disconnected'"
      :sub="lcuError || undefined"
      @action="onStatusAction" />

    <template v-else>
      <div class="page__left">
        <!-- MasterCard -->
        <AutomationMasterCard
          :vm="masterVm"
          @elevate="relaunchElevated"
          @export="exportConfig"
          @import="importConfig"
          @toggle-master="masterEnabled = !masterEnabled" />

        <!-- AutoGrid：两列 × 4 条规则 -->
        <!-- AutoGrid：两列 × 4 条规则（规则卡是同一个组件，原来这段标记抄了两遍） -->
        <div class="grid">
          <div class="grid__column">
            <AutomationRuleCard
              v-for="rule in RULES.slice(0, 4)"
              :key="rule.id"
              :vm="{ rule, masterEnabled }"
              @toggle="toggleRule(rule)" />
          </div>
          <div class="grid__column">
            <AutomationRuleCard
              v-for="rule in RULES.slice(4)"
              :key="rule.id"
              :vm="{ rule, masterEnabled }"
              @toggle="toggleRule(rule)" />
          </div>
        </div>
      </div>

      <!-- RightRail -->
      <aside class="page__rail">
        <AutomationHotkeysCard :hotkeys="HOTKEYS" />

        <AutomationLogCard :vm="logVm" @clear="clearActivityLog" />
      </aside>
    </template>
  </div>
</template>

<style scoped src="./automation.css"></style>
