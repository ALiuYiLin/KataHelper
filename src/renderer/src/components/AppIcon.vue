<script setup lang="ts">
import { computed, markRaw, type Component } from 'vue'
import {
  ArrowDownWideNarrow,
  ArrowUp,
  ArrowLeftRight,
  Ban,
  BarChart3,
  Bell,
  Bug,
  Calendar,
  Castle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CircleCheck,
  Coins,
  Crown,
  Download,
  Droplet,
  Ellipsis,
  ExternalLink,
  Filter,
  Flame,
  FolderOpen,
  Gem,
  Heart,
  History,
  Home,
  Inbox,
  LoaderCircle,
  Lock,
  MessageSquare,
  Pin,
  PinOff,
  Minus,
  Play,
  PlugZap,
  Power,
  Radio,
  RefreshCw,
  ScrollText,
  Search,
  Server,
  Settings,
  Settings2,
  Shield,
  ShieldCheck,
  ShieldHalf,
  Sparkles,
  Square,
  Star,
  Swords,
  Target,
  ThumbsUp,
  Trash2,
  TriangleAlert,
  Trophy,
  Unplug,
  Upload,
  Users,
  X,
  Zap
} from '@lucide/vue'

/** 设计稿里用 kebab-case 的 Lucide 图标名 */
const REGISTRY: Record<string, Component> = {
  'arrow-down-wide-narrow': markRaw(ArrowDownWideNarrow),
  'arrow-up': markRaw(ArrowUp),
  'arrow-left-right': markRaw(ArrowLeftRight),
  ban: markRaw(Ban),
  'bar-chart-3': markRaw(BarChart3),
  bell: markRaw(Bell),
  bug: markRaw(Bug),
  calendar: markRaw(Calendar),
  castle: markRaw(Castle),
  check: markRaw(Check),
  'chevron-down': markRaw(ChevronDown),
  'chevron-left': markRaw(ChevronLeft),
  'chevron-right': markRaw(ChevronRight),
  'chevrons-up-down': markRaw(ChevronsUpDown),
  'circle-check': markRaw(CircleCheck),
  coins: markRaw(Coins),
  crown: markRaw(Crown),
  'folder-open': markRaw(FolderOpen),
  heart: markRaw(Heart),
  inbox: markRaw(Inbox),
  'loader-circle': markRaw(LoaderCircle),
  lock: markRaw(Lock),
  play: markRaw(Play),
  'plug-zap': markRaw(PlugZap),
  'scroll-text': markRaw(ScrollText),
  'shield-check': markRaw(ShieldCheck),
  'triangle-alert': markRaw(TriangleAlert),
  unplug: markRaw(Unplug),
  download: markRaw(Download),
  'external-link': markRaw(ExternalLink),
  pin: markRaw(Pin),
  'pin-off': markRaw(PinOff),
  droplet: markRaw(Droplet),
  ellipsis: markRaw(Ellipsis),
  filter: markRaw(Filter),
  flame: markRaw(Flame),
  gem: markRaw(Gem),
  history: markRaw(History),
  home: markRaw(Home),
  'message-square': markRaw(MessageSquare),
  minus: markRaw(Minus),
  power: markRaw(Power),
  radio: markRaw(Radio),
  'refresh-cw': markRaw(RefreshCw),
  search: markRaw(Search),
  server: markRaw(Server),
  settings: markRaw(Settings),
  'settings-2': markRaw(Settings2),
  shield: markRaw(Shield),
  'shield-half': markRaw(ShieldHalf),
  sparkles: markRaw(Sparkles),
  square: markRaw(Square),
  star: markRaw(Star),
  swords: markRaw(Swords),
  target: markRaw(Target),
  'thumbs-up': markRaw(ThumbsUp),
  'trash-2': markRaw(Trash2),
  trophy: markRaw(Trophy),
  upload: markRaw(Upload),
  users: markRaw(Users),
  x: markRaw(X),
  zap: markRaw(Zap)
}

const props = withDefaults(
  defineProps<{
    name: string
    size?: number | string
    strokeWidth?: number
  }>(),
  { size: 16, strokeWidth: 1.75 }
)

const icon = computed<Component | null>(() => REGISTRY[props.name] ?? null)
</script>

<template>
  <component :is="icon" v-if="icon" :size="size" :stroke-width="strokeWidth" class="app-icon" />
  <span
    v-else
    class="app-icon app-icon--missing"
    :style="{
      width: typeof size === 'number' ? `${size}px` : size,
      height: typeof size === 'number' ? `${size}px` : size
    }" />
</template>

<style scoped>
/*
 * 注意这一层 `@layer components`：没有它，这里的 `.app-icon--missing { opacity: .4 }`
 * 是无层 CSS，会**永久压死**所有工具类（无层 > 任何层）。
 * 放进 components 层后，外面用 `opacity-85` 这类工具类就能覆盖它 —— 设计稿里
 * 「分段器图标是 0.85」正是被这条规则挡住的那个（实测 0.85 → 0.4）。
 */
@layer components {
  .app-icon {
    display: block;
    flex: none;
  }
  .app-icon--missing {
    border: 1px dashed currentColor;
    border-radius: 3px;
    opacity: 0.4;
  }
}
</style>
