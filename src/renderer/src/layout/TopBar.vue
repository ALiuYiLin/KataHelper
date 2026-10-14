<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import IconButton from '@renderer/components/ui/IconButton.vue'
import { useConfigStore } from '@renderer/store/config'
import { useSummonerStore } from '@renderer/store/summoner'

const configStore = useConfigStore()
const summoner = useSummonerStore()

const query = computed(() => summoner.nameWithTag || '搜索召唤师、英雄、对局…')
const serverName = computed(() => configStore.platformName.value || '未知大区')

const minimize = (): void => window.api.windowControl('minimize')
const toggleMaximize = (): void => window.api.windowControl('toggle-maximize')
const close = (): void => window.api.windowControl('close')
</script>

<template>
  <header class="topbar drag">
    <div class="topbar__search no-drag">
      <AppIcon name="search" :size="16" class="topbar__search-icon" />
      <span class="topbar__query">{{ query }}</span>
      <span class="topbar__flex" />
      <span class="topbar__kbd">Ctrl K</span>
    </div>

    <span class="topbar__flex" />

    <button class="topbar__server no-drag" type="button">
      <span class="topbar__server-dot" />
      <span class="topbar__server-text">{{ serverName }}</span>
      <AppIcon name="chevron-down" :size="13" class="topbar__server-caret" />
    </button>

    <IconButton icon="refresh-cw" />
    <IconButton icon="bell" badge />

    <span class="topbar__divider" />

    <IconButton icon="minus" @click="minimize" />
    <IconButton icon="square" @click="toggleMaximize" />
    <IconButton icon="x" @click="close" />
  </header>
</template>

<style scoped>
.topbar {
  flex: none;
  height: var(--topbar-h);
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 24px;
  background: var(--glass-topbar);
  border-bottom: 1px solid var(--border-topbar);
  backdrop-filter: blur(10px);
}
.topbar__search {
  width: 360px;
  height: 40px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  border-radius: 12px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
}
.topbar__search-icon {
  color: var(--text-muted);
}
.topbar__query {
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.topbar__kbd {
  flex: none;
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--bg-elevated);
  font-family: var(--font-body);
  font-size: 10px;
  font-weight: 600;
  color: var(--text-muted);
}
.topbar__flex {
  flex: 1;
}
.topbar__server {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border-radius: var(--r-md);
  background: var(--bg-panel);
  border: 1px solid var(--border);
}
.topbar__server-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--blade-gold);
}
.topbar__server-text {
  font-family: var(--font-cn);
  font-size: 12px;
  color: var(--text-secondary);
}
.topbar__server-caret {
  color: var(--text-muted);
}
.topbar__divider {
  width: 1px;
  height: 20px;
  background: var(--border);
}
</style>
