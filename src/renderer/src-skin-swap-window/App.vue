<template>
  <div class="swap-overlay">
    <header class="swap-overlay__head">
      <img v-if="championId" class="swap-overlay__avatar" :src="championAvatar" />
      <div class="swap-overlay__title">
        <b>{{ championName || t('skinSwap.inGame.noChampion') }}</b>
        <span>{{ mains.length }} 款{{ chromaTotal ? ` · ${chromaTotal} 炫彩` : '' }}</span>
      </div>
      <NButton v-if="state.appliedSkinId" size="tiny" quaternary :disabled="busy" @click="onUnapply">
        {{ t('skinSwap.inGame.unapply') }}
      </NButton>
      <NButton size="tiny" quaternary @click="wm.skinSwapWindow.hide()">–</NButton>
    </header>

    <div v-if="!state.enabled" class="swap-overlay__disabled">
      {{ t('skinSwap.disabledHint') }}
    </div>

    <NInput
      v-else
      v-model:value="query"
      size="tiny"
      clearable
      :placeholder="t('skinSwap.inGame.search')"
    />

    <NScrollbar v-if="state.enabled" class="swap-overlay__list">
      <div v-if="!championId" class="swap-overlay__empty">
        {{ t('skinSwap.inGame.noChampion') }}
      </div>
      <div v-else-if="!filteredMains.length" class="swap-overlay__empty">
        {{ t('skinSwap.inGame.noCandidates') }}
      </div>
      <div v-else class="swap-overlay__grid">
        <div
          v-for="skin in filteredMains"
          :key="skin.id"
          class="swap-card"
          :class="{ 'swap-card--applied': skin.id === state.appliedSkinId }"
          @click="onApply(skin.id)"
        >
          <div class="swap-card__media">
            <img
              v-if="previewSrc(skin)"
              :src="previewSrc(skin)"
              :alt="skinLabel(skin)"
              loading="lazy"
              @error="onPreviewError(skin)"
            />
            <span v-else class="swap-card__placeholder">{{ skinLabel(skin).slice(0, 2) }}</span>
            <span v-if="busySkinId === skin.id" class="swap-card__loading">…</span>
            <span v-else-if="skin.id === state.appliedSkinId" class="swap-card__check">✓</span>
            <span
              v-if="chromasOf(skin.id).length"
              class="swap-card__chroma-btn"
              title="炫彩"
              @click.stop="toggleChroma(skin.id)"
            >
              ◑ {{ chromasOf(skin.id).length }}
            </span>
          </div>
          <div class="swap-card__name" :title="skinLabel(skin)">{{ skinLabel(skin) }}</div>

          <div v-if="chromaOpenId === skin.id" class="swap-card__chromas" @click.stop>
            <button
              v-for="chroma in chromasOf(skin.id)"
              :key="chroma.id"
              class="swap-chroma"
              :class="{ 'swap-chroma--applied': chroma.id === state.appliedSkinId }"
              :style="{ '--chroma-color': chroma.chromaColor || 'transparent' }"
              :title="skinLabel(chroma)"
              @click="onApply(chroma.id)"
            >
              <img
                v-if="chromaSrc(chroma)"
                :src="chromaSrc(chroma)"
                loading="lazy"
                @error="onChromaError(chroma)"
              />
              <span v-else>{{ skinLabel(chroma).slice(0, 1) }}</span>
            </button>
          </div>
        </div>
      </div>
    </NScrollbar>
  </div>
</template>

<script setup lang="ts">
import { useInstance } from '@renderer-shared/shards'
import { LeagueClientRenderer } from '@renderer-shared/shards/league-client'
import { useLeagueClientStore } from '@renderer-shared/shards/league-client/store'
import { SkinSwapRenderer, normalizeState, type UiSkin } from '@renderer-shared/shards/skin-swap'
import type { SkinSwapStateSnapshot } from '@shared/shards/skin-swap'
import type { ChampSelectSession } from '@shared/types/league-client/champ-select'
import { useTranslation } from 'i18next-vue'
import { NButton, NInput, NScrollbar, useMessage } from 'naive-ui'
import { computed, onMounted, onUnmounted, ref } from 'vue'

import { WindowManagerRenderer } from '@renderer-shared/shards/window-manager'

const POLL_INTERVAL = 2000

const { t } = useTranslation()
const message = useMessage()
const lc = useInstance(LeagueClientRenderer)
const skinSwap = useInstance(SkinSwapRenderer)
const wm = useInstance(WindowManagerRenderer)
const lcs = useLeagueClientStore()

