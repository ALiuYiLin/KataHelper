<script setup lang="ts">
/**
 * 系统状态卡（设计稿帧 `D6h8C`）。
 *
 * 四种状态都遵守「给状态 + 说原因 + 给出下一步」三件套：
 * 头部 chip 说明状态、右上角一句话解释这一档的设计意图，
 * 主体是图标 + 标题 + 原因 + 两个动作按钮。
 *
 * 文案可以用 `title` / `sub` 覆盖成真实原因（例如 LCU 返回 429、端口占用等），
 * 不传就用设计稿原文案。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import type { StatusKind } from './types'

interface Preset {
  chip: string
  desc: string
  title: string
  sub: string
  icon: string
  tone: 'blade' | 'loss' | 'gold' | 'muted'
  actions: { key: string; label: string; icon?: string; primary?: boolean }[]
}

const PRESETS: Record<StatusKind, Preset> = {
  loading: {
    chip: '加载中',
    desc: '骨架屏 · 保留布局避免跳动',
    title: '',
    sub: '',
    icon: 'loader-circle',
    tone: 'blade',
    actions: []
  },
  empty: {
    chip: '空',
    desc: '无数据也要给出下一步',
    title: '最近没有对局记录',
    sub: '该召唤师最近 7 天内没有进行过匹配对局。可以先打一局，或切换到其它大区查看。',
    icon: 'inbox',
    tone: 'muted',
    actions: [
      { key: 'refresh', label: '刷新战绩', icon: 'refresh-cw' },
      { key: 'region', label: '切换大区' }
    ]
  },
  error: {
    chip: '错误',
    desc: '说明原因 + 给出口',
    title: '战绩拉取失败',
    sub: 'LCU 返回 429（请求过于频繁）。已自动安排 30 秒后重试，你也可以立即重试。',
    icon: 'triangle-alert',
    tone: 'loss',
    actions: [
      { key: 'retry', label: '立即重试', icon: 'refresh-cw', primary: true },
      { key: 'logs', label: '查看日志', icon: 'scroll-text' }
    ]
  },
  disconnected: {
    chip: '未连接',
    desc: '引导用户恢复连接',
    title: '未检测到英雄联盟客户端',
    sub: '请先启动游戏客户端。若已安装但未被识别，可以手动指定客户端安装路径。',
    icon: 'unplug',
    tone: 'gold',
    actions: [
      { key: 'reconnect', label: '重新检测', icon: 'plug-zap', primary: true },
      { key: 'pick-path', label: '手动选择路径', icon: 'folder-open' }
    ]
  }
}

const props = withDefaults(
  defineProps<{
    state: StatusKind
    title?: string
    sub?: string
    /** 加载态第一行的文案 */
    loadingText?: string
    /** 骨架行数（设计稿是 3 行） */
    skeletonRows?: number
  }>(),
  { skeletonRows: 3, loadingText: '正在从 LCU 拉取最近 20 场对局…' }
)

const emit = defineEmits<{ action: [string] }>()

/** 骨架条宽度（[主线宽, 副线宽]），照设计稿的三行取值循环 */
const SKELETON_WIDTHS: [number, number][] = [
  [290, 145],
  [193, 97],
  [241, 121]
]

const preset = (): Preset => PRESETS[props.state]
</script>

<template>
  <section class="status">
    <header class="status__head">
      <span class="status__chip" :class="`status__chip--${preset().tone}`">
        {{ preset().chip }}
      </span>
      <span class="status__spacer" />
      <span class="status__desc">{{ preset().desc }}</span>
    </header>

    <div class="status__body">
      <!-- 加载中：骨架屏，保留布局避免跳动 -->
      <template v-if="state === 'loading'">
        <div class="status__loading-row">
          <AppIcon name="loader-circle" :size="13" class="status__spinner" />
          <span class="status__loading-text">{{ loadingText }}</span>
        </div>
        <div v-for="index in skeletonRows" :key="index" class="status__skeleton">
          <span class="status__skeleton-block" />
          <span class="status__skeleton-lines">
            <span
              class="status__bar"
              :style="{ width: `${SKELETON_WIDTHS[(index - 1) % 3][0]}px`, height: '10px' }" />
            <span
              class="status__bar status__bar--thin"
              :style="{ width: `${SKELETON_WIDTHS[(index - 1) % 3][1]}px` }" />
          </span>
          <span class="status__bar" :style="{ width: '64px', height: '10px', opacity: 0.8 }" />
        </div>
      </template>

      <!-- 空 / 错误 / 未连接：居中图标 + 标题 + 原因 + 动作 -->
      <div v-else class="status__center">
        <span class="status__icon-box" :class="`status__icon-box--${preset().tone}`">
          <AppIcon :name="preset().icon" :size="24" />
        </span>
        <span class="status__title">{{ title ?? preset().title }}</span>
        <p class="status__sub">{{ sub ?? preset().sub }}</p>
        <div v-if="preset().actions.length" class="status__actions">
          <button
            v-for="item in preset().actions"
            :key="item.key"
            class="status__btn"
            :class="{ 'status__btn--primary': item.primary }"
            type="button"
            @click="emit('action', item.key)">
            <AppIcon v-if="item.icon" :name="item.icon" :size="13" />
            <span>{{ item.label }}</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.status {
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  overflow: hidden;
}
.status__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 16px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}
.status__chip {
  padding: 3px 9px;
  border-radius: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.status__chip--blade {
  background: var(--blade-soft);
  color: var(--blade-strong);
}
.status__chip--loss {
  background: var(--loss-soft);
  color: var(--loss);
}
.status__chip--gold {
  background: var(--badge-gold-bg);
  color: var(--badge-gold-fg);
}
.status__chip--muted {
  background: var(--bg-hover);
  color: var(--text-secondary);
}
.status__spacer {
  flex: 1;
}
.status__desc {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.status__body {
  padding: 16px;
}
.status__loading-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 10px;
}
.status__spinner {
  color: var(--blade-strong);
}
.status__loading-text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.status__skeleton {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 60px;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--bg-elevated);
}
.status__skeleton + .status__skeleton {
  margin-top: 10px;
}
.status__skeleton-block {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--slot);
}
.status__skeleton-lines {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}
.status__bar {
  display: block;
  border-radius: 5px;
  background: var(--slot);
}
.status__bar--thin {
  height: 8px;
  border-radius: 4px;
  opacity: 0.65;
}
.status__center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-height: 178px;
}
.status__icon-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 26px;
}
.status__icon-box--blade {
  background: var(--blade-soft);
  color: var(--blade);
}
.status__icon-box--loss {
  background: var(--loss-soft);
  color: var(--loss);
}
.status__icon-box--gold {
  background: var(--badge-gold-bg);
  color: var(--blade-gold);
}
.status__icon-box--muted {
  background: var(--bg-elevated);
  color: var(--text-muted);
}
.status__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}
.status__sub {
  max-width: 420px;
  text-align: center;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.status__actions {
  display: flex;
  gap: 8px;
  padding-top: 6px;
}
.status__btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 9px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  transition: filter 0.15s ease;
}
.status__btn:hover {
  filter: brightness(1.15);
}
.status__btn--primary {
  background: var(--blade);
  border-color: transparent;
  color: #fff;
}
</style>
