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
import AppIcon from '@renderer/components/AppIcon.vue'
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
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
        <section class="master">
          <div class="master__icon">
            <AppIcon name="zap" :size="20" />
          </div>
          <div class="master__text">
            <span class="master__title">自动化助手</span>
            <span class="master__sub">
              已启用 {{ enabledCount }} / {{ totalCount }} 项规则 · 基于 LCU 事件实时触发
              <span class="master__divider">·</span>
              <span class="master__authority">{{ authorityText }}</span>
              <button
                v-if="!elevated"
                class="master__elevate"
                type="button"
                :disabled="relaunching"
                @click="relaunchElevated">
                以管理员身份重启
              </button>
            </span>
          </div>
          <span
            class="master__state"
            :class="automationRunning ? 'master__state--on' : 'master__state--off'">
            <i class="master__dot" />
            {{ automationRunning ? '运行中' : '已停止' }}
          </span>
          <button
            class="master__btn"
            type="button"
            title="导出规则配置到 userData/automation-export.json"
            @click="exportConfig">
            导出配置
          </button>
          <button
            class="master__btn"
            type="button"
            title="从同一文件导入规则配置"
            @click="importConfig">
            导入配置
          </button>
          <span class="master__label">总开关</span>
          <button
            class="toggle toggle--master"
            :class="{ 'toggle--on': masterEnabled }"
            type="button"
            role="switch"
            :aria-checked="masterEnabled"
            aria-label="总开关"
            @click="masterEnabled = !masterEnabled">
            <span class="toggle__knob" />
          </button>
        </section>

        <!-- AutoGrid：两列 × 4 条规则 -->
        <div class="grid">
          <div class="grid__column">
            <article
              v-for="rule in RULES.slice(0, 4)"
              :key="rule.id"
              class="rule"
              :class="{ 'rule--on': rule.enabled && masterEnabled }">
              <header class="rule__head">
                <div
                  class="rule__icon"
                  :class="{ 'rule__icon--on': rule.enabled && masterEnabled }">
                  <AppIcon :name="rule.icon" :size="17" />
                </div>
                <div class="rule__titles">
                  <span
                    class="rule__title"
                    :class="{ 'rule__title--off': !rule.enabled || !masterEnabled }">
                    {{ rule.title }}
                  </span>
                  <span
                    class="rule__state"
                    :class="{ 'rule__state--off': !rule.enabled || !masterEnabled }">
                    {{
                      !rule.implemented
                        ? '未接入'
                        : rule.enabled && masterEnabled
                          ? '已启用'
                          : '已关闭'
                    }}
                  </span>
                </div>
                <button
                  class="toggle"
                  :class="{ 'toggle--on': rule.enabled && masterEnabled }"
                  type="button"
                  role="switch"
                  :aria-checked="rule.enabled && masterEnabled"
                  :aria-label="rule.title"
                  :disabled="!masterEnabled || !rule.implemented"
                  @click="toggleRule(rule)">
                  <span class="toggle__knob" />
                </button>
              </header>
              <p class="rule__desc">{{ rule.desc }}</p>
              <div class="rule__config">
                <AppIcon name="settings-2" :size="11" />
                <span class="rule__config-text">{{ rule.config }}</span>
              </div>
            </article>
          </div>

          <div class="grid__column">
            <article
              v-for="rule in RULES.slice(4)"
              :key="rule.id"
              class="rule"
              :class="{ 'rule--on': rule.enabled && masterEnabled }">
              <header class="rule__head">
                <div
                  class="rule__icon"
                  :class="{ 'rule__icon--on': rule.enabled && masterEnabled }">
                  <AppIcon :name="rule.icon" :size="17" />
                </div>
                <div class="rule__titles">
                  <span
                    class="rule__title"
                    :class="{ 'rule__title--off': !rule.enabled || !masterEnabled }">
                    {{ rule.title }}
                  </span>
                  <span
                    class="rule__state"
                    :class="{ 'rule__state--off': !rule.enabled || !masterEnabled }">
                    {{
                      !rule.implemented
                        ? '未接入'
                        : rule.enabled && masterEnabled
                          ? '已启用'
                          : '已关闭'
                    }}
                  </span>
                </div>
                <button
                  class="toggle"
                  :class="{ 'toggle--on': rule.enabled && masterEnabled }"
                  type="button"
                  role="switch"
                  :aria-checked="rule.enabled && masterEnabled"
                  :aria-label="rule.title"
                  :disabled="!masterEnabled || !rule.implemented"
                  @click="toggleRule(rule)">
                  <span class="toggle__knob" />
                </button>
              </header>
              <p class="rule__desc">{{ rule.desc }}</p>
              <div class="rule__config">
                <AppIcon name="settings-2" :size="11" />
                <span class="rule__config-text">{{ rule.config }}</span>
              </div>
            </article>
          </div>
        </div>
      </div>

      <!-- RightRail -->
      <aside class="page__rail">
        <GlassCard :padding="18" :gap="10">
          <div class="card-head">
            <span class="card-head__title">快捷键</span>
            <span class="card-head__spacer" />
            <span class="card-head__sub">键位示意（全局快捷键未注册）</span>
          </div>

          <div v-for="hotkey in HOTKEYS" :key="hotkey.label" class="hotkey">
            <span class="hotkey__label">{{ hotkey.label }}</span>
            <span class="hotkey__spacer" />
            <span class="hotkey__key">{{ hotkey.keys }}</span>
          </div>
        </GlassCard>

        <GlassCard class="log-card" :padding="18" :gap="10">
          <template #header>
            <span class="card-head__title">运行日志</span>
            <span class="card-head__spacer" />
            <button class="card-head__action" type="button" @click="clearActivityLog">清空</button>
          </template>

          <!-- 连接 / 权限：真实数据 -->
          <div class="status">
            <span class="status__dot" :class="{ 'status__dot--off': !connected }" />
            <span class="status__text">{{ connected ? '已连接客户端' : '未连接客户端' }}</span>
            <span class="status__meta">
              {{
                configStore.appPort.value
                  ? `LCU · 端口 ${configStore.appPort.value}`
                  : 'LCU · 未获取端口'
              }}
            </span>
          </div>
          <p v-if="connection?.error" class="status__error">{{ connection.error }}</p>

          <div v-for="(entry, index) in activityLog" :key="index" class="log">
            <span class="log__dot" :class="`log__dot--${entry.tone}`" />
            <span class="log__text">{{ entry.text }}</span>
            <span class="log__time">{{ entry.time }}</span>
          </div>
        </GlassCard>
      </aside>
    </template>
  </div>
