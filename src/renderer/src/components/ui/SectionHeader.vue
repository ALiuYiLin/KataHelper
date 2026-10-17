<script setup lang="ts">
/** 区块标题：标题 + 副标题 + 右侧插槽（对局记录那种头部） */
defineProps<{
  title?: string
  sub?: string
}>()
</script>

<template>
  <div class="section-head">
    <div class="section-head__col">
      <span v-if="title" class="section-head__title">{{ title }}</span>
      <span v-if="sub" class="section-head__sub">{{ sub }}</span>
    </div>
    <span class="section-head__spacer" />
    <slot />
  </div>
</template>

<style scoped>
.section-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.section-head__col {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.section-head__title {
  font-family: var(--font-cn);
  font-size: var(--fs-base);
  font-weight: 700;
  color: var(--text-primary);
}
.section-head__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.section-head__spacer {
  flex: 1;
}
</style>
