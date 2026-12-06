<template>
  <div class="ingame-skin-swap">
    <div class="ingame-skin-swap__head">
      <NButton
        size="tiny"
        quaternary
        :disabled="!state.enabled || busy"
        @click="open = !open"
      >
        <template #icon>
          <Color24Filled />
        </template>
        {{ t('skinSwap.inGame.title') }}
      </NButton>
      <NTag v-if="remembered.length" size="tiny" round :bordered="false">
        {{ remembered.length }}
      </NTag>
      <NButton
        v-if="state.appliedSkinId"
        size="tiny"
        quaternary
        :disabled="busy"
        @click="onUnapply"
      >
        {{ t('skinSwap.inGame.unapply') }}
      </NButton>
    </div>

    <div v-if="!state.enabled" class="ingame-skin-swap__disabled">
      {{ t('skinSwap.disabledHint') }}
    </div>

    <div v-if="open && state.enabled" class="ingame-skin-swap__panel">
      <div class="ingame-skin-swap__panel-head">
        <span>{{ t('skinSwap.inGame.remembered') }}</span>
        <NInput
          v-model:value="query"
          size="tiny"
          clearable
          :placeholder="t('skinSwap.inGame.search')"
        />
      </div>

      <NScrollbar class="ingame-skin-swap__list">
        <div
          v-for="skin in visibleRemembered"
          :key="skin.id"
          class="ingame-skin-swap__row"
          :class="{ 'ingame-skin-swap__row--applied': skin.id === state.appliedSkinId }"
        >
          <img
            v-if="skin.image"
            class="ingame-skin-swap__thumb"
            :src="skin.image"
            :alt="skin.name"
            loading="lazy"
          />
          <div class="ingame-skin-swap__row-info">
            <span class="ingame-skin-swap__row-name" :title="skin.name">{{ skin.name }}</span>
            <span class="ingame-skin-swap__row-meta">
              {{ skin.championName || t('skinSwap.inGame.unknownChampion') }}
            </span>
          </div>
          <NButton
            size="tiny"
            type="primary"
            :loading="busySkinId === skin.id"
            @click="onApply(skin)"
          >
            {{ skin.id === state.appliedSkinId ? t('skinSwap.applied') : t('skinSwap.apply') }}
          </NButton>
          <NButton size="tiny" quaternary @click="removeRemembered(skin.id)">
            ×
          </NButton>
        </div>
        <div v-if="!visibleRemembered.length" class="ingame-skin-swap__empty">
          {{ t('skinSwap.inGame.noRemembered') }}
        </div>
      </NScrollbar>

      <div class="ingame-skin-swap__section">
        {{ championName || t('skinSwap.inGame.title') }}
      </div>
      <NScrollbar class="ingame-skin-swap__list ingame-skin-swap__list--candidates">
        <div
          v-for="skin in visibleCandidates"
          :key="skin.id"
          class="ingame-skin-swap__row"
          :class="{ 'ingame-skin-swap__row--applied': skin.id === state.appliedSkinId }"
        >
          <img
            v-if="skin.image"
            class="ingame-skin-swap__thumb"
            :src="skin.image"
            :alt="skin.name"
            loading="lazy"
          />
          <div class="ingame-skin-swap__row-info">
            <span class="ingame-skin-swap__row-name" :title="skin.name">{{ skin.name }}</span>
            <span class="ingame-skin-swap__row-meta">#{{ skin.id }}</span>
          </div>
          <NButton
            size="tiny"
            :loading="busySkinId === skin.id"
            @click="onApply(skin)"
          >
            {{ t('skinSwap.apply') }}
          </NButton>
          <NButton
            size="tiny"
            quaternary
            :disabled="isRemembered(skin.id)"
            @click="remember(skin)"
          >
            {{ isRemembered(skin.id) ? '✓' : '+' }}
          </NButton>
        </div>
        <div v-if="!visibleCandidates.length" class="ingame-skin-swap__empty">
          {{ t('skinSwap.inGame.noCandidates') }}
        </div>
      </NScrollbar>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useInstance } from '@renderer-shared/shards'
import {
  SkinSwapRenderer,
  normalizeSkin,
  normalizeState,
  type UiSkin
} from '@renderer-shared/shards/skin-swap'
import type { SkinSwapStateSnapshot } from '@shared/shards/skin-swap'
import { Color24Filled } from '@vicons/fluent'
import { useTranslation } from 'i18next-vue'
import { NButton, NInput, NScrollbar, NTag, useMessage } from 'naive-ui'
import { computed, onMounted, ref, watch } from 'vue'

const STORAGE_KEY = 'lvwan.skin-swap.remembered.v1'

