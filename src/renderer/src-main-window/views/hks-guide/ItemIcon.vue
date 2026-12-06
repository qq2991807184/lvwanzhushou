<template>
  <NTooltip trigger="hover" style="max-width: 320px">
    <template #trigger>
      <img
        class="item-icon"
        :src="item.icon"
        loading="lazy"
        @error="($event.target as HTMLImageElement).style.visibility = 'hidden'"
      />
    </template>
    <div class="item-icon__tooltip">
      <div class="item-icon__name">
        {{ item.name }}
        <span v-if="item.total" class="item-icon__cost">{{ item.total }} 金币</span>
      </div>
      <div class="item-icon__desc">{{ plainDesc }}</div>
    </div>
  </NTooltip>
</template>

<script setup lang="ts">
import { NTooltip } from 'naive-ui'
import { computed } from 'vue'

export interface ItemIconItem {
  name: string
  icon?: string
  total?: string
  sell?: string
  description?: string
}

const props = defineProps<{
  item: ItemIconItem
}>()

// Riot 描述里是 <mainText><stats> 这类自定义标签，剥掉只留文本与换行
const plainDesc = computed(() => {
  const s = props.item.description
  if (!s) return ''
  return s
    .replace(/<br>/g, '\n')
    .replace(/<li>/g, '· ')
    .replace(/<\/?[^>]+>/g, '')
    .trim()
})
</script>

<style lang="less" scoped>
.item-icon {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  background: rgba(128, 128, 128, 0.12);
  cursor: pointer;
}

.item-icon__name {
  font-weight: 700;
  margin-bottom: 4px;
}

.item-icon__cost {
  font-weight: 400;
  opacity: 0.7;
  margin-left: 6px;
  font-size: 11px;
}

.item-icon__desc {
  font-size: 12px;
  white-space: pre-line;
  line-height: 1.5;
  max-height: 180px;
  overflow-y: auto;
}
</style>
