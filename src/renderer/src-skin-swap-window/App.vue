<template>
  <div class="swap-overlay" :class="{ 'swap-overlay--collapsed': collapsed }">
    <!-- 收起态：仿官方皮肤面板的 − 交互，整条可点展开 -->
    <button v-if="collapsed" class="swap-pill" :title="t('skinSwap.inGame.expand')" @click="onToggleCollapse(false)">
      <img v-if="championId" class="swap-pill__avatar" :src="championAvatar" />
      <span class="swap-pill__name">{{ championName || t('skinSwap.inGame.noChampion') }}</span>
      <span class="swap-pill__count">{{ mains.length }}款</span>
      <span class="swap-pill__arrow">◂</span>
    </button>

    <template v-else>
      <header class="swap-overlay__head">
        <img v-if="championId" class="swap-overlay__avatar" :src="championAvatar" />
        <div class="swap-overlay__title">
          <b>{{ championName || t('skinSwap.inGame.noChampion') }}</b>
          <span>{{ mains.length }} 款{{ chromaTotal ? ` · ${chromaTotal} 炫彩` : '' }}</span>
        </div>
        <NButton v-if="state.appliedSkinId" size="tiny" quaternary :disabled="busy" @click="onUnapply">
          {{ t('skinSwap.inGame.unapply') }}
        </NButton>
        <NButton size="tiny" quaternary :title="t('skinSwap.inGame.collapse')" @click="onToggleCollapse(true)">–</NButton>
      </header>

      <div v-if="!state.enabled" class="swap-overlay__disabled">
        {{ t('skinSwap.disabledHint') }}
      </div>

      <!-- 长条模式：横向一排卡片 + 左右切换箭头（仿官方轮播条交互） -->
      <div v-else class="swap-overlay__body">
        <div v-if="!championId" class="swap-overlay__empty">
          {{ t('skinSwap.inGame.noChampion') }}
        </div>
        <div v-else-if="!mains.length" class="swap-overlay__empty">
          {{ t('skinSwap.inGame.noCandidates') }}
        </div>
        <template v-else>
          <button class="swap-nav" title="上一页" @click="scrollRow(-1)">‹</button>
          <div ref="rowRef" class="swap-overlay__row" @wheel="onRowWheel">
            <template v-for="skin in mains" :key="skin.id">
            <div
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
                <!-- 官方样式：皮肤名压在原画底部渐变条上 -->
                <span class="swap-card__name" :title="skinLabel(skin)">{{ skinLabel(skin) }}</span>
              </div>
            </div>

            <!-- 炫彩在该卡片右侧内联展开，避免被横向滚动裁剪 -->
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
            </template>
          </div>
          <button class="swap-nav" title="下一页" @click="scrollRow(1)">›</button>
        </template>
      </div>
    </template>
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
import { NButton, useMessage } from 'naive-ui'
import { computed, onMounted, onUnmounted, ref } from 'vue'

import { WindowManagerRenderer } from '@renderer-shared/shards/window-manager'
import { useSkinSwapWindowStore } from '@renderer-shared/shards/window-manager/store'

const POLL_INTERVAL = 2000

const { t } = useTranslation()
const message = useMessage()
const lc = useInstance(LeagueClientRenderer)
const skinSwap = useInstance(SkinSwapRenderer)
const wm = useInstance(WindowManagerRenderer)
const lcs = useLeagueClientStore()
const wms = useSkinSwapWindowStore()

/** 收起态（主进程 propSync 同步）：− 收起成小胶囊条，点开还原 */
const collapsed = computed(() => wms.collapsed)

function onToggleCollapse(collapse: boolean): void {
  if (collapse) {
    wm.skinSwapWindow.collapse()
  } else {
    wm.skinSwapWindow.expand()
  }
}

const state = ref<SkinSwapStateSnapshot>(normalizeState(null))
const skins = ref<UiSkin[]>([])
const championId = ref(0)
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
  // 用 baseSkinId 关联（炫彩数据里 baseSkinId 指向所属主皮肤 id）。
  // 旧写法 Math.floor(chroma.id / 1000) 得到的是英雄 id（164），与主皮肤
  // 完整 id（164001）永不相等，炫彩按钮从未出现过。
  return chromas.value.filter((chroma) => chroma.baseSkinId === mainId)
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

/** 左右切换（仿官方轮播条箭头）：每次滚动约两张卡 */
const rowRef = ref<HTMLElement | null>(null)

function scrollRow(direction: number): void {
  rowRef.value?.scrollBy({ left: direction * 260, behavior: 'smooth' })
}

/** 滚轮纵滚映射为横向滚动，符合官方轮播条手感 */
function onRowWheel(e: WheelEvent): void {
  const el = rowRef.value
  if (!el) return
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    el.scrollLeft += e.deltaY
    e.preventDefault()
  }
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
/* 尺寸跟随 BrowserWindow（展开=覆盖轮播条的长条 / 收起=胶囊条），不再写死 */
html,
body,
#app {
  width: 100%;
  height: 100%;
  margin: 0;
  overflow: hidden;
  background: transparent;
}