const props = defineProps<{
  championId: number
  championName: string
}>()

const { t } = useTranslation()
const message = useMessage()
const skinSwap = useInstance(SkinSwapRenderer)

const state = ref<SkinSwapStateSnapshot>(normalizeState(null))
const remembered = ref<UiSkin[]>([])
const candidates = ref<UiSkin[]>([])
const open = ref(false)
const busy = ref(false)
const busySkinId = ref<number | null>(null)
const query = ref('')

const visibleRemembered = computed(() => {
  const filter = query.value.trim().toLowerCase()
  if (!filter) return remembered.value

  return remembered.value.filter((skin) => {
    return (
      skin.name.toLowerCase().includes(filter) ||
      (skin.championName ?? '').toLowerCase().includes(filter) ||
      String(skin.id).includes(filter)
    )
  })
})

const visibleCandidates = computed(() => {
  const filter = query.value.trim().toLowerCase()
  if (!filter) return candidates.value

  return candidates.value.filter((skin) => skin.name.toLowerCase().includes(filter))
})

function isRemembered(skinId: number): boolean {
  return remembered.value.some((skin) => skin.id === skinId)
}

function loadRemembered() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    remembered.value = Array.isArray(parsed)
      ? parsed.map(normalizeSkin).filter((skin): skin is UiSkin => skin !== null)
      : []
  } catch (error) {
    remembered.value = []
  }
}

function saveRemembered() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(remembered.value))
  } catch (error) {
    // 隐私模式下 localStorage 可能不可用，忽略即可
  }
}

function remember(skin: UiSkin, silent = false) {
  if (isRemembered(skin.id)) return

  remembered.value = [skin, ...remembered.value].slice(0, 40)
  saveRemembered()
  if (!silent) {
    message.success(t('skinSwap.inGame.rememberedAdded'))
  }
}

function removeRemembered(skinId: number) {
  remembered.value = remembered.value.filter((skin) => skin.id !== skinId)
  saveRemembered()
}

async function loadState() {
  try {
    state.value = await skinSwap.getState()
  } catch (error) {
    // 主进程尚未就绪时保持默认状态
  }
}

async function loadCandidates() {
  if (!props.championId) {
    candidates.value = []
    return
  }

  try {
    candidates.value = await skinSwap.getSkins(props.championId)
  } catch (error) {
    candidates.value = []
  }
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
      remember(skin, true)
      message.success(result.message || t('skinSwap.applySuccess'))
      await loadState()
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
      await loadState()
    } else {
      message.warning(result.message || t('skinSwap.unapplyFailed'))
    }
  } catch (error) {
    message.error(t('skinSwap.unapplyFailed'))
  } finally {
    busy.value = false
  }
}

watch(
  () => props.championId,
  () => {
    void loadCandidates()
  }
)

onMounted(() => {
  loadRemembered()
  void loadState()
  void loadCandidates()
})
</script>

<style scoped>
.ingame-skin-swap {
  position: relative;
  padding: 6px 10px 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 12px;
}

.ingame-skin-swap__head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ingame-skin-swap__disabled {
  margin-top: 4px;
  padding: 4px 8px;
  border-radius: 4px;
  color: #faad14;
  background: rgba(250, 173, 20, 0.1);
  border: 1px solid rgba(250, 173, 20, 0.25);
  font-size: 11px;
  line-height: 1.4;
}

.ingame-skin-swap__panel {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 100%;
  margin-bottom: 4px;
  z-index: 90;
  box-sizing: border-box;
  max-height: 340px;
  padding: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  background: var(--bg-color-2, #1b1c22);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ingame-skin-swap__panel-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.ingame-skin-swap__panel-head .n-input {
  flex: 1;
  min-width: 0;
}

.ingame-skin-swap__section {
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-weight: 600;
}

.ingame-skin-swap__list {
  max-height: 128px;
}

.ingame-skin-swap__list--candidates {
  max-height: 110px;
}

.ingame-skin-swap__row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 4px;
  border-radius: 4px;
}

.ingame-skin-swap__row:hover {
  background: rgba(255, 255, 255, 0.06);
}

.ingame-skin-swap__row--applied {
  background: rgba(248, 63, 111, 0.14);
}

.ingame-skin-swap__thumb {
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 4px;
  object-fit: cover;
  background: rgba(255, 255, 255, 0.06);
}

.ingame-skin-swap__row-info {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.ingame-skin-swap__row-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ingame-skin-swap__row-meta {
  font-size: 10px;
  opacity: 0.55;
}

.ingame-skin-swap__empty {
  padding: 8px 4px;
  text-align: center;
  opacity: 0.55;
}
</style>
