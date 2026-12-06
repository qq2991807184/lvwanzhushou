<template>
  <div class="item-row">
    <span class="item-row__label">{{ label }}</span>
    <div class="item-row__items">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  label: string
}>()
</script>

<style lang="less" scoped>
.item-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 6px;
}

.item-row__label {
  flex-shrink: 0;
  width: 64px;
  font-size: 12px;
  opacity: 0.65;
  padding-top: 8px;
}

.item-row__items {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}
</style>