const state = ref<SkinSwapStateSnapshot>(normalizeState(null))
const skins = ref<UiSkin[]>([])
const championId = ref(0)
const query = ref('')
const busy = ref(false)
const busySkinId = ref<number | null>(null)
const chromaOpenId = ref<number | null>(null)

/** 预览加载阶段：0=LCU 本地原画 1=skinimg/远程 2=彻底失败（占位） */
type ImageStage = 0 | 1 | 2
const imageStages = ref<Map<number, ImageStage>>(new Map())
const chromaStages = ref<Map<number, ImageStage>>(new Map())

let pollTimer: ReturnType<typeof setInterval> | null = null

const mains = computed(() => skins.value.filter((skin) => !skin.chroma))
const chromas = computed(() => skins.value.filter((skin) => skin.chroma))
const chromaTotal = computed(() => chromas.value.length)

const filteredMains = computed(() => {
  const filter = query.value.trim().toLowerCase()
  if (!filter) return mains.value
  return mains.value.filter((skin) => {
    return (
      (skin.nameZh || '').toLowerCase().includes(filter) ||
      skin.name.toLowerCase().includes(filter) ||
      (skin.alias || '').toLowerCase().includes(filter) ||
      String(skin.id % 1000).includes(filter)
    )
  })
})

const championName = computed(() => {
  return (
    lcs.gameData.champions[championId.value]?.name ||
    mains.value[0]?.championName ||
    mains.value[0]?.nameZh ||
    ''
  )
})

const championAvatar = computed(() => `akari://skinimg/champ/${championId.value}.png`)

function skinLabel(skin: UiSkin): string {
  return skin.nameZh || skin.name || String(skin.id)
}

function chromasOf(mainId: number): UiSkin[] {
  return chromas.value.filter((chroma) => Math.floor(chroma.id / 1000) === mainId)
}

/** 预览链：LCU 本地原画（最快、必存在）→ skinimg 缓存代理 → 远程 URL → 占位 */
function previewSrc(skin: UiSkin): string {
  const stage = imageStages.value.get(skin.id) ?? 0
  if (stage === 0) {
    return `akari://league-client/lol-game-data/assets/v1/champion-splashes/${skin.championId}/${skin.id}.jpg`
  }
  if (stage === 1) {
    return skin.image || ''
  }
  return ''
}

function onPreviewError(skin: UiSkin): void {
  const stage = imageStages.value.get(skin.id) ?? 0
  const next: ImageStage = stage === 0 && skin.image ? 1 : 2
  imageStages.value = new Map(imageStages.value).set(skin.id, next)
}

/** 炫彩：skinimg 缓存代理 → 远程 URL → 占位 */
function chromaSrc(chroma: UiSkin): string {
  const stage = chromaStages.value.get(chroma.id) ?? 0
  if (stage === 0) {
    return `akari://skinimg/skin/${chroma.id}.jpg`
  }
  if (stage === 1) {
    return chroma.image || ''
  }
  return ''
}

function onChromaError(chroma: UiSkin): void {
  const stage = chromaStages.value.get(chroma.id) ?? 0
  const next: ImageStage = stage === 0 && chroma.image ? 1 : 2
  chromaStages.value = new Map(chromaStages.value).set(chroma.id, next)
}

function toggleChroma(id: number): void {
  chromaOpenId.value = chromaOpenId.value === id ? null : id
}

function detectChampion(session: ChampSelectSession | null | undefined): number {
  if (!session) {
    return 0
  }
  const localCellId = Number(session.localPlayerCellId)
  const me = (session.myTeam || []).find(
    (player) => Number(player.cellId) === localCellId || player.isLocalPlayer === true
  )
  // 预选意图阶段就出列表，避免「来不及」
  const picked = Number(me?.championId) || 0
  if (picked > 0) {
    return picked
  }
  return Number(me?.championPickIntent) || 0
}

async function poll(): Promise<void> {
  try {
    const { data: session } = await lc.api.champSelect.getSession()
    const id = detectChampion(session)
    if (id && id !== championId.value) {
      championId.value = id
      chromaOpenId.value = null
      await loadSkins()
    } else if (!id && championId.value) {
      championId.value = 0
      skins.value = []
    }
  } catch {
    // 不在选人阶段：LCU 404 之类，忽略
    if (championId.value) {
      championId.value = 0
      skins.value = []
    }
  }

  try {
    const next = await skinSwap.getState()
    if (next.appliedSkinId !== state.value.appliedSkinId || next.enabled !== state.value.enabled) {
      state.value = next
    }
  } catch {
    // 主进程未就绪
  }
}

