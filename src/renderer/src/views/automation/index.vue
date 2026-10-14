<script setup lang="ts">
/**
 * 自动化 · 客户端助手（设计稿帧 m7MIwd · 赤刃）
 *
 * 重要：本页 8 条自动化规则（自动接受 / 自动禁用 / 自动选择 / 自动导入符文 /
 * 自动交换位置 / 自动点赞 / 自动发送文案 / 自动关闭客户端）目前一条都**没有实现**，
 * 没有任何 LCU 事件订阅或端点调用。所以所有开关都只是本地 UI 状态，
 * 不产生任何副作用，统一标注：
 *   // TODO(功能): 需要接 LCU 对应端点
 *
 * 本页真实可用的数据只有权限与连接探测：
 *   window.api.isElevated()      → 当前是否管理员权限
 *   window.api.gameInfo()        → 重新探测 LCU 连接
 *   window.api.relaunchAsAdmin() → 以管理员身份重启
 */
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import { useConfigStore } from '@renderer/store/config'
import { useConnection } from '@renderer/utils/connection'

/** 直接复用 preload 暴露的返回类型，避免跨进程 import main 的实现 */
type GameInfoResult = Awaited<ReturnType<typeof window.api.gameInfo>>

interface AutoRule {
  id: string
  /** 设计稿里的 kebab-case Lucide 图标名 */
  icon: string
  title: string
  desc: string
  /** 卡片底部配置条文案 */
  config: string
  enabled: boolean
}

// TODO(功能): 需要接 LCU 对应端点 —— 下面 8 条规则全部只有 UI，开关只改本地状态
// 参考端点（均未实现）：/lol-matchmaking/v1/ready-check/accept、/lol-champ-select/v1/*
//   /lol-perks/v1/pages、/lol-chat/v1/conversations/*/messages、进程退出
const RULES = ref<AutoRule[]>([
  {
    id: 'accept',
    icon: 'zap',
    title: '自动接受对局',
    desc: '匹配成功后立即接受，省去手动点击的等待时间。',
    config: '延迟 0.5 秒后接受',
    enabled: true
  },
  {
    id: 'ban',
    icon: 'ban',
    title: '自动禁用英雄',
    desc: '按预设优先级禁用英雄，避免误 ban 队友的核心英雄。',
    config: '优先级：亚托克斯 › 卡莎 › 亚索',
    enabled: true
  },
  {
    id: 'pick',
    icon: 'target',
    title: '自动选择英雄',
    desc: '选人阶段自动锁定首选英雄，被抢后按备选顺序补位。',
    config: '首选：劫 · 备选：亚索 / 阿狸',
    enabled: false
  },
  {
    id: 'runes',
    icon: 'sparkles',
    title: '自动导入符文',
    desc: '进入选人阶段自动写入推荐符文页与召唤师技能。',
    config: '同步 OP.GG 钻石+ 推荐',
    enabled: true
  },
  {
    id: 'swap',
    icon: 'arrow-left-right',
    title: '自动交换位置',
    desc: '队友发起换位请求时自动同意，快速完成位置分配。',
    config: '仅接受同位置互换',
    enabled: true
  },
  {
    id: 'like',
    icon: 'thumbs-up',
    title: '对局结束自动点赞',
    desc: '结算界面自动为队友点赞，节省操作时间。',
    config: '仅点赞表现良好的队友',
    enabled: false
  },
  {
    id: 'message',
    icon: 'message-square',
    title: '自动发送游戏内文案',
    desc: '开局与结束时发送预设文案，如 GLHF / GG。',
    config: '已配置 3 条预设文案',
    enabled: false
  },
  {
    id: 'close-client',
    icon: 'power',
    title: '自动关闭客户端',
    desc: '对局结束后自动退出英雄联盟客户端进程。',
    config: '延迟 30 秒后关闭',
    enabled: false
  }
])

/** 快捷键：全局快捷键注册在主进程（globalShortcut），本页只展示设计稿里的键位 */
// TODO(功能): 需要接主进程 globalShortcut 注册/读取，当前是设计稿键位
const HOTKEYS = [
  { label: '自动接受对局', keys: '⌥ A' },
  { label: '显示 / 隐藏窗口', keys: '⌥ H' },
  { label: '一键导入符文', keys: '⌥ R' },
  { label: '重新连接客户端', keys: '⌥ C' }
]

