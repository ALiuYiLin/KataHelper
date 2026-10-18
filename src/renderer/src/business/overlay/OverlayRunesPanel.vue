<script setup lang="ts">
/** 符文推荐面板：当前选中方案的符文树 + 候选列表（点一行切换选中）。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import type { RuneOption } from './types'

export interface OverlayRunesVm {
  selected: boolean
  keystoneIcon?: string
  primaryStyle: string
  winRateText: string
  parts: { primary: number[]; secondary: number[]; shards: number[] }
  options: RuneOption[]
  selectedIndex: number
  loading: boolean
  error: string
  runeIconOf: (id: number) => string | undefined
  runeNameOf: (id: number) => string | undefined
  shardLabelOf: (id: number) => string
  splitPerks: (ids: number[]) => { primary: number[]; secondary: number[]; shards: number[] }
  percentOf: (value: number) => string
}

defineProps<{ vm: OverlayRunesVm }>()
const emit = defineEmits<{ select: [index: number] }>()
</script>

<template>
  <section v-if="vm.selected" class="preview">
    <header class="preview__head">
      <i class="preview__keystone">
        <img v-if="vm.keystoneIcon" :src="vm.keystoneIcon" alt="" />
      </i>
      <span class="preview__title">{{ vm.primaryStyle }}</span>
      <span class="preview__spacer" />
      <span class="preview__rate">胜率 {{ vm.winRateText }}</span>
    </header>
    <div class="preview__tree">
      <div class="preview__main">
        <span
          v-for="id in vm.parts.primary"
          :key="id"
          class="rune rune--main"
          :title="vm.runeNameOf(id)">
          <img v-if="vm.runeIconOf(id)" :src="vm.runeIconOf(id)" alt="" />
        </span>
      </div>
      <div class="preview__sec">
        <span
          v-for="id in vm.parts.secondary"
          :key="id"
          class="rune rune--sec"
          :title="vm.runeNameOf(id)">
          <img v-if="vm.runeIconOf(id)" :src="vm.runeIconOf(id)" alt="" />
        </span>
      </div>
      <div class="preview__shards">
        <span v-for="id in vm.parts.shards" :key="id" class="shard" :title="vm.shardLabelOf(id)">
          {{ vm.shardLabelOf(id).slice(0, 2) }}
        </span>
      </div>
    </div>
  </section>

  <section class="list">
    <button
      v-for="(option, index) in vm.options"
      :key="index"
      class="option"
      :class="{ 'option--active': index === vm.selectedIndex }"
      type="button"
      @click="emit('select', index)">
      <i class="option__keystone">
        <img
          v-if="vm.runeIconOf(Number(option.keystone ?? 0))"
          :src="vm.runeIconOf(Number(option.keystone ?? 0))"
          alt="" />
      </i>
      <span class="option__info">
        <span class="option__name">
          {{ vm.runeNameOf(Number(option.keystone ?? 0)) || '未知符文' }}
        </span>
        <span class="option__runes">
          <i
            v-for="id in vm.splitPerks(option.perkIds).primary.slice(1)"
            :key="id"
            class="option__rune">
            <img v-if="vm.runeIconOf(id)" :src="vm.runeIconOf(id)" alt="" />
          </i>
          <i
            v-for="id in vm.splitPerks(option.perkIds).secondary.slice(0, 1)"
            :key="`s-${id}`"
            class="option__rune option__rune--sec">
            <img v-if="vm.runeIconOf(id)" :src="vm.runeIconOf(id)" alt="" />
          </i>
        </span>
      </span>
      <span class="option__rates">
        <span class="option__rate">胜率 {{ vm.percentOf(option.winRate) }}</span>
        <span class="option__rate option__rate--sub">选取 {{ vm.percentOf(option.pickRate) }}</span>
      </span>
    </button>

    <p v-if="!vm.options.length" class="empty">
      <AppIcon :name="vm.loading ? 'loader-circle' : 'triangle-alert'" :size="14" />
      <span>{{ vm.loading ? '正在拉推荐符文…' : vm.error || '这个英雄还没有推荐符文' }}</span>
    </p>
  </section>
</template>

<style scoped>
.preview {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: var(--r-lg);
  background: var(--bg-panel);
  border: 1px solid var(--border);
}

.preview__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.preview__keystone {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.preview__keystone img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.preview__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.preview__spacer {
  flex: 1;
}

.preview__rate {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--win);
}

.preview__tree {
  display: flex;
  align-items: center;
  gap: 10px;
}

.preview__main,
.preview__sec,
.preview__shards {
  display: flex;
  align-items: center;
  gap: 4px;
}

.rune {
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.rune--main {
  width: 30px;
  height: 30px;
}

.rune--sec {
  width: 26px;
  height: 26px;
  opacity: 0.9;
}

.rune img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.shard {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--slot);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.option {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 48px;
  padding: 0 8px;
  border-radius: var(--r-md);
  background: var(--bg-panel);
  border: 1px solid transparent;
  cursor: pointer;
  text-align: left;
}

.option:hover {
  border-color: var(--border-strong);
}

.option--active {
  border-color: var(--blade);
  background: var(--blade-soft);
}

.option__keystone {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.option__keystone img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.option__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.option__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.option__runes {
  display: flex;
  gap: 3px;
}

.option__rune {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.option__rune--sec {
  opacity: 0.75;
}

.option__rune img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.option__rates {
  flex: none;
  width: 74px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.option__rate {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--win);
}

.option__rate--sub {
  color: var(--text-muted);
}

.empty {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 12px 2px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>