async function loadSkins(): Promise<void> {
  if (!championId.value) {
    skins.value = []
    return
  }
  try {
    skins.value = await skinSwap.getSkins(championId.value)
  } catch {
    skins.value = []
  }
}

async function onApply(skinId: number): Promise<void> {
  if (!state.value.enabled || busy.value) {
    return
  }

  busy.value = true
  busySkinId.value = skinId
  try {
    const result = await skinSwap.applySkin(skinId)
    if (result.ok) {
      message.success(result.message || t('skinSwap.applySuccess'))
      state.value = await skinSwap.getState()
    } else {
      message.warning(result.message || t('skinSwap.applyFailed'))
    }
  } catch {
    message.error(t('skinSwap.applyFailed'))
  } finally {
    busy.value = false
    busySkinId.value = null
  }
}

async function onUnapply(): Promise<void> {
  busy.value = true
  try {
    const result = await skinSwap.unapply()
    if (result.ok) {
      message.success(result.message || t('skinSwap.unapplySuccess'))
      state.value = await skinSwap.getState()
    } else {
      message.warning(result.message || t('skinSwap.unapplyFailed'))
    }
  } catch {
    message.error(t('skinSwap.unapplyFailed'))
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  void skinSwap.getState().then((next) => (state.value = next)).catch(() => undefined)
  void poll()
  pollTimer = setInterval(() => void poll(), POLL_INTERVAL)
})

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
})
</script>

<style scoped>
html,
body,
#app {
  width: 340px;
  height: 430px;
  overflow: hidden;
}

.swap-overlay {
  box-sizing: border-box;
  width: 340px;
  height: 430px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border-radius: 10px;
  background: rgba(16, 18, 24, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.55);
  color: rgba(255, 255, 255, 0.86);
  font-size: 12px;
}

.swap-overlay__head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  /* 标题区可拖动浮窗（锚点不完全对时用户可自行微调），按钮和卡片保持可点 */
  -webkit-app-region: drag;
}

.swap-overlay__head :deep(.n-button) {
  -webkit-app-region: no-drag;
}

.swap-overlay__avatar {
  width: 30px;
  height: 30px;
  border-radius: 6px;
  object-fit: cover;
  background: rgba(255, 255, 255, 0.06);
  flex: none;
}

.swap-overlay__title {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.swap-overlay__title span {
  font-size: 10px;
  opacity: 0.55;
}

.swap-overlay__disabled {
  flex: none;
  padding: 6px 8px;
  border-radius: 6px;
  font-size: 11px;
  line-height: 1.4;
  color: #faad14;
  background: rgba(250, 173, 20, 0.1);
  border: 1px solid rgba(250, 173, 20, 0.25);
}

.swap-overlay__list {
  flex: 1;
  min-height: 0;
}

.swap-overlay__empty {
  padding: 24px 8px;
  text-align: center;
  opacity: 0.55;
}

.swap-overlay__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 2px;
}

.swap-card {
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.04);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.12s, border-color 0.12s;
}

.swap-card:hover {
  transform: translateY(-1px);
  border-color: rgba(99, 226, 183, 0.5);
}

.swap-card--applied {
  border-color: rgba(99, 226, 183, 0.8);
  background: rgba(99, 226, 183, 0.12);
}

.swap-card__media {
  position: relative;
  padding-top: 56.25%;
  /* 与主窗口同款占位方案：不依赖 aspect-ratio */
}

.swap-card__media img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: rgba(255, 255, 255, 0.06);
}

.swap-card__placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  opacity: 0.4;
}

.swap-card__loading,
.swap-card__check {
  position: absolute;
  top: 4px;
  right: 4px;
  min-width: 18px;
  height: 18px;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  background: rgba(0, 0, 0, 0.6);
}

.swap-card__check {
  color: #63e2b7;
}

.swap-card__chroma-btn {
  position: absolute;
  left: 4px;
  bottom: 4px;
  padding: 1px 6px;
  border-radius: 8px;
  font-size: 10px;
  background: rgba(0, 0, 0, 0.65);
  color: rgba(255, 255, 255, 0.85);
}

.swap-card__chroma-btn:hover {
  background: rgba(0, 0, 0, 0.85);
}

.swap-card__name {
  padding: 4px 6px;
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.swap-card__chromas {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px 6px 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.swap-chroma {
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 6px;
  border: 2px solid var(--chroma-color, rgba(255, 255, 255, 0.2));
  background: rgba(255, 255, 255, 0.06);
  cursor: pointer;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.7);
  font-size: 11px;
}

.swap-chroma img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.swap-chroma--applied {
  outline: 2px solid #63e2b7;
}
</style>
