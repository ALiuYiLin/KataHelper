<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import IconButton from '@renderer/components/ui/IconButton.vue'
import { useConfigStore } from '@renderer/store/config'
import { useTopBarSearch } from './useTopBarSearch'

/**
 * 顶栏：搜索框（逻辑见 `useTopBarSearch`）+ 大区 + 窗口按钮。
 * 搜索框的下拉、键盘导航、防抖都在组合式函数里，这里只负责展示。
 */
const configStore = useConfigStore()
const serverName = computed(() => configStore.platformName.value || '未知大区')

const {
  SOURCE_LABEL,
  connected,
  query,
  focused,
  activeIndex,
  rootRef,
  inputRef,
  panelRef,
  results,
  emptyHint,
  getProfileIconUrl,
  clearQuery,
  openResult,
  onInputKeydown
} = useTopBarSearch()

// 这三个 ref 由模板的 ref="…" 绑定使用，TS 看不到这种用法
void rootRef
void inputRef
void panelRef

const minimize = (): void => window.api.windowControl('minimize')
const toggleMaximize = (): void => window.api.windowControl('toggle-maximize')
const close = (): void => window.api.windowControl('close')
</script>

<template>
  <header class="topbar drag">
    <div ref="rootRef" class="topbar__search no-drag" :class="{ 'topbar__search--focus': focused }">
      <AppIcon name="search" :size="16" class="topbar__search-icon" />
      <input
        ref="inputRef"
        v-model="query"
        class="topbar__input"
        type="text"
        placeholder="搜索召唤师（名字#编号）或好友…"
        autocomplete="off"
        spellcheck="false"
        @focus="focused = true"
        @blur="focused = false"
        @keydown="onInputKeydown" />
      <button
        v-if="query"
        class="topbar__clear"
        type="button"
        aria-label="清空"
        @mousedown.prevent
        @click="clearQuery">
        <AppIcon name="x" :size="12" />
      </button>
      <span class="topbar__kbd">Ctrl K</span>

      <div v-if="focused" ref="panelRef" class="topbar__panel" @mousedown.prevent>
        <span v-if="!connected" class="topbar__hint topbar__hint--warn">
          未连接客户端，只能搜本地缓存的最近队友与好友；精确查询需要客户端在线
        </span>

        <button
          v-for="(item, index) in results"
          :key="item.key"
          class="topbar__item"
          :class="{ 'topbar__item--active': index === activeIndex }"
          type="button"
          @click="openResult(item)">
          <Avatar
            :size="28"
            :radius="8"
            :initial="item.gameName.slice(0, 1) || '?'"
            :src="getProfileIconUrl(item.profileIconId)" />
          <span class="topbar__item-main">
            <span class="topbar__item-name">{{ item.gameName }}</span>
            <span v-if="item.tagLine" class="topbar__item-tag">#{{ item.tagLine }}</span>
          </span>
          <span class="topbar__item-source" :class="`topbar__item-source--${item.source}`">
            {{ SOURCE_LABEL[item.source] }}
          </span>
        </button>

        <span v-if="!results.length" class="topbar__hint">{{ emptyHint }}</span>
      </div>
    </div>

    <span class="topbar__flex" />

    <button class="topbar__server no-drag" type="button">
      <span class="topbar__server-dot" />
      <span class="topbar__server-text">{{ serverName }}</span>
      <AppIcon name="chevron-down" :size="13" class="topbar__server-caret" />
    </button>

    <IconButton icon="refresh-cw" />
    <IconButton icon="bell" badge />

    <span class="topbar__divider" />

    <IconButton icon="minus" @click="minimize" />
    <IconButton icon="square" @click="toggleMaximize" />
    <IconButton icon="x" @click="close" />
  </header>
</template>

<style scoped src="./topbar.css"></style>
