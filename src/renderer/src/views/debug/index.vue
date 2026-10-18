<script setup lang="ts">
/**
 * 调试页（**仅 dev 注册路由**）：把调试面做得「能看能用」，而不是只能开控制台。
 *
 * 参照 LeagueAkari 的 Settings > Debug 页：
 * - 运行时信息（版本 / LCU 端口与凭据来源 / overlay 状态）
 * - 探针：列出 `__KATA_DEBUG__.list()`，逐个运行并看 JSON 结果
 * - LCU 状态镜像：开关 + 实时事件流（轮询模式，见 main/ipc/debug.ts 注释）
 * - 窗口控制：悬浮窗 show / hide / 置顶 / DevTools
 * - 设计对差：给出 `scripts/dev/design-parity.mjs` 的用法
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'

interface MirrorEvent {
  receivedAt: number
  uri: string
  eventType: string
}

const info = ref<Record<string, unknown> | null>(null)
const dump = ref<Record<string, unknown> | null>(null)
const probeNames = ref<string[]>([])
const probeResults = ref<Record<string, string>>({})
const mirrorOn = ref(false)
const events = ref<MirrorEvent[]>([])
const logLevel = ref<'normal' | 'verbose'>('normal')
const busy = ref(false)
const error = ref('')

let stopListener: (() => void) | null = null

const lcuText = computed(() => {
  const lcu = info.value?.lcu as { port?: number; source?: string; connected?: boolean } | undefined
  if (!lcu?.connected) return '未连接'
  return `${lcu.port ?? '—'} · ${lcu.source ?? '—'}`
})

const overlayText = computed(() => {
  const overlay = info.value?.overlay as { open?: boolean; pinned?: boolean } | undefined
  if (!overlay) return '—'
  return `${overlay.open ? '已打开' : '已关闭'}${overlay.pinned ? ' · 置顶' : ''}`
})

async function refresh(): Promise<void> {
  error.value = ''
  try {
    info.value = await window.__KATA_DEBUG__!.info()
    dump.value = await window.__KATA_DEBUG__!.dump()
    probeNames.value = window.__KATA_DEBUG__!.list()
    const level = info.value?.logLevel
    logLevel.value = level === 'verbose' ? 'verbose' : 'normal'
    const mirror = info.value?.lcuMirror as { on?: boolean } | undefined
    mirrorOn.value = Boolean(mirror?.on)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}

async function runProbe(name: string): Promise<void> {
  busy.value = true
  try {
    const result = await window.__KATA_DEBUG__!.probe(name)
    probeResults.value = { ...probeResults.value, [name]: JSON.stringify(result, null, 2) }
  } catch (e) {
    probeResults.value = {
      ...probeResults.value,
      [name]: `错误：${e instanceof Error ? e.message : String(e)}`
    }
  } finally {
    busy.value = false
  }
}

async function runAll(): Promise<void> {
  for (const name of probeNames.value) await runProbe(name)
}

async function toggleMirror(): Promise<void> {
  const result = await window.__KATA_DEBUG__!.lcuMirror(!mirrorOn.value)
  mirrorOn.value = Boolean(result.on)
  if (!mirrorOn.value) events.value = []
}

async function setLogLevel(level: 'normal' | 'verbose'): Promise<void> {
  const result = await window.__KATA_DEBUG__!.logLevel(level)
  logLevel.value = result.logLevel === 'verbose' ? 'verbose' : 'normal'
}

async function windowAction(action: 'show' | 'hide' | 'pin' | 'devtools'): Promise<void> {
  await window.api.debugWindow(action, action === 'pin' ? !(info.value?.overlay as { pinned?: boolean })?.pinned : undefined)
  await refresh()
}

onMounted(async () => {
  await refresh()
  stopListener = window.api.onDebugLcuEvent((payload) => {
    const event = payload as MirrorEvent
    events.value = [event, ...events.value].slice(0, 50)
  })
})

onBeforeUnmount(() => {
  stopListener?.()
  if (mirrorOn.value) void window.__KATA_DEBUG__?.lcuMirror(false)
})
</script>

<template>
  <div class="debug">
    <header class="debug__head">
      <h1 class="debug__title"><AppIcon name="bug" :size="16" /> 调试台</h1>
      <span class="debug__tag">仅开发构建</span>
      <span class="debug__spacer" />
      <button class="btn" type="button" :disabled="busy" @click="refresh">刷新</button>
      <button class="btn btn--primary" type="button" :disabled="busy || !probeNames.length" @click="runAll">
        跑全部探针
      </button>
    </header>

    <p v-if="error" class="debug__error">{{ error }}</p>

    <section class="card">
      <h2 class="card__title">运行时</h2>
      <dl class="grid">
        <dt>版本</dt>
        <dd>{{ info?.appVersion ?? '—' }}</dd>
        <dt>Electron / Node / Chrome</dt>
        <dd>{{ info?.electron ?? '—' }} / {{ info?.node ?? '—' }} / {{ info?.chrome ?? '—' }}</dd>
        <dt>LCU</dt>
        <dd>{{ lcuText }}</dd>
        <dt>悬浮窗</dt>
        <dd>{{ overlayText }}</dd>
        <dt>userData</dt>
        <dd class="mono">{{ dump?.userData ?? '—' }}</dd>
      </dl>
      <div class="row">
        <button class="btn" type="button" @click="windowAction('show')">打开悬浮窗</button>
        <button class="btn" type="button" @click="windowAction('hide')">隐藏悬浮窗</button>
        <button class="btn" type="button" @click="windowAction('pin')">切换置顶</button>
        <button class="btn" type="button" @click="windowAction('devtools')">DevTools</button>
        <span class="row__gap" />
        <button
          class="btn"
          :class="{ 'btn--primary': logLevel === 'verbose' }"
          type="button"
          @click="setLogLevel(logLevel === 'verbose' ? 'normal' : 'verbose')">
          日志级别：{{ logLevel }}
        </button>
      </div>
    </section>

    <section class="card">
      <h2 class="card__title">
        LCU 状态镜像
        <span class="card__hint">轮询 2s · 差分推送（非原始事件流）</span>
        <button class="btn" :class="{ 'btn--primary': mirrorOn }" type="button" @click="toggleMirror">
          {{ mirrorOn ? '关闭' : '开启' }}
        </button>
      </h2>
      <ul v-if="events.length" class="events">
        <li v-for="(event, index) in events" :key="index" class="events__item mono">
          <span class="events__time">{{ new Date(event.receivedAt).toLocaleTimeString() }}</span>
          <span class="events__type">{{ event.eventType }}</span>
          <span class="events__uri">{{ event.uri }}</span>
        </li>
      </ul>
      <p v-else class="card__empty">还没收到事件（客户端没变化时只有 Initial 三条）</p>
    </section>

    <section class="card">
      <h2 class="card__title">
        探针
        <span class="card__hint">{{ probeNames.length }} 个 · 对应 scripts/dev/probe.mjs</span>
      </h2>
      <div v-for="name in probeNames" :key="name" class="probe">
        <button class="btn" type="button" :disabled="busy" @click="runProbe(name)">{{ name }}</button>
        <pre v-if="probeResults[name]" class="probe__json mono">{{ probeResults[name] }}</pre>
      </div>
    </section>

    <section class="card">
      <h2 class="card__title">设计对差</h2>
      <pre class="probe__json mono">node scripts/dev/design-parity.mjs overview --open-match
node scripts/dev/design-parity.mjs --all --open-match
node scripts/dev/design-parity.mjs overview --update   # 更新基线</pre>
    </section>
  </div>
</template>

<style scoped>
.debug {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  min-height: 0;
  overflow: auto;
  font-family: var(--font-cn);
}
.debug__head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.debug__title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--text-primary);
}
.debug__tag {
  padding: 1px 8px;
  border-radius: 6px;
  background: var(--blade-soft);
  color: var(--blade);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.debug__spacer {
  flex: 1;
}
.debug__error {
  margin: 0;
  padding: 6px 10px;
  border-radius: var(--r-sm);
  background: var(--loss-soft);
  color: var(--loss);
  font-size: var(--fs-xs);
}
.card {
  padding: 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  background: var(--bg-panel);
}
.card__title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
}
.card__hint {
  font-size: var(--fs-xs);
  font-weight: 400;
  color: var(--text-muted);
}
.card__empty {
  margin: 0;
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.grid {
  display: grid;
  grid-template-columns: 180px 1fr;
  gap: 4px 10px;
  margin: 0 0 8px;
  font-size: var(--fs-xs);
}
.grid dt {
  color: var(--text-muted);
}
.grid dd {
  margin: 0;
  color: var(--text-primary);
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.row__gap {
  flex: 1;
}
.btn {
  padding: 4px 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-hover);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.btn:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: var(--blade);
}
.btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.btn--primary {
  background: var(--blade);
  border-color: var(--blade);
  color: #fff;
}
.events {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 220px;
  overflow: auto;
}
.events__item {
  display: flex;
  gap: 10px;
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.events__time {
  flex: none;
  width: 90px;
  color: var(--text-muted);
}
.events__type {
  flex: none;
  width: 64px;
  color: var(--blade);
}
.events__uri {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.probe {
  margin-bottom: 6px;
}
.probe__json {
  margin: 6px 0 0;
  padding: 8px;
  border-radius: var(--r-sm);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.45;
  max-height: 260px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
.mono {
  font-family: var(--font-body);
}
</style>
