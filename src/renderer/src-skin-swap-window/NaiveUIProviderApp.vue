<template>
  <NConfigProvider
    :theme-overrides="themeOverrides"
    :theme="naiveUiTheme"
    :locale="naiveUiLocale.locale"
    :date-locale="naiveUiLocale.dateLocale"
    abstract
    inline-theme-disabled
  >
    <NMessageProvider placement="bottom">
      <NNotificationProvider>
        <NDialogProvider>
          <AkariResourceProvider :value="akariResourceProvider">
            <!-- 必须放置：触发 shard 的 setup 函数（含语言切换 watchAppLocale）。
                 缺了它浮窗的 i18n 会永远停在 i18next 默认语言 en 上 -->
            <SetupInAppScope />
            <App />
          </AkariResourceProvider>
        </NDialogProvider>
      </NNotificationProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>

<script setup lang="ts">
import { useColorThemeAttr } from '@renderer-shared/composables/useColorThemeAttr'
import {
  AkariResourceProvider,
  createAkariResourceProvider
} from '@renderer-shared/providers/akari-resource'
import { useAppCommonStore } from '@renderer-shared/shards/app-common/store'
import { SetupInAppScope } from '@renderer-shared/shards/setup-in-app-scope/setup-in-app-scope-component'
import {
  getNaiveUiLocale,
  getNaiveUiTheme,
  getNaiveUiThemeOverrides
} from '@renderer-shared/theme/naive-ui'
import { NConfigProvider, NDialogProvider, NMessageProvider, NNotificationProvider } from 'naive-ui'
import { computed } from 'vue'

import App from './App.vue'

const as = useAppCommonStore()
const akariResourceProvider = createAkariResourceProvider()

const themeOverrides = computed(() => {
  return getNaiveUiThemeOverrides(as.themeId)
})

const naiveUiLocale = computed(() => {
  return getNaiveUiLocale(as.settings.locale)
})

const naiveUiTheme = computed(() => {
  return getNaiveUiTheme(as.colorTheme)
})

useColorThemeAttr(
  () => as.colorTheme,
  () => as.themeId
)
</script>

<style></style>