</template>

<style scoped>
/* 设计稿 Content: gap 20 padding 24（padding 由 .shell__content 提供）
   设计稿 LeftColumn / RightRail 都是 fill_container，所以这里撑满内容区高度 */
.page {
  flex: 1;
  display: flex;
  gap: 20px;
  min-width: 0;
  min-height: 0;
  height: calc(100vh - var(--topbar-h) - 48px);
}
/* 未连接态（设计稿 D6h8C）：整页只剩一张状态卡，撑满内容区宽度 */
.page--status {
  flex-direction: column;
  gap: 16px;
}
.page__left {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.page__rail {
  flex: none;
  width: 300px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ---------- MasterCard ---------- */
.master {
  flex: none;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 20px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
  backdrop-filter: blur(10px);
}
.master__icon {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--blade-gradient);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
}
.master__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.master__title {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
}
.master__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.master__divider {
  color: var(--border-strong);
}
.master__authority {
  color: var(--text-secondary);
}
.master__elevate {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--blade-strong);
  text-decoration: underline;
}
.master__elevate:disabled {
  opacity: 0.6;
}
.master__state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-right: 6px;
  padding: 2px 8px;
  border-radius: 999px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.master__state--on {
  background: var(--win-soft);
  color: var(--win);
}
.master__state--off {
  background: var(--bg-hover);
  color: var(--text-muted);
}
.master__dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}
.master__btn {
  margin-right: 6px;
  height: 24px;
  padding: 0 9px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.master__btn:hover {
  border-color: var(--blade);
  color: var(--text-primary);
}
.master__label {
  flex: none;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

/* 开关：设计稿 MasterCard 44x24，卡片内 40x22 */
.toggle {
  flex: none;
  position: relative;
  width: 40px;
  height: 22px;
  padding: 3px;
  border-radius: 11px;
  background: var(--bg-hover);
  display: flex;
  align-items: center;
  justify-content: flex-start;
  transition: background 0.15s ease;
}
.toggle--master {
  width: 44px;
  height: 24px;
  border-radius: 12px;
}
.toggle--on {
  background: var(--blade);
  justify-content: flex-end;
}
.toggle:disabled {
  opacity: 0.5;
}
.toggle__knob {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--text-muted);
  transition: background 0.15s ease;
}
.toggle--master .toggle__knob {
  width: 18px;
  height: 18px;
}
.toggle--on .toggle__knob {
  background: #fff;
}

/* ---------- AutoGrid ---------- */
.grid {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 12px;
}
.grid__column {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.rule {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: 16px;
  background: var(--glass);
  border: 1px solid var(--border);
  backdrop-filter: blur(10px);
}
.rule--on {
  border-color: var(--border-strong);
}
.rule__head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
}
.rule__icon {
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 11px;
  background: var(--bg-elevated);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
}
.rule__icon--on {
  background: var(--blade-soft);
  color: var(--blade);
}
.rule__titles {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.rule__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.rule__title--off {
  color: var(--text-secondary);
}
.rule__state {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--win);
}
.rule__state--off {
  color: var(--text-muted);
}
.rule__desc {
  flex: 1;
  min-height: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: 1.5;
  color: var(--text-muted);
}
.rule__config {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 9px;
  border-radius: 8px;
  background: var(--bg-elevated);
  color: var(--text-muted);
}
.rule__config-text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---------- RightRail ---------- */
.card-head {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 18px;
}
.card-head__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}
.card-head__spacer {
  flex: 1;
}
.card-head__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.card-head__action {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--blade-strong);
}
.card-head__action:hover {
  text-decoration: underline;
}
.card-head__action:disabled {
  opacity: 0.6;
}
.hotkey {
  display: flex;
  align-items: center;
  gap: 8px;
}
.hotkey__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.hotkey__spacer {
  flex: 1;
}
.hotkey__key {
  flex: none;
  padding: 4px 9px;
  border-radius: 7px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.log-card {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.status {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}
.status__dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--win);
}
.status__dot--off {
  background: var(--text-muted);
}
.status__text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.status__meta {
  flex: 1;
  min-width: 0;
  text-align: right;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.status__error {
  flex: none;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: 1.5;
  color: var(--loss);
}
.log {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 0;
}
.log__dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.log__dot--win {
  background: var(--win);
}
.log__dot--blade {
  background: var(--blade);
}
.log__dot--loss {
  background: var(--loss);
}
.log__dot--muted {
  background: var(--text-muted);
}
.log__text {
  flex: 1;
  min-width: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.log__time {
  flex: none;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>