/* ---- 官方皮肤面板风格：深藏青底、细亮边、直角微圆 ---- */

.swap-overlay {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 8px;
  border-radius: 4px;
  background: rgba(6, 16, 26, 0.94);
  border: 1px solid rgba(200, 178, 120, 0.35);
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.55);
  color: rgba(235, 240, 245, 0.9);
  font-size: 12px;
}

.swap-overlay--collapsed {
  padding: 0;
  gap: 0;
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
  border-radius: 3px;
  object-fit: cover;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(200, 178, 120, 0.4);
  flex: none;
}

.swap-overlay__title {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.swap-overlay__title b {
  font-size: 13px;
  color: rgba(240, 230, 200, 0.95);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.swap-overlay__title span {
  font-size: 10px;
  opacity: 0.55;
}

.swap-overlay__disabled {
  flex: none;
  padding: 4px 8px;
  border-radius: 3px;
  font-size: 11px;
  line-height: 1.4;
  color: #faad14;
  background: rgba(250, 173, 20, 0.1);
  border: 1px solid rgba(250, 173, 20, 0.25);
}

/* ---- 长条模式：横向一排卡片 + 两侧箭头 ---- */

.swap-overlay__body {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: stretch;
  gap: 4px;
}

.swap-overlay__empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.55;
}

.swap-nav {
  flex: none;
  width: 20px;
  padding: 0;
  border: 1px solid rgba(200, 178, 120, 0.25);
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.04);
  color: rgba(240, 230, 200, 0.9);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.swap-nav:hover {
  border-color: rgba(200, 178, 120, 0.75);
  background: rgba(200, 178, 120, 0.15);
}

.swap-overlay__row {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: stretch;
  gap: 8px;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 2px;
}

.swap-overlay__row::-webkit-scrollbar {
  height: 5px;
}

.swap-overlay__row::-webkit-scrollbar-thumb {
  background: rgba(200, 178, 120, 0.4);
  border-radius: 2px;
}

.swap-overlay__row::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 2px;
}

.swap-card {
  flex: none;
  width: 120px;
  display: flex;
  flex-direction: column;
  border-radius: 3px;
  border: 1px solid rgba(200, 178, 120, 0.25);
  background: rgba(255, 255, 255, 0.04);
  overflow: hidden;
  cursor: pointer;
  transition: border-color 0.12s, box-shadow 0.12s;
}

.swap-card:hover {
  border-color: rgba(200, 178, 120, 0.75);
  box-shadow: 0 0 6px rgba(200, 178, 120, 0.3);
}

.swap-card--applied {
  border-color: rgba(200, 178, 120, 0.9);
  box-shadow: 0 0 8px rgba(200, 178, 120, 0.4);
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
  color: #e8cc7a;
}

.swap-card__chroma-btn {
  position: absolute;
  top: 4px;
  left: 4px;
  padding: 1px 6px;
  border-radius: 8px;
  font-size: 10px;
  background: rgba(0, 0, 0, 0.65);
  color: rgba(255, 255, 255, 0.85);
}

.swap-card__chroma-btn:hover {
  background: rgba(0, 0, 0, 0.85);
}

/* 官方样式：皮肤名压在原画底部渐变条上 */
.swap-card__name {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 12px 6px 4px;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.85), transparent);
  font-size: 11px;
  color: rgba(240, 235, 220, 0.95);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 炫彩：内联在该卡片右侧的竖向窄条里 */
.swap-card__chromas {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-content: center;
  gap: 4px;
  max-width: 120px;
  padding: 2px 6px;
  border-radius: 3px;
  border: 1px solid rgba(200, 178, 120, 0.2);
  background: rgba(255, 255, 255, 0.03);
  overflow-y: auto;
}

.swap-chroma {
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 3px;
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
  outline: 2px solid #e8cc7a;
}

/* ---- 收起态小胶囊条：整条可点展开 ---- */

.swap-pill {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 8px;
  border: 1px solid rgba(200, 178, 120, 0.35);
  border-radius: 4px;
  background: rgba(6, 16, 26, 0.94);
  color: rgba(235, 240, 245, 0.9);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.swap-pill:hover {
  border-color: rgba(200, 178, 120, 0.75);
}

.swap-pill__avatar {
  width: 28px;
  height: 28px;
  border-radius: 3px;
  object-fit: cover;
  border: 1px solid rgba(200, 178, 120, 0.4);
  flex: none;
}

.swap-pill__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: rgba(240, 230, 200, 0.95);
}

.swap-pill__count {
  flex: none;
  font-size: 10px;
  opacity: 0.55;
}

.swap-pill__arrow {
  flex: none;
  opacity: 0.7;
}
</style>
