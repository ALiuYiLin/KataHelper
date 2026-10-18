<script setup lang="ts">
/** 快捷键卡（设计稿 RightRail 第一张）：键位示意。 */
import GlassCard from '@renderer/components/ui/GlassCard.vue'

export interface HotkeyVm {
  label: string
  keys: string
}

defineProps<{ hotkeys: HotkeyVm[] }>()
</script>

<template>
  <GlassCard :padding="18" :gap="10">
    <div class="card-head">
      <span class="card-head__title">快捷键</span>
      <span class="card-head__spacer" />
      <span class="card-head__sub">键位示意（全局快捷键未注册）</span>
    </div>

    <div v-for="hotkey in hotkeys" :key="hotkey.label" class="hotkey">
      <span class="hotkey__label">{{ hotkey.label }}</span>
      <span class="hotkey__spacer" />
      <span class="hotkey__key">{{ hotkey.keys }}</span>
    </div>
  </GlassCard>
</template>

<style scoped>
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
</style>
