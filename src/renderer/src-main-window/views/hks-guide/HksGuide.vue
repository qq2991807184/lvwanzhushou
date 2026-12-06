<template>
  <div class="hks-guide">
    <div v-if="!loaded" class="hks-guide__loading">
      <NSpin size="medium" />
      <span>{{ t('hksGuide.loading') }}</span>
    </div>
    <iframe
      class="hks-guide__frame"
      src="akari://local/hksweb/index.html"
      :class="{ 'hks-guide__frame--visible': loaded }"
      @load="loaded = true"
    ></iframe>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { NSpin } from 'naive-ui'
import { useTranslation } from 'i18next-vue'

const { t } = useTranslation()

const loaded = ref(false)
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
