<script setup lang="ts">
/**
 * 外观卡：主题 / 强调色 / 界面密度 / 窗口效果。
 *
 * 主题缩略图的颜色是「缩略图自己的内容」（预览深色/浅色/赤刃长什么样），
 * 所以不跟当前界面主题走，这段写死在这里也不进 tokens —— 放成两张表比 24 行 CSS 好读。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import { Switch } from '@renderer/components/shadcn/switch'
import type { ThemeChoice } from '@renderer/store/theme'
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

/** 缩略图底：深色纯底 / 浅色纯底 / 赤刃渐变 / 暗底（红刃与暗金同色）/ 左右对半（跟随系统） */
const PREVIEW_BG: Record<ThemeChoice, string> = {
  dark: '#0b0e14',
  light: '#f4f6fb',
  blade: 'linear-gradient(135deg, #1b0d10 0%, #2a1114 100%)',
  ember: '#12100b',
  gold: '#12100b',
  system: 'linear-gradient(90deg, #0b0e14 50%, #f4f6fb 50%)'
}

/** 缩略图里的强调色块：与各主题的 --accent 一致 */
const PREVIEW_ACCENT: Record<ThemeChoice, string> = {
  dark: '#ff3b2f',
  light: '#2e6fe0',
  blade: '#ff3b2f',
  ember: '#ff7a3d',
  gold: '#e8a93c',
  system: '#ff3b2f'
}
</script>

<template>
  <SettingsCard title="外观" sub="主题、强调色与界面密度" :gap="16">
    <template #actions>
      <!-- 设计稿原文案，保持不动 -->
      <span
        class="tag tag--blade inline-flex h-6 flex-none items-center rounded-[6px] bg-accent-soft px-[9px] font-cjk text-xs font-semibold text-accent-strong">
        浅色主题已支持
      </span>
    </template>

    <p class="group-label font-cjk text-xs text-subtle">主题</p>

    <div class="themes grid grid-cols-6 gap-2">
      <button
        v-for="item in THEME_OPTIONS"
        :key="item.value"
        class="theme flex cursor-pointer flex-col gap-[6px] border-none bg-none p-0"
        :class="{ 'theme--active': theme === item.value }"
        type="button"
        @click="setTheme(item.value)">
        <span
          class="theme__preview relative flex h-[60px] overflow-hidden rounded-md border-[1.5px]"
          :class="[
            `theme__preview--${item.value}`,
            theme === item.value ? 'border-primary' : 'border-transparent'
          ]"
          :style="{ background: PREVIEW_BG[item.value] }">
          <span class="theme__side w-[22px] bg-[#00000059]" />
          <template v-if="item.value === 'system'">
            <span class="theme__side theme__side--light w-[22px] bg-[#ffffffb3]" />
          </template>
          <span class="theme__bars flex flex-1 flex-col gap-1 px-[7px] py-2">
            <span class="theme__bar h-[6px] rounded-[3px] bg-[#ffffff2e]" />
            <span
              class="theme__bar theme__bar--soft h-[6px] w-[65%] rounded-[3px]"
              :class="
                item.value === 'system' ? 'theme__bar--light bg-[#0b0e142e]' : 'bg-[#ffffff2e]'
              " />
            <span
              class="theme__accent h-[7px] w-[22px] rounded-[4px]"
              :style="{ background: PREVIEW_ACCENT[item.value] }" />
          </span>
        </span>
        <span class="theme__label-row flex items-center gap-1">
          <span
            class="theme__label font-cjk text-xs"
            :class="
              theme === item.value ? 'font-semibold text-foreground' : 'text-muted-foreground'
            ">
            {{ item.label }}
          </span>
          <span class="theme__flex flex-1" />
          <AppIcon
            v-if="theme === item.value"
            name="circle-check"
            :size="14"
            class="theme__check text-primary" />
        </span>
      </button>
    </div>

    <div class="row row--split flex min-w-0 items-start gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">强调色</h3>
        <p class="row__desc font-cjk text-xs text-subtle">用于按钮、选中态与关键数据</p>
      </div>
      <div class="swatches flex gap-2">
        <button
          v-for="item in ACCENTS"
          :key="item.value"
          class="swatch size-[28px] cursor-pointer rounded-full border-2"
          :class="accent === item.value ? 'swatch--active border-foreground' : 'border-transparent'"
          :style="{ background: item.color }"
          type="button"
          @click="accent = item.value">
          <AppIcon
            v-if="accent === item.value"
            name="check"
            :size="14"
            class="swatch__check text-white" />
        </button>
      </div>
    </div>

    <div class="row flex min-w-0 items-center gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">界面密度</h3>
        <p class="row__desc font-cjk text-xs text-subtle">紧凑 = 更多数据，宽松 = 更大间距</p>
      </div>
      <span class="row__flex flex-1" />
      <Segmented v-model="density" :options="DENSITY_OPTIONS" />
    </div>

    <div class="row flex min-w-0 items-center gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">窗口效果</h3>
        <p class="row__desc font-cjk text-xs text-subtle">
          {{ windowEffectSupported ? '启用亚克力模糊（Win11 22H2+）' : '当前系统不支持亚克力材质' }}
        </p>
      </div>
      <span class="row__flex flex-1" />
      <Switch v-model="windowEffect" aria-label="窗口效果" />
    </div>
  </SettingsCard>
</template>
