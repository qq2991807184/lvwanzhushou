<template>
  <div class="skin-swap-page">
    <header class="skin-swap-page__header">
      <div>
        <h2 class="skin-swap-page__title">{{ t('skinSwap.title') }}</h2>
        <p class="skin-swap-page__subtitle">{{ t('skinSwap.subtitle') }}</p>
      </div>
      <div class="skin-swap-page__header-actions">
        <NSwitch
          :value="state.enabled"
          :disabled="busy"
          @update:value="onToggleEnabled"
        >
          <template #checked>{{ t('skinSwap.enabled') }}</template>
          <template #unchecked>{{ t('skinSwap.disabled') }}</template>
        </NSwitch>
        <NButton size="small" :loading="refreshing" @click="refreshAll">
          {{ t('skinSwap.refresh') }}
        </NButton>
      </div>
    </header>

    <div class="skin-swap-page__status">
      <NTag :type="state.ready ? 'success' : 'warning'" size="small" :bordered="false">
        {{ state.ready ? t('skinSwap.ready') : t('skinSwap.notReady') }}
      </NTag>
      <NTag :type="state.gameRunning ? 'success' : 'default'" size="small" :bordered="false">
        {{ state.gameRunning ? t('skinSwap.gameRunning') : t('skinSwap.gameNotRunning') }}
      </NTag>
      <span class="skin-swap-page__counters">
        {{
          t('skinSwap.counters', {
            champions: state.championCount,
            skins: state.skinCount,
            skills: state.skillCount
          })
        }}
      </span>
      <span v-if="state.lastError" class="skin-swap-page__error">{{ state.lastError }}</span>
    </div>

    <div class="skin-swap-page__directory">
      <NInput
        v-model:value="directoryInput"
        size="small"
        clearable
        :placeholder="t('skinSwap.directoryPlaceholder')"
        @keyup.enter="onSetDirectory"
      />
      <NButton size="small" :loading="directoryBusy" @click="onSetDirectory">
        {{ t('skinSwap.setDirectory') }}
      </NButton>
      <NButton size="small" quaternary :loading="directoryBusy" @click="onDetectDirectory">
        {{ t('skinSwap.detectDirectory') }}
      </NButton>
      <span class="skin-swap-page__directory-path" :title="currentDirectory">
        {{ currentDirectory || t('skinSwap.directoryPlaceholder') }}
      </span>
      <span v-if="directoryInfo.source" class="skin-swap-page__directory-source">
        {{ directoryInfo.source }}
      </span>
    </div>

    <div class="skin-swap-page__body">
      <aside class="skin-swap-page__champions">
        <NInput
          v-model:value="championQuery"
          size="small"
          clearable
          :placeholder="t('skinSwap.searchChampion')"
        />
        <NScrollbar class="skin-swap-page__champion-list">
          <button
            v-for="champion in filteredChampions"
            :key="champion.id"
            type="button"
            class="champion-item"
            :class="{ 'champion-item--active': champion.id === selectedChampionId }"
            @click="selectChampion(champion.id)"
          >
            <img
              v-if="champion.icon"
              class="champion-item__icon"
              :src="champion.icon"
              :alt="champion.name"
              loading="lazy"
            />
            <span class="champion-item__name">{{ champion.name }}</span>
            <span class="champion-item__count">{{ championCountOf(champion) }}</span>
          </button>
          <div v-if="!filteredChampions.length" class="skin-swap-page__empty">
            {{ t('skinSwap.noChampion') }}
          </div>
        </NScrollbar>
      </aside>

      <section class="skin-swap-page__skins">
        <div class="skin-swap-page__skins-head">
          <div class="skin-swap-page__skins-title">
            <strong>{{ selectedChampion?.name ?? t('skinSwap.allSkins') }}</strong>
            <span class="skin-swap-page__muted">
              {{ t('skinSwap.skinCount', { count: filteredSkins.length }) }}
            </span>
          </div>
          <NInput
            v-model:value="skinQuery"
            size="small"
            clearable
            :placeholder="t('skinSwap.searchSkin')"
          />
          <NButton
            size="small"
            :disabled="!state.appliedSkinId || busy"
            @click="onUnapply"
          >
            {{ t('skinSwap.unapply') }}
          </NButton>
        </div>

        <NSpin :show="loadingSkins" size="small">
          <div class="skin-grid">
            <div
              v-for="skin in filteredSkins"
              :key="skin.id"
              class="skin-card"
              :class="{ 'skin-card--applied': skin.id === state.appliedSkinId }"
            >
              <div class="skin-card__preview">
                <img
                  v-if="skin.image"
                  :src="skin.image"
                  :alt="skin.name"
                  loading="lazy"
                />
                <span v-else>{{ skin.name.slice(0, 1) }}</span>
              </div>
              <div class="skin-card__info">
                <span class="skin-card__name" :title="skin.name">{{ skin.name }}</span>
                <span class="skin-card__id">#{{ skin.id }}</span>
              </div>
              <NButton
                size="tiny"
                type="primary"
                :loading="busySkinId === skin.id"
                :disabled="!state.enabled || busy"
                @click="onApply(skin)"
              >
                {{
                  skin.id === state.appliedSkinId ? t('skinSwap.reapply') : t('skinSwap.apply')
                }}
              </NButton>
            </div>
            <div v-if="!filteredSkins.length" class="skin-swap-page__empty skin-swap-page__empty--full">
              {{ t('skinSwap.noSkin') }}
            </div>
          </div>
        </NSpin>
      </section>

      <aside class="skin-swap-page__logs">
        <div class="skin-swap-page__logs-head">{{ t('skinSwap.logs') }}</div>
        <NScrollbar class="skin-swap-page__log-list">
          <div
            v-for="(line, i) in logs"
            :key="`${Number(i)}-${line}`"
            class="log-line"
          >
            {{ line }}
          </div>
          <div v-if="!logs.length" class="skin-swap-page__empty">
            {{ t('skinSwap.noLogs') }}
          </div>
        </NScrollbar>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useInstance } from '@renderer-shared/shards'
