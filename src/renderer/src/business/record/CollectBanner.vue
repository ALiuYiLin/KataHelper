<script setup lang="ts">
/** 采集模式横幅（设计稿 zRdg0 的 CollectBanner）：进度 / 分页 / 继续·中止·回到常规页。 */
export interface CollectVm {
  collecting: boolean
  pages: number
  scanned: number
  hits: number
  error?: string
  page: number
  pageCount: number
}

defineProps<{ vm: CollectVm }>()
const emit = defineEmits<{
  prev: []
  next: []
  continue: []
  stop: []
  back: []
}>()
</script>

<template>
  <div class="collect">
    <div class="collect__left">
      <span class="collect__dot" :class="{ 'collect__dot--busy': vm.collecting }" />
      <span class="collect__title">
        采集模式 · 已收集 {{ vm.pages }} 页
        <template v-if="vm.collecting">（进行中…）</template>
      </span>
    </div>
    <span class="collect__sub">
      已扫描 {{ vm.scanned }} 场 · 命中 {{ vm.hits }} 场
      <template v-if="vm.error">· {{ vm.error }}</template>
    </span>
    <span class="collect__spacer" />
    <span v-if="vm.pageCount > 1" class="collect__pager">
      <button class="collect__btn" type="button" :disabled="vm.page <= 1" @click="emit('prev')">
        ‹
      </button>
      <span class="collect__page">{{ vm.page }} / {{ vm.pageCount }}</span>
      <button
        class="collect__btn"
        type="button"
        :disabled="vm.page >= vm.pageCount"
        @click="emit('next')">
        ›
      </button>
    </span>
    <button class="collect__btn" type="button" :disabled="vm.collecting" @click="emit('continue')">
      继续采集
    </button>
    <button class="collect__btn" type="button" :disabled="!vm.collecting" @click="emit('stop')">
      中止采集
    </button>
    <button class="collect__btn collect__btn--primary" type="button" @click="emit('back')">
      重新加载常规页
    </button>
  </div>
</template>

<style scoped>
.collect {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--r-md);
  border: 1px solid color-mix(in srgb, var(--blade) 35%, var(--border));
  background: var(--blade-soft);
}

.collect__left {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: none;
}

.collect__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-muted);
}

.collect__dot--busy {
  background: var(--blade);
  animation: collect-pulse 1.2s ease-in-out infinite;
}

.collect__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}

.collect__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.collect__spacer {
  flex: 1;
  min-width: 8px;
}

.collect__btn {
  flex: none;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}

.collect__btn:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.collect__btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.collect__pager {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.collect__page {
  min-width: 46px;
  text-align: center;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.collect__btn--primary {
  background: var(--blade);
  border-color: transparent;
  color: #fff;
  font-weight: 600;
}

.collect__btn--primary:hover:not(:disabled) {
  color: #fff;
  filter: brightness(1.08);
}
</style>
