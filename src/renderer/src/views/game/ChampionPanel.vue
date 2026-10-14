<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import type { BuildView, ImportState, MyPickView, RuneRowView } from './types'
import { SHOWCASE_GRADIENT } from './mock'

const props = defineProps<{
  pick: MyPickView
  /** 推荐符文（真实 getRecommendedPerkPages，第一套） */
  runes: RuneRowView[]
  runeError: string
  build: BuildView | null
  buildPriceText: string
  /** 出装来源说明：有官方推荐时是「国服官方推荐 · 16.20 · 10-13 · 核心选取 …」 */
  buildNote: string
  /** itemId → DDragon 图标（getItemIconUrl 在 store 为空时返回空串） */
  buildIcons: Record<number, string>
  importState: ImportState
  canImport: boolean
}>()

const emit = defineEmits<{ import: [] }>()

const champion = computed(() => props.pick.champion)
const watermark = computed(() => champion.value?.initial ?? '?')

/** 6 个出装格子：有统计就显示真实装备，没有就用设计稿的序号占位 */
const itemSlots = computed<{ id: number; icon?: string }[]>(() => {
  const items = props.build?.items ?? []
  if (items.length) {
    return items.map((item) => ({ id: item.id, icon: props.buildIcons[item.id] }))
  }
  return Array.from({ length: 6 }, (_, index) => ({ id: -index - 1, icon: undefined }))
})

const applyLabel = computed(() => {
  if (props.importState.status === 'loading') return '导入中…'
  if (props.importState.status === 'done') return '符文已导入'
  if (props.importState.status === 'error') return '重新导入符文'
  return '导入符文与出装'
})

const applyTone = computed(() => {
  if (props.importState.status === 'done') return 'pick__msg--done'
  if (props.importState.status === 'error') return 'pick__msg--error'
  return ''
})
</script>

<template>
  <section class="pick">
    <header class="pick__head">
      <span class="pick__title">我的选择</span>
      <span class="pick__flex" />
      <span class="pick__role">
        <AppIcon name="target" :size="11" />
        <span>{{ pick.role }}</span>
      </span>
    </header>

    <div class="pick__showcase" :style="{ background: SHOWCASE_GRADIENT }">
      <img v-if="champion?.icon" class="pick__art" :src="champion.icon" alt="" />
      <span class="pick__watermark">{{ watermark }}</span>
      <div class="pick__showcase-body">
        <span class="pick__name">{{ champion?.name ?? '尚未选择英雄' }}</span>
        <span class="pick__subtitle">{{ pick.subtitle }}</span>
        <span class="pick__mastery">{{ pick.mastery }}</span>
      </div>
      <div class="pick__spells">
        <span
          v-for="(spell, index) in pick.spells"
          :key="index"
          class="pick__spell"
          :class="{ 'pick__spell--gold': index === 0 }"
          :title="spell.name || '召唤师技能未同步'">
          <img v-if="spell.icon" class="pick__spell-icon" :src="spell.icon" alt="" />
          <!-- 拿不到真实技能图标时沿用设计稿的占位图标 -->
          <AppIcon v-else :name="spell.fallback" :size="16" />
        </span>
      </div>
    </div>

    <section class="block">
      <header class="block__head">
        <span class="block__title">推荐符文</span>
        <span class="block__flex" />
        <span class="block__action">一键应用</span>
      </header>
      <div v-for="rune in runes" :key="rune.tree" class="rune">
        <span class="rune__icon" :style="{ background: rune.color }">
          <AppIcon :name="rune.icon" :size="14" />
        </span>
        <span class="rune__info">
          <span class="rune__tree">{{ rune.tree }}</span>
          <span class="rune__keystone">{{ rune.keystone }}</span>
        </span>
        <AppIcon name="chevron-right" :size="14" class="rune__chev" />
      </div>
      <span v-if="!runes.length" class="block__empty">{{ runeError || '暂无推荐符文' }}</span>
    </section>

    <section class="block">
      <header class="block__head">
        <!--
          有官方推荐（101 数据站，按英雄+分路+段位档统计）时就是「推荐出装」；
          拿不到才退回「我自己近 20 局的常用出装」。两种情况都在副标题里写明来源。
        -->
        <span
          class="block__title"
          :title="buildNote || '数据源：我自己近 20 局里这个英雄的常用出装'">
          {{ buildNote ? '推荐出装' : '常用出装' }}
        </span>
        <span class="block__flex" />
        <span class="block__action block__action--gold">{{ buildPriceText }}</span>
      </header>
      <div class="items">
        <span
          v-for="(item, index) in itemSlots"
          :key="item.id"
          class="item"
          :class="{ 'item--core': index < 3 }"
          :title="build?.items[index]?.name ?? ''">
          <img v-if="item.icon" class="item__icon" :src="item.icon" alt="" />
          <span v-else class="item__idx">{{ index + 1 }}</span>
        </span>
      </div>
      <span v-if="buildNote" class="block__empty">{{ buildNote }}</span>
      <span v-else-if="build && !build.items.length" class="block__empty">
        近期没有玩过这个英雄，暂无常用出装
      </span>
    </section>

    <span class="pick__grow" />

    <span v-if="importState.message" class="pick__msg" :class="applyTone">
      {{ importState.message }}
    </span>
    <button
      class="pick__apply"
      type="button"
      :disabled="!canImport"
      :title="
        canImport
          ? '把推荐符文页导入客户端（名称：卡特助手 · 英雄名）'
          : '选好英雄并拿到推荐符文后才能导入'
      "
      @click="emit('import')">
      <AppIcon name="download" :size="16" />
      <span>{{ applyLabel }}</span>
    </button>
  </section>
