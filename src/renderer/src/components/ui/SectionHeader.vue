<script setup lang="ts">
/** 区块标题：标题 + 副标题 + 右侧插槽（对局记录那种头部） */
defineProps<{
  title?: string
  sub?: string
}>()
</script>

<template>
  <div class="section-head flex items-center gap-3 min-w-0">
    <div class="section-head__col flex flex-col gap-[2px] min-w-0">
      <span v-if="title" class="section-head__title font-cjk text-base font-bold text-foreground">
        {{ title }}
      </span>
      <span v-if="sub" class="section-head__sub font-cjk text-xs text-subtle">{{ sub }}</span>
    </div>
    <span class="section-head__spacer flex-1" />
    <slot />
  </div>
</template>