import { SkinSwapRenderer, normalizeState, type UiChampion, type UiSkin } from '@renderer-shared/shards/skin-swap'
import type { GameDirectoryInfo, SkinSwapStateSnapshot } from '@shared/shards/skin-swap'
import { useTranslation } from 'i18next-vue'
import {
  NButton,
  NInput,
  NScrollbar,
  NSwitch,
  NSpin,
  NTag,
  useMessage
} from 'naive-ui'
import { computed, onActivated, onMounted, onUnmounted, ref, watch } from 'vue'

const { t } = useTranslation()
const message = useMessage()
const skinSwap = useInstance(SkinSwapRenderer)

const state = ref<SkinSwapStateSnapshot>(normalizeState(null))
const champions = ref<UiChampion[]>([])
const skins = ref<UiSkin[]>([])
const logs = ref<string[]>([])
const directoryInfo = ref<GameDirectoryInfo>({
  directory: '',
  source: '',
  valid: false
})

const selectedChampionId = ref(0)
const championQuery = ref('')
const skinQuery = ref('')
const directoryInput = ref('')

const busy = ref(false)
const busySkinId = ref<number | null>(null)
const refreshing = ref(false)
const loadingSkins = ref(false)
const directoryBusy = ref(false)

let pollTimer: ReturnType<typeof setInterval> | null = null

const currentDirectory = computed(() => directoryInfo.value.directory || state.value.gameDirectory)

const filteredChampions = computed(() => {
  const query = championQuery.value.trim().toLowerCase()
  if (!query) return champions.value

  return champions.value.filter((champion) => {
    return (
      champion.name.toLowerCase().includes(query) ||
      (champion.alias ?? '').toLowerCase().includes(query) ||
      String(champion.id).includes(query)
    )
  })
})

const selectedChampion = computed(
  () => champions.value.find((champion) => champion.id === selectedChampionId.value) ?? null
)

const filteredSkins = computed(() => {
  const query = skinQuery.value.trim().toLowerCase()
  const championId = selectedChampionId.value

  return skins.value.filter((skin) => {
    if (championId && skin.championId !== championId) return false
    if (!query) return true
    return skin.name.toLowerCase().includes(query) || String(skin.id).includes(query)
  })
})

const championCountOf = (champion: UiChampion): number =>
  champion.skinCount ?? champion.skinIds?.length ?? 0

async function refreshAll() {
  refreshing.value = true
  try {
    const [nextState, nextLogs] = await Promise.all([
      skinSwap.getState(),
      skinSwap.getLogs()
    ])
    state.value = nextState
    logs.value = nextLogs
    if (!directoryInput.value) {
      directoryInput.value = nextState.gameDirectory
    }
  } catch (error) {
    message.error(t('skinSwap.loadFailed'))
  } finally {
    refreshing.value = false
  }
}

async function loadChampions() {
  try {
    champions.value = await skinSwap.getChampions()
    if (!champions.value.some((champion) => champion.id === selectedChampionId.value)) {
      selectedChampionId.value = champions.value[0]?.id ?? 0
    }
  } catch (error) {
    message.warning(t('skinSwap.loadFailed'))
  }
}

async function loadSkins() {
  loadingSkins.value = true
  try {
    skins.value = await skinSwap.getSkins(selectedChampionId.value || undefined)
  } catch (error) {
    skins.value = []
    message.warning(t('skinSwap.loadFailed'))
  } finally {
    loadingSkins.value = false
  }
}

function selectChampion(id: number) {
  selectedChampionId.value = id
  skinQuery.value = ''
}

async function onApply(skin: UiSkin) {
  if (!state.value.enabled) {
    message.warning(t('skinSwap.disabledHint'))
    return
  }

  busy.value = true
  busySkinId.value = skin.id
  try {
    const result = await skinSwap.applySkin(skin.id)
    if (result.ok) {
      message.success(result.message || t('skinSwap.applySuccess'))
      state.value = await skinSwap.getState()
    } else {
      message.warning(result.message || t('skinSwap.applyFailed'))
    }
  } catch (error) {
    message.error(t('skinSwap.applyFailed'))
  } finally {
    busy.value = false
    busySkinId.value = null
  }
}

