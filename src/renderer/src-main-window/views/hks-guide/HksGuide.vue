<template>
  <div class="hks-guide">
    <div v-if="!loaded" class="hks-guide__loading">
      <NSpin size="medium" />
      <span>{{ t('hksGuide.loading') }}</span>
    </div>
    <iframe
      ref="frameRef"
      class="hks-guide__frame"
      src="akari://hksweb/index.html"
      :class="{ 'hks-guide__frame--visible': loaded }"
      @load="onFrameLoad"
    ></iframe>
  </div>
</template>

<script setup lang="ts">
import { onActivated, ref } from 'vue'
import { NSpin } from 'naive-ui'
import { useTranslation } from 'i18next-vue'
import { useInstance } from '@renderer-shared/shards'
import { HksRenderer } from '@renderer-shared/shards/hks'

const { t } = useTranslation()
const hksRenderer = useInstance(HksRenderer)!

const loaded = ref(false)
const frameRef = ref<HTMLIFrameElement | null>(null)

/**
 * 选人联动（两层）：
 * 1. 内嵌页自带 2.5s 轮询 /api/hks/champ-select，页面开着时自动跳对应英雄玩法；
 * 2. 这里在页面激活/首次加载时再补一枪 postMessage，覆盖「先开页后进选人」的时序。
 */
async function openHeroIfInChampSelect() {
  try {
    const info = await hksRenderer.getChampSelectInfo()
    const name = info.heroName?.trim()
    if (!info.inChampSelect || !info.supportedMode || !name) return
    frameRef.value?.contentWindow?.postMessage(
      { type: 'lvwan-open-hero', heroName: name },
      'akari://hksweb'
    )
  } catch (e) {
    // LCU 未连接等场景静默忽略
  }
}

function onFrameLoad() {
  loaded.value = true
  // 首次加载完成时补查一次（页面可能在选人过程中被打开）
  openHeroIfInChampSelect()
}

onActivated(() => {
  openHeroIfInChampSelect()
})
</script>

<style scoped>
.hks-guide {
  position: relative;
  width: 100%;
  height: 100%;
  background: var(--bg-color, #0a1020);
}

.hks-guide__frame {
  width: 100%;
  height: 100%;
  border: none;
  display: block;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.hks-guide__frame--visible {
  opacity: 1;
}

.hks-guide__loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--text-secondary-color, #9bb0cb);
  background: #0a1020;
}
</style>
