<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import NavItem from '@renderer/components/ui/NavItem.vue'
import { useConfigStore } from '@renderer/store/config'
import { getProfileIconUrl } from '@renderer/store'
import { useSummonerStore } from '@renderer/store/summoner'
import { automation } from '@10coding/kata-automation/renderer'

const route = useRoute()
const configStore = useConfigStore()
const summoner = useSummonerStore()

/** 我的召唤师头像（DDragon profileicon）；拿不到就空串，Avatar 会退回首字 */
const myAvatarUrl = computed(() => getProfileIconUrl(summoner.profile?.profileIconId))

const NAV = [
  { path: '/record', icon: 'home', label: '战绩查询' },
  { path: '/game', icon: 'radio', label: '对局助手' },
  { path: '/champions', icon: 'trophy', label: '英雄数据' },
  { path: '/rank', icon: 'bar-chart-3', label: '排行榜' },
  { path: '/automation', icon: 'zap', label: '自动化' },
  { path: '/settings', icon: 'settings', label: '设置' }
]

const connected = computed(() => Boolean(configStore.appPort.value))
const port = computed(() => configStore.appPort.value ?? '')

/**
 * 设计稿这行是「符文中 · 自动导入已开启」，优先显示自动化引擎的真实状态：
 * 总开关开着 + 自动导入符文开着，才说「符文中」；否则退回显示 LCU 端口。
 */
const runeStatus = ref('')
onMounted(async () => {
  try {
    const state = await automation.get()
    const on = state.settings.master && state.settings.rules.autoRunes.enabled && state.running
    runeStatus.value = on ? '符文中 · 自动导入已开启' : ''
  } catch {
    runeStatus.value = ''
  }
})
</script>

<template>
  <aside class="sidebar">
    <div class="sidebar__logo drag">
      <div class="sidebar__mark">
        <AppIcon name="swords" :size="18" />
      </div>
      <div class="sidebar__brand">
        <span class="sidebar__brand-cn">峡谷战报</span>
        <span class="sidebar__brand-en">RIFT REPORT</span>
      </div>
    </div>

    <div class="sidebar__gap" />
    <span class="sidebar__nav-label">导航</span>

    <nav class="sidebar__nav">
      <RouterLink
        v-for="item in NAV"
        :key="item.path"
        :to="item.path"
        class="sidebar__link no-drag">
        <NavItem :icon="item.icon" :label="item.label" :active="route.path === item.path" />
      </RouterLink>
    </nav>

    <div class="sidebar__spacer" />

    <div class="sidebar__status">
      <div class="sidebar__status-row">
        <span class="sidebar__dot" :class="{ 'sidebar__dot--off': !connected }" />
        <span class="sidebar__status-text">{{ connected ? '已连接客户端' : '未连接客户端' }}</span>
      </div>
      <span class="sidebar__meta">
        {{ connected ? runeStatus || `LCU · 端口 ${port}` : '请先启动英雄联盟客户端' }}
      </span>
    </div>

    <RouterLink to="/settings" class="sidebar__user no-drag">
      <Avatar :size="32" :radius="9" :initial="summoner.initial || '?'" :src="myAvatarUrl" />
      <div class="sidebar__user-info">
        <span class="sidebar__user-name">{{ summoner.gameName || '未获取到召唤师' }}</span>
        <span class="sidebar__user-level">Lv. {{ summoner.level }}</span>
      </div>
      <AppIcon name="chevrons-up-down" :size="14" class="sidebar__caret" />
    </RouterLink>
  </aside>
</template>

<style scoped>
.sidebar {
  position: relative;
  z-index: 1;
  flex: none;
  width: var(--sidebar-w);
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 20px 14px;
  background: var(--glass-sidebar);
  backdrop-filter: blur(14px);
  border-right: 1px solid var(--border-glass-soft);
}
.sidebar__logo {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 6px;
}
.sidebar__mark {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: var(--r-md);
  background: var(--blade-gradient);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
}
.sidebar__brand {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.sidebar__brand-cn {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
}
.sidebar__brand-en {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}
.sidebar__gap {
  height: 18px;
}
.sidebar__nav-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  padding-left: 4px;
}
.sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sidebar__link {
  display: block;
}
.sidebar__spacer {
  flex: 1;
}
.sidebar__status {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  border-radius: 12px;
  background: var(--bg-panel);
  border: 1px solid var(--border-glass-soft);
}
.sidebar__status-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sidebar__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--win);
}
.sidebar__dot--off {
  background: var(--text-muted);
}
.sidebar__status-text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.sidebar__meta {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.sidebar__user {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px;
  border-radius: 12px;
  border: 1px solid transparent;
  transition:
    background 0.15s ease,
    border-color 0.15s ease;
}
.sidebar__user:hover {
  background: var(--bg-hover);
  border-color: var(--border-glass-soft);
}
.sidebar__user-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.sidebar__user-name {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sidebar__user-level {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.sidebar__caret {
  color: var(--text-muted);
}
</style>
