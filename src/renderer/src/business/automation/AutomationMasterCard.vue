<script setup lang="ts">
/** 自动化总开关卡（设计稿 MasterCard）：启用计数 / 权限 / 运行状态 / 导入导出 / 总开关。 */
import AppIcon from '@renderer/components/AppIcon.vue'

export interface AutomationMasterVm {
  enabledCount: number
  totalCount: number
  authorityText: string
  elevated: boolean
  relaunching: boolean
  running: boolean
  masterEnabled: boolean
}

defineProps<{ vm: AutomationMasterVm }>()
const emit = defineEmits<{ elevate: []; export: []; import: []; toggleMaster: [] }>()
</script>

<template>
  <section class="master">
    <div class="master__icon">
      <AppIcon name="zap" :size="20" />
    </div>
    <div class="master__text">
      <span class="master__title">自动化助手</span>
      <span class="master__sub">
        已启用 {{ vm.enabledCount }} / {{ vm.totalCount }} 项规则 · 基于 LCU 事件实时触发
        <span class="master__divider">·</span>
        <span class="master__authority">{{ vm.authorityText }}</span>
        <button
          v-if="!vm.elevated"
          class="master__elevate"
          type="button"
          :disabled="vm.relaunching"
          @click="emit('elevate')">
          以管理员身份重启
        </button>
      </span>
    </div>
    <span class="master__state" :class="vm.running ? 'master__state--on' : 'master__state--off'">
      <i class="master__dot" />
      {{ vm.running ? '运行中' : '已停止' }}
    </span>
    <button
      class="master__btn"
      type="button"
      title="导出规则配置到 userData/automation-export.json"
      @click="emit('export')">
      导出配置
    </button>
    <button
      class="master__btn"
      type="button"
      title="从同一文件导入规则配置"
      @click="emit('import')">
      导入配置
    </button>
    <span class="master__label">总开关</span>
    <button
      class="toggle toggle--master"
      :class="{ 'toggle--on': vm.masterEnabled }"
      type="button"
      role="switch"
      :aria-checked="vm.masterEnabled"
      aria-label="总开关"
      @click="emit('toggleMaster')">
      <span class="toggle__knob" />
    </button>
  </section>
</template>

<style scoped>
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
</style>