type LogTone = 'win' | 'blade' | 'loss' | 'muted'

/** 运行日志：设计稿里的历史记录，本页没有事件总线可订阅 */
// TODO(数据源): 需要主进程把自动化事件推给渲染进程，当前是设计稿样例
const ACTIVITY_LOG: { text: string; time: string; tone: LogTone }[] = [
  { text: '已自动接受对局', time: '14:32', tone: 'win' },
  { text: '检测到匹配成功，准备进入选人', time: '14:31', tone: 'blade' },
  { text: '已导入符文页「劫 · 中单」', time: '14:28', tone: 'win' },
  { text: '已自动禁用 亚托克斯', time: '13:05', tone: 'muted' },
  { text: '客户端重连成功', time: '12:48', tone: 'win' },
  { text: '已为 4 名队友点赞', time: '12:40', tone: 'blade' },
  { text: '符文页同步失败，已重试 1 次', time: '12:12', tone: 'loss' },
  { text: '已自动同意换位请求', time: '11:56', tone: 'muted' }
]

const configStore = useConfigStore()

/** 总开关（设计稿默认开启）：关闭后不触发任何规则 */
const masterEnabled = ref(true)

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

function toggleRule(rule: AutoRule): void {
  if (!masterEnabled.value) return
  // 只有 UI 状态，没有真实自动化实现
  rule.enabled = !rule.enabled
}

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
                    {{ rule.enabled && masterEnabled ? '已启用' : '已关闭' }}
                  </span>
                </div>
                <button
                  class="toggle"
                  :class="{ 'toggle--on': rule.enabled && masterEnabled }"
                  type="button"
                  role="switch"
                  :aria-checked="rule.enabled && masterEnabled"
                  :aria-label="rule.title"
                  :disabled="!masterEnabled"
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
                    {{ rule.enabled && masterEnabled ? '已启用' : '已关闭' }}
                  </span>
                </div>
                <button
                  class="toggle"
                  :class="{ 'toggle--on': rule.enabled && masterEnabled }"
                  type="button"
                  role="switch"
                  :aria-checked="rule.enabled && masterEnabled"
                  :aria-label="rule.title"
                  :disabled="!masterEnabled"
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
            <span class="card-head__sub">全局生效</span>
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
            <button
              class="card-head__action"
              type="button"
              :disabled="probing"
              @click="refreshConnection">
              {{ probing ? '检测中' : '重新检测' }}
            </button>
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

          <div v-for="(entry, index) in ACTIVITY_LOG" :key="index" class="log">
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
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}
.master__sub {
  font-family: var(--font-cn);
  font-size: 11px;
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
  font-size: 11px;
  color: var(--blade-strong);
  text-decoration: underline;
}
.master__elevate:disabled {
  opacity: 0.6;
}
.master__label {
  flex: none;
  font-family: var(--font-cn);
  font-size: 12px;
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
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}
.rule__title--off {
  color: var(--text-secondary);
}
.rule__state {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--win);
}
.rule__state--off {
  color: var(--text-muted);
}
.rule__desc {
  flex: 1;
  min-height: 0;
  font-family: var(--font-cn);
  font-size: 11px;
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
  font-size: 10px;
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
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}
.card-head__spacer {
  flex: 1;
}
.card-head__sub {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.card-head__action {
  font-family: var(--font-cn);
  font-size: 11px;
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
  font-size: 12px;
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
  font-size: 11px;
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
  font-size: 11px;
  font-weight: 600;
  color: var(--text-primary);
}
.status__meta {
  flex: 1;
  min-width: 0;
  text-align: right;
  font-family: var(--font-body);
  font-size: 10px;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.status__error {
  flex: none;
  font-family: var(--font-cn);
  font-size: 10px;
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
  font-size: 11px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.log__time {
  flex: none;
  font-family: var(--font-body);
  font-size: 10px;
  color: var(--text-muted);
}
</style>