async function onUnapply() {
  busy.value = true
  try {
    const result = await skinSwap.unapply()
    if (result.ok) {
      message.success(result.message || t('skinSwap.unapplySuccess'))
      state.value = await skinSwap.getState()
    } else {
      message.warning(result.message || t('skinSwap.unapplyFailed'))
    }
  } catch (error) {
    message.error(t('skinSwap.unapplyFailed'))
  } finally {
    busy.value = false
  }
}

async function onToggleEnabled(enabled: boolean) {
  try {
    state.value = await skinSwap.setEnabled(enabled)
    message.success(enabled ? t('skinSwap.enabled') : t('skinSwap.disabled'))
  } catch (error) {
    message.warning(t('skinSwap.toggleUnsupported'))
  }
}

async function onDetectDirectory() {
  directoryBusy.value = true
  try {
    directoryInfo.value = await skinSwap.detectGameDirectory()
    directoryInput.value = directoryInfo.value.directory || directoryInput.value
    message.success(
      directoryInfo.value.valid
        ? t('skinSwap.directoryDetected')
        : t('skinSwap.directoryInvalid')
    )
  } catch (error) {
    message.warning(t('skinSwap.directoryInvalid'))
  } finally {
    directoryBusy.value = false
  }
}

async function onSetDirectory() {
  const directory = directoryInput.value.trim()
  if (!directory) return

  directoryBusy.value = true
  try {
    directoryInfo.value = await skinSwap.setGameDirectory(directory)
    state.value = await skinSwap.getState()
    message.success(t('skinSwap.directorySaved'))
  } catch (error) {
    message.warning(t('skinSwap.directoryInvalid'))
  } finally {
    directoryBusy.value = false
  }
}

watch(selectedChampionId, () => {
  void loadSkins()
})

onMounted(() => {
  void refreshAll()
  void loadChampions()
  void loadSkins()
  pollTimer = setInterval(() => {
    void refreshAll()
  }, 10000)
})

onActivated(() => {
  void refreshAll()
})

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
})
</script>

<style scoped>
.skin-swap-page {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  padding: 16px 18px;
  overflow: hidden;
}

.skin-swap-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.skin-swap-page__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.skin-swap-page__subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-color-3, #888);
}

.skin-swap-page__header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.skin-swap-page__status,
.skin-swap-page__directory {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 12px;
}

.skin-swap-page__counters,
.skin-swap-page__directory-path,
.skin-swap-page__directory-source {
  color: var(--text-color-3, #888);
}

.skin-swap-page__directory-path {
  max-width: 42%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.skin-swap-page__directory .n-input {
  flex: 1;
  min-width: 220px;
}

.skin-swap-page__error {
  color: #e88080;
}

.skin-swap-page__body {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr) 240px;
  gap: 12px;
  flex: 1;
  min-height: 0;
}

.skin-swap-page__champions,
.skin-swap-page__skins,
.skin-swap-page__logs {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  min-height: 0;
  padding: 10px;
  border-radius: 8px;
  background: var(--bg-color-2, rgba(255, 255, 255, 0.03));
}

.skin-swap-page__champion-list,
.skin-swap-page__log-list {
  flex: 1;
  min-height: 0;
}

.champion-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.champion-item:hover {
  background: var(--hover-color, rgba(255, 255, 255, 0.07));
}

.champion-item--active {
  background: rgba(248, 63, 111, 0.16);
  color: #f83f6f;
}

.champion-item__icon {
  width: 28px;
  height: 28px;
  border-radius: 4px;
  object-fit: cover;
  flex: none;
}

.champion-item__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.champion-item__count {
  flex: none;
  font-size: 11px;
  opacity: 0.6;
}

.skin-swap-page__skins-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.skin-swap-page__skins-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.skin-swap-page__muted {
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.skin-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
  gap: 10px;
  padding-right: 4px;
}

.skin-card {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--bg-color-3, rgba(255, 255, 255, 0.04));
}

.skin-card--applied {
  border-color: rgba(248, 63, 111, 0.65);
}

.skin-card__preview {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 76px;
  border-radius: 5px;
  overflow: hidden;
  background: var(--bg-color, #1b1c22);
  font-size: 24px;
  opacity: 0.85;
}

.skin-card__preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.skin-card__info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.skin-card__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}

.skin-card__id {
  font-size: 10px;
  color: var(--text-color-3, #888);
}

.skin-swap-page__logs-head {
  font-size: 13px;
  font-weight: 600;
}

.log-line {
  padding: 3px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  line-height: 1.5;
  word-break: break-all;
  color: var(--text-color-2, #aaa);
}

.skin-swap-page__empty {
  padding: 12px 4px;
  text-align: center;
  font-size: 12px;
  color: var(--text-color-3, #888);
}

.skin-swap-page__empty--full {
  grid-column: 1 / -1;
}
</style>
