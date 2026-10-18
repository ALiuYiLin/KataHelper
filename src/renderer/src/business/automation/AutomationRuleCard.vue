<script setup lang="ts">
/**
 * 自动化规则卡（设计稿 AutoGrid 的 RuleCard）。
 *
 * 两列共用同一个组件 —— 原页面把这段标记抄了两遍（各 47 行），抽出来去掉重复。
 */
import AppIcon from '@renderer/components/AppIcon.vue'

export interface AutomationRuleVm {
  id: string
  icon: string
  title: string
  desc: string
  config: string
  enabled: boolean
  implemented: boolean
}

defineProps<{ vm: { rule: AutomationRuleVm; masterEnabled: boolean } }>()
const emit = defineEmits<{ toggle: [] }>()
</script>

<template>
  <article class="rule" :class="{ 'rule--on': vm.rule.enabled && vm.masterEnabled }">
    <header class="rule__head">
      <div class="rule__icon" :class="{ 'rule__icon--on': vm.rule.enabled && vm.masterEnabled }">
        <AppIcon :name="vm.rule.icon" :size="17" />
      </div>
      <div class="rule__titles">
        <span
          class="rule__title"
          :class="{ 'rule__title--off': !vm.rule.enabled || !vm.masterEnabled }">
          {{ vm.rule.title }}
        </span>
        <span
          class="rule__state"
          :class="{ 'rule__state--off': !vm.rule.enabled || !vm.masterEnabled }">
          {{
            !vm.rule.implemented
              ? '未接入'
              : vm.rule.enabled && vm.masterEnabled
                ? '已启用'
                : '已关闭'
          }}
        </span>
      </div>
      <button
        class="toggle"
        :class="{ 'toggle--on': vm.rule.enabled && vm.masterEnabled }"
        type="button"
        role="switch"
        :aria-checked="vm.rule.enabled && vm.masterEnabled"
        :aria-label="vm.rule.title"
        :disabled="!vm.masterEnabled || !vm.rule.implemented"
        @click="emit('toggle')">
        <span class="toggle__knob" />
      </button>
    </header>
    <p class="rule__desc">{{ vm.rule.desc }}</p>
    <div class="rule__config">
      <AppIcon name="settings-2" :size="11" />
      <span class="rule__config-text">{{ vm.rule.config }}</span>
    </div>
  </article>
</template>

<style scoped>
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
</style>
