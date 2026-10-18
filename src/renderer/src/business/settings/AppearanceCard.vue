<script setup lang="ts">
/** 外观卡：主题 / 强调色 / 界面密度 / 窗口效果。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const {
  theme,
  setTheme,
  THEME_OPTIONS,
  accent,
  ACCENTS,
  density,
  DENSITY_OPTIONS,
  windowEffect,
  windowEffectSupported
} = useSettingsPage()
</script>

<template>
  <SettingsCard title="外观" sub="主题、强调色与界面密度" :gap="16">
    <template #actions>
      <!-- 设计稿原文案，保持不动 -->
      <span class="tag tag--blade">浅色主题已支持</span>
    </template>

    <p class="group-label">主题</p>

    <div class="themes">
      <button
        v-for="item in THEME_OPTIONS"
        :key="item.value"
        class="theme"
        :class="{ 'theme--active': theme === item.value }"
        type="button"
        @click="setTheme(item.value)">
        <span class="theme__preview" :class="`theme__preview--${item.value}`">
          <span class="theme__side" />
          <template v-if="item.value === 'system'">
            <span class="theme__side theme__side--light" />
          </template>
          <span class="theme__bars">
            <span class="theme__bar" />
            <span
              class="theme__bar theme__bar--soft"
              :class="{ 'theme__bar--light': item.value === 'system' }" />
            <span class="theme__accent" />
          </span>
        </span>
        <span class="theme__label-row">
          <span class="theme__label">{{ item.label }}</span>
          <span class="theme__flex" />
          <AppIcon
            v-if="theme === item.value"
            name="circle-check"
            :size="14"
            class="theme__check" />
        </span>
      </button>
    </div>

    <div class="row row--split">
      <div class="row__text">
        <h3 class="row__title">强调色</h3>
        <p class="row__desc">用于按钮、选中态与关键数据</p>
      </div>
      <div class="swatches">
        <button
          v-for="item in ACCENTS"
          :key="item.value"
          class="swatch"
          :class="{ 'swatch--active': accent === item.value }"
          :style="{ background: item.color }"
          type="button"
          @click="accent = item.value">
          <AppIcon v-if="accent === item.value" name="check" :size="14" class="swatch__check" />
        </button>
      </div>
    </div>

    <div class="row">
      <div class="row__text">
        <h3 class="row__title">界面密度</h3>
        <p class="row__desc">紧凑 = 更多数据，宽松 = 更大间距</p>
      </div>
      <span class="row__flex" />
      <Segmented v-model="density" :options="DENSITY_OPTIONS" />
    </div>

    <div class="row">
      <div class="row__text">
        <h3 class="row__title">窗口效果</h3>
        <p class="row__desc">
          {{ windowEffectSupported ? '启用亚克力模糊（Win11 22H2+）' : '当前系统不支持亚克力材质' }}
        </p>
      </div>
      <span class="row__flex" />
      <button
        class="switch"
        :class="{ 'switch--on': windowEffect }"
        type="button"
        role="switch"
        :aria-checked="windowEffect"
        @click="windowEffect = !windowEffect">
        <span class="switch__knob" />
      </button>
    </div>
  </SettingsCard>
</template>

<style scoped>
/* 主题缩略图：颜色是缩略图自己的内容，不跟当前界面主题走 */
.themes {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}
.theme {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}
.theme__preview {
  position: relative;
  display: flex;
  height: 60px;
  border-radius: var(--r-md);
  overflow: hidden;
  border: 1.5px solid transparent;
  background: #0b0e14;
}
.theme--active .theme__preview {
  border-color: var(--accent);
}
.theme__preview--light {
  background: #f4f6fb;
}
.theme__preview--blade {
  background: linear-gradient(135deg, #1b0d10 0%, #2a1114 100%);
}
.theme__preview--ember,
.theme__preview--gold {
  background: #12100b;
}
.theme__preview--system {
  background: linear-gradient(90deg, #0b0e14 50%, #f4f6fb 50%);
}
.theme__side {
  width: 22px;
  background: #00000059;
}
.theme__side--light {
  background: #ffffffb3;
}
.theme__bars {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 7px;
}
.theme__bar {
  height: 6px;
  border-radius: 3px;
  background: #ffffff2e;
}
.theme__bar--soft {
  width: 65%;
}
.theme__bar--light {
  background: #0b0e142e;
}
.theme__accent {
  width: 22px;
  height: 7px;
  border-radius: 4px;
  background: #ff3b2f;
}
.theme__preview--light .theme__accent {
  background: #2e6fe0;
}
.theme__preview--ember .theme__accent {
  background: #ff7a3d;
}
.theme__preview--gold .theme__accent {
  background: #e8a93c;
}
.theme__label-row {
  display: flex;
  align-items: center;
  gap: 4px;
}
.theme__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.theme--active .theme__label {
  color: var(--text-primary);
  font-weight: 600;
}
.theme__flex {
  flex: 1;
}
.theme__check {
  color: var(--accent);
}
.swatches {
  display: flex;
  gap: 8px;
}
.swatch {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
}
.swatch--active {
  border-color: var(--text-primary);
}
.swatch__check {
  color: #fff;
}
</style>