</template>

<style scoped>
.pick {
  flex: none;
  width: 320px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.pick__head {
  flex: none;
  display: flex;
  align-items: center;
}
.pick__title {
  font-family: var(--font-cn);
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}
.pick__flex {
  flex: 1;
}
.pick__role {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-family: var(--font-cn);
  font-size: 10px;
  font-weight: 600;
}

.pick__showcase {
  position: relative;
  flex: none;
  height: 130px;
  border-radius: 16px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 5px;
  padding: 16px;
}
.pick__art {
  position: absolute;
  right: 0;
  top: 0;
  height: 100%;
  width: 60%;
  object-fit: cover;
  object-position: top center;
  opacity: 0.35;
}
.pick__watermark {
  position: absolute;
  left: 8px;
  top: -46px;
  font-family: var(--font-cn);
  font-size: 150px;
  font-weight: 700;
  line-height: 1;
  color: #fff;
  opacity: 0.08;
  pointer-events: none;
}
.pick__showcase-body {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.pick__name {
  font-family: var(--font-cn);
  font-size: 26px;
  font-weight: 700;
  color: #fff;
}
.pick__subtitle {
  font-family: var(--font-cn);
  font-size: 11px;
  color: #c9d2e2;
}
.pick__mastery {
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 600;
  color: var(--win);
}
.pick__spells {
  position: absolute;
  right: 16px;
  top: 12px;
  display: flex;
  gap: 6px;
}
.pick__spell {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--bg-app);
  border: 1px solid var(--border-strong);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  overflow: hidden;
}
.pick__spell--gold {
  color: var(--blade-gold);
}
.pick__spell-icon {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.block {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.block__head {
  display: flex;
  align-items: center;
}
.block__title {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}
.block__flex {
  flex: 1;
}
.block__action {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--blade-strong);
}
.block__action--gold {
  font-family: var(--font-body);
  color: var(--blade-gold);
}
.block__empty {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}

.rune {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--bg-elevated);
}
.rune__icon {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--bg-app);
}
.rune__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.rune__tree {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.rune__keystone {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}
.rune__chev {
  color: var(--text-muted);
}

.items {
  display: flex;
  gap: 6px;
}
.item {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 11px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-hover);
}
.item--core {
  border: 1px solid var(--blade-gold);
}
.item__icon {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.item__idx {
  font-family: var(--font-body);
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  opacity: 0.55;
}

.pick__grow {
  flex: 1;
  min-height: 0;
}
.pick__msg {
  flex: none;
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-secondary);
}
.pick__msg--done {
  color: var(--win);
}
.pick__msg--error {
  color: var(--loss);
}
.pick__apply {
  flex: none;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 12px;
  background: var(--blade);
  color: #fff;
  font-family: var(--font-cn);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.pick__apply:disabled {
  cursor: not-allowed;
  opacity: 0.72;
}
</style>
