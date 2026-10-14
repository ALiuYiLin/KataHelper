<script setup lang="ts">
import AppIcon from '@renderer/components/AppIcon.vue'
import { getItemIconUrl } from '@renderer/store'
import { useChampionStore } from '@renderer/store/champion'
import { getChampionIconUrl } from '@renderer/utils'
import { ITEMS_MOCK, MY_PICK_MOCK, RUNES_MOCK, SPELLS_MOCK, type ChampRef } from './mock'

/**
 * 英雄引用 → 展示用数据。英雄名与头像是**真实数据**（DDragon），
 * 查不到时回落到设计稿文案；再查不到返回 undefined，不拼 `undefined.png`。
 */
function champOf(ref?: ChampRef): { name: string; initial: string; icon?: string } | undefined {
  if (!ref) return undefined
  const store = useChampionStore()
  const all = Object.values(store.champions ?? {}) as { key: string; id: string; name: string }[]
  const hit =
    (ref.id !== undefined ? all.find((item) => String(item.key) === String(ref.id)) : undefined) ??
    (ref.name ? all.find((item) => item.name === ref.name) : undefined)
  if (hit) {
    return {
      name: hit.name,
      initial: hit.name.slice(0, 1),
      icon: getChampionIconUrl(Number(hit.key))
    }
  }
  if (!ref.name) return undefined
  return { name: ref.name, initial: ref.name.slice(0, 1) }
}

const champion = champOf(MY_PICK_MOCK.champion)
const watermark = champion?.initial ?? '?'
const itemIds = ITEMS_MOCK.ids
</script>

<template>
  <section class="pick">
    <header class="pick__head">
      <span class="pick__title">我的选择</span>
      <span class="pick__flex" />
      <span class="pick__role">
        <AppIcon name="target" :size="11" />
        <span>{{ MY_PICK_MOCK.role }}</span>
      </span>
    </header>

    <div class="pick__showcase" :style="{ background: MY_PICK_MOCK.showcase }">
      <img v-if="champion?.icon" class="pick__art" :src="champion.icon" alt="" />
      <span class="pick__watermark">{{ watermark }}</span>
      <div class="pick__showcase-body">
        <span class="pick__name">{{ champion?.name ?? '?' }}</span>
        <span class="pick__subtitle">{{ MY_PICK_MOCK.subtitle }}</span>
        <span class="pick__mastery">{{ MY_PICK_MOCK.mastery }}</span>
      </div>
      <div class="pick__spells">
        <span
          v-for="spell in SPELLS_MOCK"
          :key="spell.name"
          class="pick__spell"
          :class="{ 'pick__spell--gold': spell.gold }"
          :title="spell.name">
          <AppIcon :name="spell.icon" :size="16" />
        </span>
      </div>
    </div>

    <section class="block">
      <header class="block__head">
        <span class="block__title">推荐符文</span>
        <span class="block__flex" />
        <span class="block__action">一键应用</span>
      </header>
      <div v-for="rune in RUNES_MOCK" :key="rune.keystone" class="rune">
        <span class="rune__icon" :style="{ background: rune.color }">
          <AppIcon :name="rune.icon" :size="14" />
        </span>
        <span class="rune__info">
          <span class="rune__tree">{{ rune.tree }}</span>
          <span class="rune__keystone">{{ rune.keystone }}</span>
        </span>
        <AppIcon name="chevron-right" :size="14" class="rune__chev" />
      </div>
    </section>

    <section class="block">
      <header class="block__head">
        <span class="block__title">推荐出装</span>
        <span class="block__flex" />
        <span class="block__action block__action--gold">{{ ITEMS_MOCK.price }}</span>
      </header>
      <div class="items">
        <span
          v-for="(itemId, index) in itemIds"
          :key="itemId"
          class="item"
          :class="{ 'item--core': index < 3 }">
          <img
            v-if="getItemIconUrl(itemId)"
            class="item__icon"
            :src="getItemIconUrl(itemId)"
            alt="" />
          <span v-else class="item__idx">{{ index + 1 }}</span>
        </span>
      </div>
    </section>

    <span class="pick__grow" />

    <!-- 导入符文 / 出装需要 LCU 的 perks 与 item-set 封装，项目里没有实现 -->
    <!-- TODO(数据源): 接 LCU /lol-perks/v1/pages 与 /lol-item-sets/v1/item-sets 后才能真的导入 -->
    <button class="pick__apply" type="button" aria-disabled="true" disabled>
      <AppIcon name="download" :size="16" />
      <span>导入符文与出装</span>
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
}
.pick__spell--gold {
  color: var(--blade-gold);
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
}
.pick__apply:disabled {
  cursor: not-allowed;
  opacity: 0.72;
}
</style>
