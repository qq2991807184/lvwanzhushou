<template>
  <div class="skin-swap-page">
    <div class="skin-swap-page__scroll">
      <header class="sk-header">
        <div class="sk-header__text">
          <h2 class="sk-header__title">{{ t('skinSwap.title') }}</h2>
          <p class="sk-header__subtitle">{{ t('skinSwap.subtitle') }}</p>
        </div>
        <div class="sk-header__actions">
          <NButton size="small" :type="state.watchEnabled ? 'primary' : 'default'" @click="onWatchToggle">
            {{ state.watchEnabled ? t('skinSwap.watchOff') : t('skinSwap.watchOn') }}
          </NButton>
          <NButton size="small" quaternary :type="state.overlayEnabled ? 'primary' : 'default'" :title="t('skinSwap.overlayHint')" @click="onOverlayToggle">
            {{ state.overlayEnabled ? t('skinSwap.overlayOff') : t('skinSwap.overlayOn') }}
          </NButton>
          <NButton size="small" quaternary :disabled="busy || (!state.hookRunning && !state.appliedSkinId)" @click="onUnapply">
            {{ t('skinSwap.unapply') }}
          </NButton>
          <NButton size="small" quaternary :loading="refreshing" @click="() => refreshAll()">
            {{ t('skinSwap.refresh') }}
          </NButton>
        </div>
      </header>

      <div v-if="hints.length" class="sk-hints">
        <div v-for="(hint, i) in hints" :key="Number(i)" class="sk-hint">{{ hint }}</div>
      </div>

      <div class="sk-status-row">
        <span
          v-for="(chip, i) in statusChips"
          :key="Number(i)"
          class="sk-chip"
          :class="{ 'is-on': chip.on }"
          :title="chip.title"
        >
          <span class="sk-chip__dot"></span>{{ chip.label }} · <b>{{ chip.value }}</b>
        </span>
      </div>

      <div class="sk-layout">
        <section class="sk-card sk-champions-card">
          <div class="sk-card__head">
            <div class="sk-card__heading">
              <div class="sk-card__title">{{ t('skinSwap.heroesCard') }}</div>
              <div class="sk-card__subtitle">{{ championCountText }}</div>
            </div>
            <div class="sk-champ-search">
              <NInput v-model:value="championQuery" size="small" clearable :placeholder="t('skinSwap.searchChampionPlaceholder')" />
              <button type="button" class="sk-search-clear" :title="t('skinSwap.clearSearch')" @click="championQuery = ''">×</button>
            </div>
          </div>

          <div v-if="roles.length" class="sk-role-bar">
            <NButton
              size="tiny"
              :type="selectedRoles.length ? 'default' : 'primary'"
              :secondary="selectedRoles.length > 0"
              @click="selectedRoles = []"
            >
              {{ t('skinSwap.roles.all') }}
            </NButton>
            <NButton
              v-for="role in roles"
              :key="role.key"
              size="tiny"
              :type="selectedRoles.includes(role.key) ? 'primary' : 'default'"
              :secondary="!selectedRoles.includes(role.key)"
              :title="role.label"
              @click="toggleRole(role.key)"
            >
              {{ roleLabel(role) }}
            </NButton>
          </div>

          <NScrollbar class="sk-champion-list">
            <div v-if="loadingChampions" class="sk-empty">{{ t('skinSwap.loadingChampions') }}</div>
            <template v-else-if="filteredChampions.length">
              <div v-if="followChampion" class="sk-champ-group">{{ t('skinSwap.chipWatch') }} · {{ t('skinSwap.watchOnLabel') }}</div>
              <button
                v-for="champion in orderedChampions"
                :key="champion.id"
                type="button"
                class="sk-champ"
                :class="{ 'is-active': champion.id === selectedChampionId, 'is-follow': champion.id === followChampion }"
                :title="champion.title"
                @click="selectChampion(champion.id)"
              >
                <img
                  v-if="champIconVisible(champion)"
                  :key="champIconSrc(champion)"
                  class="sk-champ__icon"
                  :src="champIconSrc(champion)"
                  :alt="champion.name"
                  loading="lazy"
                  @error="onChampIconError(champion)"
                />
                <span v-else class="sk-champ__icon sk-champ__icon--fallback">{{ champion.name.slice(0, 1) }}</span>
                <span class="sk-champ__text">
                  <span class="sk-champ__name">{{ champion.name }}</span>
                  <span class="sk-champ__title">{{ champion.title }}</span>
                </span>
                <span class="sk-champ__count">{{ champion.skinCount }}</span>
              </button>
            </template>
            <div v-else class="sk-empty sk-empty--hint">
              {{ t('skinSwap.noChampion') }}<br />
              {{ t('skinSwap.noChampionHint') }}
            </div>
          </NScrollbar>
        </section>

        <section class="sk-card sk-skins-card">
          <div class="sk-card__head">
            <div class="sk-card__heading">
              <div class="sk-card__title">{{ t('skinSwap.skinsCard') }}</div>
              <div class="sk-card__subtitle">{{ t('skinSwap.skinsSubtitle') }}</div>
            </div>
            <div class="sk-legend" :title="t('skinSwap.skinsLegend')">{{ t('skinSwap.skinsLegend') }}</div>
          </div>

          <div v-if="selectedChampion" class="sk-hero">
            <img
              v-if="champIconVisible(selectedChampion)"
              :key="champIconSrc(selectedChampion)"
              class="sk-hero__icon"
              :src="champIconSrc(selectedChampion)"
              :alt="selectedChampion.name"
              @error="onChampIconError(selectedChampion)"
            />
            <span v-else class="sk-hero__icon sk-hero__icon--fallback">{{ selectedChampion.name.slice(0, 1) }}</span>
            <div class="sk-hero__text">
              <div class="sk-hero__name">{{ selectedChampion.name }}</div>
              <div class="sk-hero__sub">
                {{ t('skinSwap.heroSub', { title: selectedChampion.title, count: skins.length }) }}
              </div>
            </div>
          </div>

          <NSpin class="sk-skins-spin" :show="loadingSkins" size="small">
            <div v-if="!selectedChampion" class="sk-empty-big">
              <div class="sk-empty-big__icon">✦</div>
              <div class="sk-empty-big__title">{{ t('skinSwap.emptyStageTitle') }}</div>
              <div class="sk-empty-big__sub">{{ t('skinSwap.emptyStageSub') }}</div>
            </div>
            <template v-else-if="currentSkin">
              <div class="sk-stage">
                <img
                  v-if="stageImg.visible"
                  :key="stageImg.src"
                  class="sk-stage__img"
                  :src="stageImg.src"
                  :alt="skinLabel(currentSkin)"
                  decoding="async"
                  @error="onStageImageError"
                />
                <div
                  v-else-if="currentSkin"
                  class="sk-stage__img sk-stage__img--fallback"
                ></div>
                <div class="sk-stage__shade"></div>
                <div class="sk-stage__meta">
                  <div class="sk-stage__title">
                    <span
                      v-if="currentSkin.chroma && currentSkin.chromaColor"
                      class="sk-stage__dot"
                      :style="{ background: currentSkin.chromaColor }"
                    ></span>
                    {{ skinLabel(currentSkin) }}
                  </div>
                  <div class="sk-stage__sub">
                    {{ currentSkin.name }}{{ currentSkin.chroma ? ` · ${stageChromaLabel}` : '' }}
                    <NTag size="tiny" :type="currentSkin.hit ? 'success' : 'warning'" :bordered="false">
                      {{ currentSkin.hit ? t('skinSwap.stage.local') : t('skinSwap.stage.missingPack') }}
                    </NTag>
                    <NTag v-if="isApplied(currentSkin.id)" size="tiny" type="primary" :bordered="false">
                      {{ t('skinSwap.stage.applied') }}
                    </NTag>
                  </div>
                </div>
                <div class="sk-stage__actions">
                  <NCheckbox :checked="autoApply" :title="t('skinSwap.stage.autoApplyHint')" @update:checked="onAutoApplyChange">
                    {{ t('skinSwap.stage.autoApply') }}
                  </NCheckbox>
                  <NCheckbox :checked="state.autoFallback" :title="t('skinSwap.stage.autoFallbackHint')" @update:checked="onAutoFallback">
                    {{ t('skinSwap.stage.autoFallback') }}
                  </NCheckbox>
                  <NButton
                    type="primary"
                    size="small"
                    :disabled="busy"
                    :loading="busy && deployingSkinId === currentSkin.id"
                    @click="applySkin(currentSkin.id)"
                  >
                    {{
                      busy && deployingSkinId === currentSkin.id
                        ? t('skinSwap.stage.deploying')
                        : isApplied(currentSkin.id)
                          ? t('skinSwap.stage.reapply')
                          : t('skinSwap.stage.apply')
                    }}
                  </NButton>
                </div>
              </div>

              <div v-if="chromaItems.length" class="sk-chroma-row">
                <span class="sk-chroma-row__label">{{ t('skinSwap.stage.chromaLabel') }}</span>
                <button
                  v-for="(item, i) in chromaItems"
                  :key="Number(i)"
                  type="button"
                  class="sk-chroma-swatch"
                  :class="{ 'is-on': item.id === currentSkin.id }"
                  :style="item.chromaColor ? { '--sw': item.chromaColor } : undefined"
                  :title="item.chroma ? skinLabel(item) : t('skinSwap.stage.baseColor')"
                  @click="pickSkin(item.id)"
                >
                  <span class="sk-chroma-swatch__fill" :class="{ 'is-base': !item.chromaColor }"></span>
                </button>
              </div>

              <div class="sk-filter-bar">
                <div class="sk-filter-bar__left">
                  <NButton
                    v-for="tab in filterTabs"
                    :key="tab.key"
                    size="tiny"
                    :type="skinFilter === tab.key ? 'primary' : 'default'"
                    :secondary="skinFilter !== tab.key"
                    @click="skinFilter = tab.key"
                  >
                    {{ tab.label }} <b>{{ tab.count }}</b>
                  </NButton>
                </div>
                <div class="sk-filter-bar__right">
                  <span class="sk-filter-bar__count">
                    {{ t('skinSwap.filter.grouped', { count: groups.length, chromas: chromaCount }) }}
                  </span>
                  <NInput v-model:value="skinQuery" size="tiny" clearable :placeholder="t('skinSwap.filter.searchSkin')" class="sk-filter-bar__search" />
                </div>
              </div>

              <div ref="gridRef" class="sk-grid">
                <div
                  v-for="group in visibleGroups"
                  :key="group.main.id"
                  class="sk-grid-card"
                  :class="gridCardClass(group)"
                  :title="skinLabel(group.main)"
                  @click="pickSkin(group.main.id)"
                  @dblclick.stop="applySkin(group.main.id)"
                >
                  <div class="sk-grid-card__media">
                    <img
                      v-if="skinImgVisible(group.main)"
                      :key="skinImgSrc(group.main)"
                      class="sk-grid-card__img"
                      :src="skinImgSrc(group.main)"
                      :alt="skinLabel(group.main)"
                      loading="lazy"
                      decoding="async"
                      @error="onGridImgError(group.main)"
                    />
                    <span v-else class="sk-grid-card__fallback">{{ t('skinSwap.noPreview') }}</span>
                    <div class="sk-grid-card__shade"></div>
                    <button
                      v-if="group.chromas.length"
                      type="button"
                      class="sk-grid-card__chroma-badge"
                      :class="{ 'is-open': expandedGroups.has(String(group.main.id)) }"
                      :title="t('skinSwap.grid.chromaBadge', { count: group.chromas.length })"
                      @click.stop="toggleChromaExpand(group.main.id)"
                      @dblclick.stop
                    >
                      <span class="sk-grid-card__chroma-badge-dot"></span>+{{ group.chromas.length }}
                    </button>
                    <span
                      v-if="!group.main.hit"
                      class="sk-grid-card__dot sk-grid-card__dot--miss"
                      :title="t('skinSwap.stage.missingPack')"
                    ></span>
                    <span
                      v-if="group.main.chroma && group.main.chromaColor"
                      class="sk-grid-card__dot sk-grid-card__dot--chroma"
                      :style="{ background: group.main.chromaColor }"
                    ></span>
                    <div class="sk-grid-card__name">{{ skinLabel(group.main) }}</div>
                  </div>
                  <div v-if="expandedGroups.has(String(group.main.id)) && group.chromas.length" class="sk-grid-card__chromas">
                    <button
                      v-for="item in [group.main, ...group.chromas]"
                      :key="item.id"
                      type="button"
                      class="sk-grid-card__swatch"
                      :class="{ 'is-on': item.id === currentSkin?.id }"
                      :style="item.chromaColor ? { '--sw': item.chromaColor } : undefined"
                      :title="item.chroma ? skinLabel(item) : t('skinSwap.stage.baseColor')"
                      @click.stop="pickSkin(item.id)"
                    >
                      <span class="sk-grid-card__swatch-fill" :class="{ 'is-base': !item.chromaColor }"></span>
                    </button>
                  </div>
                </div>
                <div v-if="!visibleGroups.length" class="sk-grid__empty">{{ t('skinSwap.filter.noMatch') }}</div>
              </div>
            </template>
            <div v-else class="sk-empty">{{ t('skinSwap.noSkinsForChampion') }}</div>
          </NSpin>
        </section>
      </div>

      <div class="sk-bottom">
        <section class="sk-card sk-source-card">
          <div class="sk-card__head">
            <div class="sk-card__heading">
              <div class="sk-card__title">{{ t('skinSwap.source.title') }}</div>
              <div class="sk-card__subtitle">{{ t('skinSwap.source.subtitle') }}</div>
            </div>
            <div class="sk-card__actions">
              <NButton size="tiny" quaternary :loading="discoverBusy" @click="loadDiscover(false)">{{ t('skinSwap.source.redetect') }}</NButton>
              <NButton size="tiny" quaternary :loading="discoverBusy" @click="loadDiscover(true)">{{ t('skinSwap.source.deepScan') }}</NButton>
              <NButton size="tiny" quaternary @click="sourceOpen = !sourceOpen">
                {{ sourceOpen ? t('skinSwap.source.collapse') : t('skinSwap.source.expand') }}
              </NButton>
            </div>
          </div>

          <div class="sk-line-row">
            <span class="sk-line-row__label">{{ t('skinSwap.source.preferredLine') }}</span>
            <button
              v-for="source in state.network.sources"
              :key="source"
              type="button"
              class="sk-line-chip"
              :class="{ 'is-on': state.network.preferred === source }"
              :disabled="!state.network.enabled"
              :title="t('skinSwap.source.lineOrderHint')"
              @click="onPreferredLine(source)"
            >
              {{ source }}
            </button>
            <span class="sk-line-row__order" :title="t('skinSwap.source.lineOrderHint')">{{ lineOrder }}</span>
            <span class="sk-line-row__net" :title="t('skinSwap.source.autoDownloadHint')">
              <NSwitch :value="state.network.enabled" size="small" @update:value="onNetworkEnabled" />
              {{ t('skinSwap.source.autoDownload') }}
            </span>
          </div>

          <div class="sk-source-current" :class="state.skinRoots.length ? 'is-ok' : 'is-miss'">
            {{
              state.skinRoots.length
                ? t('skinSwap.source.configured', { count: state.skinRoots.length })
                : t('skinSwap.source.notConfigured')
            }}
          </div>
          <div v-if="stats.skinCount" class="sk-source-stats">
            {{ t('skinSwap.source.stats', { skins: stats.skinCount, owned: stats.ownedCount, roots: stats.rootCount }) }}
          </div>

          <div v-if="sourceOpen" class="sk-source-body">
            <div v-if="discover.sources.length" class="sk-source-list">
              <NRadioGroup v-model:value="selectedRoot" class="sk-source-list__group">
                <NRadio
                  v-for="(source, i) in discover.sources"
                  :key="Number(i)"
                  :value="source.root"
                  :disabled="!source.valid"
                >
                  <span class="sk-source__path" :title="source.root">{{ source.root }}</span>
                  <span class="sk-source__hit" :class="source.valid ? 'is-ok' : 'is-miss'">
                    {{ t('skinSwap.source.hitRate', { hits: source.hits, sample: source.sample }) }}{{ source.valid ? t('skinSwap.source.hitValid') : t('skinSwap.source.hitInvalid') }}
                  </span>
                  <span class="sk-source__type">{{ sourceTypeLabel(source.type) }}</span>
                </NRadio>
              </NRadioGroup>
              <div class="sk-source-actions">
                <NButton size="small" type="primary" :disabled="!selectedRoot" @click="onUseSelectedRoot">
                  {{ t('skinSwap.source.useSelected') }}
                </NButton>
              </div>
            </div>
            <div v-else class="sk-empty">{{ t('skinSwap.source.notDetected') }}</div>

            <div v-if="discover.zips.length" class="sk-zip-row">
              <span>{{ t('skinSwap.source.zipsFound') }}{{ discover.zips.map((zip) => zip.path).join('；') }}</span>
              <NButton size="tiny" type="primary" @click="onUseZip(discover.zips[0]?.path ?? '')">
                {{ t('skinSwap.source.useZip') }}
              </NButton>
            </div>

            <div class="sk-manual-row">
              <NInput v-model:value="manualPath" size="small" clearable :placeholder="t('skinSwap.source.manualPlaceholder')" @keyup.enter="onSaveManual" />
              <NButton size="small" quaternary @click="onSaveManual">{{ t('skinSwap.source.saveManual') }}</NButton>
            </div>
          </div>
        </section>

        <section class="sk-card sk-log-card">
          <div class="sk-card__head">
            <div class="sk-card__heading">
              <div class="sk-card__title">{{ t('skinSwap.logs') }}</div>
              <div class="sk-card__subtitle">{{ t('skinSwap.logsSubtitle') }}</div>
            </div>
            <div class="sk-card__actions">
              <NButton size="tiny" quaternary @click="onClearLog">{{ t('skinSwap.clearLogs') }}</NButton>
            </div>
          </div>
          <pre class="sk-log">{{ logText }}</pre>
        </section>
      </div>

      <section class="sk-card sk-clean-card">
        <div class="sk-card__head">
          <div class="sk-card__heading">
            <div class="sk-card__title">{{ t('skinSwap.clean.title') }}</div>
            <div class="sk-card__subtitle sk-clean-card__warn">{{ t('skinSwap.clean.subtitle') }}</div>
          </div>
          <div class="sk-card__actions">
            <NButton size="small" :loading="cleanBusy" @click="onCleanScan">
              {{ cleanBusy ? t('skinSwap.clean.scanning') : t('skinSwap.clean.scan') }}
            </NButton>
            <NButton
              size="small"
              type="error"
              :disabled="!cleanScan || cleanExecuting"
              :loading="cleanExecuting"
              @click="onCleanExecute"
            >
              {{ cleanExecuting ? t('skinSwap.clean.executing') : t('skinSwap.clean.execute') }}
            </NButton>
          </div>
        </div>

        <div v-if="cleanCategories.length" class="sk-clean-groups">
          <div v-for="category in cleanCategories" :key="category.key" class="sk-clean-group">
            <NCheckbox
              :checked="cleanOptions[category.option]"
              @update:checked="(value: boolean) => (cleanOptions[category.option] = value)"
            >
              {{ category.label }} · <b>{{ category.count }}</b>
            </NCheckbox>
            <span class="sk-clean-group__meta">{{ t('skinSwap.clean.itemsSize', { count: category.count, size: formatSize(category.size) }) }}</span>
            <span v-if="category.hint" class="sk-clean-group__hint">{{ category.hint }}</span>
            <span v-if="category.preview" class="sk-clean-group__preview" :title="category.preview">{{ category.preview }}</span>
          </div>
        </div>
        <div v-else class="sk-empty">
          {{ cleanScan ? t('skinSwap.clean.scanEmpty') : t('skinSwap.clean.scanHint') }}
        </div>

        <div v-if="cleanResult" class="sk-clean-result">
          <div class="sk-clean-result__main">
            {{ t('skinSwap.clean.removed', { count: cleanResult.removed }) }} · {{ t('skinSwap.clean.freed', { size: formatSize(cleanResult.removedSize) }) }}
            <template v-if="!cleanResult.failed.length"> · {{ t('skinSwap.clean.failed', { count: 0 }) }}</template>
          </div>
          <div v-if="cleanResult.failed.length" class="sk-clean-result__failed">
            {{ t('skinSwap.clean.failed', { count: cleanResult.failed.length }) }}：{{ cleanResult.failed.join('；') }}
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useInstance } from '@renderer-shared/shards'
import {
  SkinSwapRenderer,
  defaultSkinRoles,
  normalizeDiscover,
  normalizeState,
  normalizeStats,
  type SkinSwapStats,
  type UiChampion,
  type UiSkin
} from '@renderer-shared/shards/skin-swap'
import type {
  CleanExecuteOptions,
  CleanExecuteResult,
  CleanScanResult,
  SkinDiscoverResult,
  SkinRoleOption,
  SkinSource,
  SkinSwapStateSnapshot
} from '@shared/shards/skin-swap'
import { useTranslation } from 'i18next-vue'
import {
  NButton,
  NCheckbox,
  NInput,
  NRadio,
  NRadioGroup,
  NScrollbar,
  NSpin,
  NSwitch,
  NTag,
  useMessage
} from 'naive-ui'
import { computed, nextTick, onActivated, onMounted, onUnmounted, ref, watch } from 'vue'

const { t } = useTranslation()
const message = useMessage()
const skinSwap = useInstance(SkinSwapRenderer)

const AUTO_APPLY_KEY = 'lvwan.skin-swap.auto-apply.v1'

type SkinFilter = 'all' | 'owned' | 'missing' | 'chroma'
type StatusChip = { label: string; value: string; title: string; on: boolean }
type SkinGroup = { main: UiSkin; chromas: UiSkin[] }
/** 0 = 本地缓存代理，1 = 远程 URL 回退，2 = 彻底失败（显示占位） */
type ImageStage = 0 | 1 | 2
type CleanCategory = {
  key: string
  option: keyof CleanExecuteOptions
  label: string
  hint: string
  count: number
  size: number
  preview: string
}

function readAutoApply(): boolean {
  try {
    return localStorage.getItem(AUTO_APPLY_KEY) === '1'
  } catch {
    return false
  }
}

const state = ref<SkinSwapStateSnapshot>(normalizeState(null))
const champions = ref<UiChampion[]>([])
const roles = ref<SkinRoleOption[]>([])
const skins = ref<UiSkin[]>([])
const logs = ref<string[]>([])
const discover = ref<SkinDiscoverResult>(normalizeDiscover(null))
const stats = ref<SkinSwapStats>(normalizeStats(null))

const selectedChampionId = ref(0)
const championQuery = ref('')
const selectedRoles = ref<string[]>([])
const skinQuery = ref('')
const skinFilter = ref<SkinFilter>('all')
const previewSkinId = ref(0)
const autoApply = ref(readAutoApply())
const sourceOpen = ref(false)
const selectedRoot = ref('')
const manualPath = ref('')

const loadingChampions = ref(false)
const loadingSkins = ref(false)
const discoverBusy = ref(false)
const refreshing = ref(false)
const busy = ref(false)
const deployingSkinId = ref<number | null>(null)

const gridRef = ref<HTMLElement | null>(null)
const expandedGroups = ref<Set<string>>(new Set())
let pollTimer: ReturnType<typeof setInterval> | null = null
let loadToken = 0

const selectedChampion = computed(
  () => champions.value.find((champion) => champion.id === selectedChampionId.value) ?? null
)
const followChampion = computed(() => state.value.watchChampionId || 0)

const filteredChampions = computed(() => {
  const query = championQuery.value.trim().toLowerCase()
  const picked = selectedRoles.value
  return champions.value.filter((champion) => {
    if (picked.length && !champion.roles.some((role) => picked.includes(role))) return false
    if (!query) return true
    const searchText = [
      champion.search,
      champion.name,
      champion.title,
      champion.slug,
      champion.initials,
      champion.alias ?? ''
    ].filter(Boolean).join(' ').toLowerCase()
    if (searchText.includes(query)) return true
    return [champion.name, champion.title, champion.slug, champion.initials]
      .some((field) => field.toLowerCase().includes(query))
  })
})

const orderedChampions = computed(() => {
  const follow = followChampion.value
  if (!follow) return filteredChampions.value
  return [
    ...filteredChampions.value.filter((champion) => champion.id === follow),
    ...filteredChampions.value.filter((champion) => champion.id !== follow)
  ]
})

const championCountText = computed(() => {
  const total = champions.value.length
  const shown = filteredChampions.value.length
  if (!total) return t('skinSwap.loadingChampions')
  return shown === total
    ? t('skinSwap.championCountAll', { count: total })
    : t('skinSwap.championCountMatched', { shown, total })
})

const groups = computed<SkinGroup[]>(() => {
  const mains: SkinGroup[] = []
  const byId = new Map<string, SkinGroup>()
  skins.value.forEach((skin) => {
    if (skin.chroma) return
    const group: SkinGroup = { main: skin, chromas: [] }
    mains.push(group)
    byId.set(String(skin.id), group)
  })
  skins.value.forEach((skin) => {
    if (!skin.chroma) return
    const group = byId.get(String(skin.baseSkinId ?? ''))
    if (group) group.chromas.push(skin)
    else mains.push({ main: skin, chromas: [] })
  })
  return mains
})

const currentSkin = computed<UiSkin | null>(() => {
  const byId = new Map(skins.value.map((skin) => [skin.id, skin] as const))
  const previewed = byId.get(previewSkinId.value)
  if (previewed) return previewed
  const applied = state.value.appliedSkinId ? byId.get(state.value.appliedSkinId) : undefined
  return applied ?? skins.value[0] ?? null
})

const currentGroup = computed<SkinGroup | null>(() => {
  const skin = currentSkin.value
  if (!skin) return null
  const baseId = String(skin.chroma ? skin.baseSkinId ?? skin.id : skin.id)
  return groups.value.find((group) => String(group.main.id) === baseId) ?? null
})

const chromaItems = computed<UiSkin[]>(() => {
  const group = currentGroup.value
  return group ? [group.main, ...group.chromas] : []
})

const totalSkinCount = computed(() => skins.value.length)
const ownedSkinCount = computed(() => skins.value.filter((skin) => skin.hit).length)
const missingSkinCount = computed(() => totalSkinCount.value - ownedSkinCount.value)
const chromaCount = computed(() => skins.value.filter((skin) => skin.chroma).length)

const filterTabs = computed(() => [
  { key: 'all' as const, label: t('skinSwap.filter.all'), count: totalSkinCount.value },
  { key: 'owned' as const, label: t('skinSwap.filter.owned'), count: ownedSkinCount.value },
  { key: 'missing' as const, label: t('skinSwap.filter.missing'), count: missingSkinCount.value },
  { key: 'chroma' as const, label: t('skinSwap.filter.chroma'), count: chromaCount.value }
])

const visibleGroups = computed(() => {
  const query = skinQuery.value.trim().toLowerCase()
  const filterKey = skinFilter.value
  return groups.value.filter((group) => {
    const items = [group.main, ...group.chromas]
    if (filterKey === 'owned' && !items.some((skin) => skin.hit)) return false
    if (filterKey === 'missing' && !items.some((skin) => !skin.hit)) return false
    if (filterKey === 'chroma' && !items.some((skin) => skin.chroma)) return false
    if (!query) return true
    return items.some((skin) => `${skin.nameZh} ${skin.name}`.toLowerCase().includes(query))
  })
})

const hints = computed<string[]>(() => {
  const value: string[] = []
  const snapshot = state.value
  if (!snapshot.ready && snapshot.missing.length) {
    value.push(t('skinSwap.hintIncomplete', { files: snapshot.missing.join('、') }))
  }
  if (snapshot.gameDirValid === false) {
    value.push(t('skinSwap.hintGameDir', { dir: snapshot.gameDirectory }))
  }
  if (snapshot.autoFallback && /兜底失败|没有本地皮肤包/.test(snapshot.watchHint)) {
    value.push(t('skinSwap.hintFallback', { hint: snapshot.watchHint }))
  }
  return value
})

const statusChips = computed<StatusChip[]>(() => {
  const snapshot = state.value
  const kernel = snapshot.gameRunning
    ? snapshot.hookRunning
      ? { value: t('skinSwap.kernelThisGame'), title: t('skinSwap.kernelThisGameHint'), on: true }
      : { value: t('skinSwap.kernelGameStarted'), title: t('skinSwap.kernelGameStartedHint'), on: false }
    : snapshot.hookRunning
      ? { value: t('skinSwap.kernelDeployed'), title: t('skinSwap.kernelDeployedHint'), on: true }
      : { value: t('skinSwap.kernelNotDeployed'), title: t('skinSwap.kernelNotDeployedHint'), on: false }

  const applied = snapshot.appliedSkinId
    ? {
        value: snapshot.appliedSkinName || `#${snapshot.appliedSkinId}`,
        title: t('skinSwap.appliedHint'),
        on: true
      }
    : { value: t('skinSwap.appliedNone'), title: t('skinSwap.appliedNoneHint'), on: false }

  const watch = snapshot.watchEnabled
    ? {
        value: t('skinSwap.watchOnLabel'),
        title: snapshot.watchHint
          ? t('skinSwap.watchClientHint', { hint: snapshot.watchHint })
          : t('skinSwap.watchOnHint'),
        on: true
      }
    : { value: t('skinSwap.watchOffLabel'), title: t('skinSwap.watchOffHint'), on: false }

  return [
    { label: t('skinSwap.chipKernel'), ...kernel },
    { label: t('skinSwap.chipApplied'), ...applied },
    { label: t('skinSwap.chipWatch'), ...watch }
  ]
})

const lineOrder = computed(() => {
  const sources = state.value.network.sources
  const preferred = state.value.network.preferred
  return [preferred, ...sources.filter((source) => source !== preferred)].join(' → ')
})

const logText = computed(() => logs.value.length ? logs.value.join('\n') : t('skinSwap.noLogs'))
const stageChromaLabel = computed(() => t('skinSwap.stage.chromaLabel'))

// ---------- 预览图：本地缓存代理优先，远程 URL 兜底一次，再失败显示占位 ----------

const imageStages = ref<Map<number, ImageStage>>(new Map())
const brokenImages = ref<Set<number>>(new Set())

function skinImgSrc(skin: UiSkin): string {
  const stage = imageStages.value.get(skin.id) ?? 0
  if (stage === 1) return skin.image || ''
  return `akari://skinimg/skin/${skin.id}.jpg`
}

function skinImgVisible(skin: UiSkin): boolean {
  const stage = imageStages.value.get(skin.id) ?? 0
  if (stage === 2) return false
  if (stage === 1) return Boolean(skin.image)
  return true
}

function advanceImageStage(skin: UiSkin | null): void {
  if (!skin) return
  const stage = imageStages.value.get(skin.id) ?? 0
  const next: ImageStage = stage === 0 && skin.image ? 1 : 2
  if (next === stage) return
  const map = new Map(imageStages.value)
  map.set(skin.id, next)
  imageStages.value = map
  if (next === 2) {
    const set = new Set(brokenImages.value)
    set.add(skin.id)
    brokenImages.value = set
  }
}

function onGridImgError(skin: UiSkin): void {
  advanceImageStage(skin)
}

const stageImg = computed(() => {
  const skin = currentSkin.value
  if (!skin) return { visible: false, src: '' }
  return { visible: skinImgVisible(skin), src: skinImgSrc(skin) }
})

function onStageImageError(): void {
  // 响应式记录加载失败的皮肤 id：配合 :key 重建 img 节点，
  // 避免 display:none 直接改 DOM 残留导致换皮肤后预览全部消失
  advanceImageStage(currentSkin.value)
}

// ---------- 英雄头像：本地缓存代理优先，远程 URL 兜底一次 ----------

const champIconStages = ref<Map<number, ImageStage>>(new Map())

function champIconSrc(champion: UiChampion): string {
  const stage = champIconStages.value.get(champion.id) ?? 0
  if (stage === 1) return champion.icon || ''
  return `akari://skinimg/champ/${champion.id}.png`
}

function champIconVisible(champion: UiChampion): boolean {
  const stage = champIconStages.value.get(champion.id) ?? 0
  if (stage === 2) return false
  if (stage === 1) return Boolean(champion.icon)
  return true
}

function onChampIconError(champion: UiChampion): void {
  const stage = champIconStages.value.get(champion.id) ?? 0
  const next: ImageStage = stage === 0 && champion.icon ? 1 : 2
  if (next === stage) return
  const map = new Map(champIconStages.value)
  map.set(champion.id, next)
  champIconStages.value = map
}

// ---------- 残留清理 ----------

const cleanScan = ref<CleanScanResult | null>(null)
const cleanResult = ref<CleanExecuteResult | null>(null)
const cleanBusy = ref(false)
const cleanExecuting = ref(false)
const cleanOptions = ref<CleanExecuteOptions>({
  cleanHijackDlls: true,
  cleanSafeItems: true,
  cleanResetItems: false,
  cleanAceDirs: true
})

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  const rounded = index === 0 || value >= 100 ? Math.round(value) : Math.round(value * 10) / 10
  return `${rounded} ${units[index]}`
}

const cleanCategories = computed<CleanCategory[]>(() => {
  const scan = cleanScan.value
  if (!scan) return []
  const build = (
    key: string,
    option: keyof CleanExecuteOptions,
    label: string,
    hint: string,
    items: CleanScanResult['hijackDlls']
  ): CleanCategory => ({
    key,
    option,
    label,
    hint,
    count: items.length,
    size: items.reduce((sum, item) => sum + (item.size || 0), 0),
    preview: items.slice(0, 3).map((item) => item.label).join('、')
  })
  return [
    build('hijack', 'cleanHijackDlls', t('skinSwap.clean.hijack'), '', scan.hijackDlls),
    build('safe', 'cleanSafeItems', t('skinSwap.clean.safe'), '', scan.safeItems),
    build('reset', 'cleanResetItems', t('skinSwap.clean.reset'), t('skinSwap.clean.resetHint'), scan.resetItems),
    build('ace', 'cleanAceDirs', t('skinSwap.clean.ace'), '', scan.aceDirs)
  ]
})

async function onCleanScan(): Promise<void> {
  cleanBusy.value = true
  try {
    cleanScan.value = await skinSwap.scanClean()
    cleanResult.value = null
  } catch {
    cleanScan.value = null
    message.warning(t('skinSwap.clean.scanFailed'))
  }
}

async function onCleanExecute(): Promise<void> {
  if (!cleanScan.value) return
  cleanExecuting.value = true
  try {
    cleanResult.value = await skinSwap.executeClean({ ...cleanOptions.value })
  } catch {
    message.warning(t('skinSwap.clean.executeFailed'))
  } finally {
    cleanExecuting.value = false
  }
}

// ---------- 其余交互 ----------

function roleLabel(role: SkinRoleOption): string {
  const key = `skinSwap.roles.${role.key}`
  const translated = t(key)
  return translated === key ? role.label : translated
}

function sourceTypeLabel(type: SkinSource['type']): string {
  if (type === 'configured') return t('skinSwap.source.typeConfigured')
  if (type === 'common') return t('skinSwap.source.typeCommon')
  return t('skinSwap.source.typeScanned')
}

function skinLabel(skin: UiSkin): string {
  return skin.nameZh || skin.name
}

function isApplied(skinId: number): boolean {
  return state.value.appliedSkinId === skinId
}

function isGroupApplied(group: SkinGroup): boolean {
  const applied = state.value.appliedSkinId
  if (!applied) return false
  return group.main.id === applied || group.chromas.some((skin) => skin.id === applied)
}

function gridCardClass(group: SkinGroup): Record<string, boolean> {
  const current = currentSkin.value
  const currentId = current
    ? String(current.chroma ? current.baseSkinId ?? current.id : current.id)
    : ''
  const deploying = deployingSkinId.value
  return {
    'is-active': currentId === String(group.main.id),
    'is-applied': isGroupApplied(group),
    'is-miss': !group.main.hit,
    'is-deploying': Boolean(deploying) &&
      (group.main.id === deploying || group.chromas.some((skin) => skin.id === deploying))
  }
}

function toggleChromaExpand(skinId: number): void {
  const key = String(skinId)
  const next = new Set(expandedGroups.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  expandedGroups.value = next
}

function toggleRole(key: string): void {
  selectedRoles.value = selectedRoles.value.includes(key)
    ? selectedRoles.value.filter((role) => role !== key)
    : [...selectedRoles.value, key]
}

async function refreshAll(includeChampions = false): Promise<void> {
  refreshing.value = true
  try {
    const [nextState, nextLogs, nextStats] = await Promise.all([
      skinSwap.getState(),
      skinSwap.getLogs(),
      skinSwap.getStats().catch(() => stats.value)
    ])
    state.value = nextState
    logs.value = nextLogs
    stats.value = nextStats
    if (includeChampions) await loadChampions()
  } catch {
    message.warning(t('skinSwap.loadFailed'))
  } finally {
    refreshing.value = false
  }
}

async function loadChampions(): Promise<void> {
  loadingChampions.value = true
  try {
    champions.value = await skinSwap.getChampions()
  } catch {
    champions.value = []
    message.warning(t('skinSwap.loadFailed'))
  }
  try {
    roles.value = await skinSwap.getRoles()
  } catch {
    roles.value = []
  }
  if (!roles.value.length) {
    const known = new Map<string, string>()
    champions.value.forEach((champion) => {
      champion.roles.forEach((role) => known.set(role, role))
    })
    roles.value = known.size
      ? Array.from(known, ([key, label]) => ({ key, label }))
      : defaultSkinRoles()
  }
  loadingChampions.value = false
}

async function loadSkins(championId: number): Promise<void> {
  const token = ++loadToken
  if (!championId) {
    skins.value = []
    return
  }
  loadingSkins.value = true
  skins.value = []
  try {
    const result = await skinSwap.getSkins(championId)
    if (token !== loadToken) return
    skins.value = result
  } catch {
    if (token === loadToken) message.warning(t('skinSwap.loadFailed'))
  } finally {
    if (token === loadToken) loadingSkins.value = false
  }
}

function selectChampion(id: number): void {
  if (selectedChampionId.value === id) return
  selectedChampionId.value = id
  skinQuery.value = ''
  skinFilter.value = 'all'
  expandedGroups.value = new Set()
  void loadSkins(id)
  void nextTick(() => {
    if (gridRef.value) gridRef.value.scrollTop = 0
  })
}

async function applySkin(skinId: number): Promise<void> {
  if (!skinId) return
  if (busy.value) {
    message.info(`${t('skinSwap.busyHint')}：${t('skinSwap.busyHintSub')}`)
    return
  }
  busy.value = true
  deployingSkinId.value = skinId
  previewSkinId.value = skinId
  message.info(`${t('skinSwap.applyToast')}：${t('skinSwap.applyToastHint')}`)
  try {
    const result = await skinSwap.applySkin(skinId)
    if (result.ok) message.success(result.message || t('skinSwap.applySuccess'))
    else message.warning(result.message || t('skinSwap.applyFailed'))
  } catch {
    message.error(t('skinSwap.applyFailed'))
  } finally {
    busy.value = false
    deployingSkinId.value = null
    await refreshAll()
  }
}

function pickSkin(skinId: number, forceApply = false): void {
  if (!skinId) return
  const changed = previewSkinId.value !== skinId
  previewSkinId.value = skinId
  if (forceApply || (changed && autoApply.value)) void applySkin(skinId)
}

function stepPreview(step: number): void {
  const visible = visibleGroups.value
  if (!visible.length) return
  const current = currentGroup.value
  const currentId = current ? Number(current.main.id) : 0
  let index = visible.findIndex((group) => Number(group.main.id) === currentId)
  if (index < 0) index = 0
  const next = visible[(index + step + visible.length) % visible.length]
  if (next) {
    pickSkin(Number(next.main.id))
    void nextTick(() => {
      gridRef.value
        ?.querySelector('.sk-grid-card.is-applied, .sk-grid-card.is-active')
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }
}

function onAutoApplyChange(value: boolean): void {
  autoApply.value = value
  try {
    localStorage.setItem(AUTO_APPLY_KEY, value ? '1' : '0')
  } catch {
    // 隐私模式下 localStorage 可能不可用，忽略即可
  }
}

async function onAutoFallback(value: boolean): Promise<void> {
  try {
    state.value = await skinSwap.setAutoFallback(value)
  } catch {
    message.warning(t('skinSwap.unsupported'))
  }
}

async function onWatchToggle(): Promise<void> {
  try {
    state.value = await skinSwap.watchToggle(!state.value.watchEnabled)
  } catch {
    message.warning(t('skinSwap.unsupported'))
  }
}

async function onOverlayToggle(): Promise<void> {
  try {
    state.value = await skinSwap.setOverlayEnabled(!state.value.overlayEnabled)
  } catch {
    message.warning(t('skinSwap.unsupported'))
  }
}

async function onUnapply(): Promise<void> {
  busy.value = true
  try {
    const result = await skinSwap.unapply()
    if (result.ok) message.success(result.message || t('skinSwap.unapplySuccess'))
    else message.warning(result.message || t('skinSwap.unapplyFailed'))
  } catch {
    message.error(t('skinSwap.unapplyFailed'))
  } finally {
    busy.value = false
    await refreshAll()
  }
}

async function onClearLog(): Promise<void> {
  try {
    await skinSwap.clearLog()
    logs.value = []
  } catch {
    message.warning(t('skinSwap.unsupported'))
  }
}

async function loadDiscover(deep = false): Promise<void> {
  discoverBusy.value = true
  try {
    discover.value = await skinSwap.discover(deep)
    if (!selectedRoot.value) {
      selectedRoot.value = discover.value.best || discover.value.sources.find((source) => source.valid)?.root || ''
    }
  } catch {
    discover.value = normalizeDiscover(null)
  } finally {
    discoverBusy.value = false
  }
}

async function onUseSelectedRoot(): Promise<void> {
  const root = selectedRoot.value.trim()
  if (!root) return
  try {
    await skinSwap.setRoots([root])
    await refreshAll()
    await loadDiscover()
  } catch {
    message.warning(t('skinSwap.unsupported'))
  }
}

async function onUseZip(path: string): Promise<void> {
  if (!path) return
  try {
    await skinSwap.useZip(path)
    await refreshAll()
    await loadDiscover()
  } catch {
    message.warning(t('skinSwap.unsupported'))
  }
}

async function onNetworkEnabled(enabled: boolean): Promise<void> {
  const network = { ...state.value.network, enabled }
  state.value = { ...state.value, network }
  try {
    state.value = await skinSwap.setNetwork(network)
  } catch {
    message.warning(t('skinSwap.unsupported'))
  }
}

async function onPreferredLine(preferred: string): Promise<void> {
  if (state.value.network.preferred === preferred) return
  const network = { ...state.value.network, preferred }
  state.value = { ...state.value, network }
  try {
    state.value = await skinSwap.setNetwork(network)
  } catch {
    message.warning(t('skinSwap.unsupported'))
  }
}

async function onSaveManual(): Promise<void> {
  const root = manualPath.value.trim()
  if (!root) return
  try {
    await skinSwap.setRoots([root])
    selectedRoot.value = root
    await refreshAll()
    await loadDiscover()
  } catch {
    message.warning(t('skinSwap.unsupported'))
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element || !element.tagName) return false
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) || element.isContentEditable
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    championQuery.value = ''
    skinQuery.value = ''
    return
  }
  if (isTypingTarget(event.target)) return
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    stepPreview(-1)
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    stepPreview(1)
  }
}

watch(skins, (list) => {
  if (!list.length) {
    previewSkinId.value = 0
    return
  }
  const applied = state.value.appliedSkinId
  previewSkinId.value = applied && list.some((skin) => skin.id === applied)
    ? applied
    : Number(list[0].id)
})

watch(() => state.value.watchChampionId, (id, previous) => {
  if (!id || id === previous) return
  const champion = champions.value.find((item) => item.id === id)
  championQuery.value = ''
  selectedRoles.value = []
  skinFilter.value = 'all'
  if (selectedChampionId.value !== id) {
    selectedChampionId.value = id
    void loadSkins(id)
  }
  message.info(`${t('skinSwap.championFollowed', { name: champion?.name || String(id) })}：${t('skinSwap.championFollowedHint')}`)
})

onMounted(() => {
  void refreshAll(true)
  void loadDiscover()
  window.addEventListener('keydown', onKeydown)
  pollTimer = setInterval(() => { void refreshAll() }, 8000)
})

onActivated(() => {
  void refreshAll(true)
  void loadDiscover()
})

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.skin-swap-page {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.skin-swap-page__scroll {
  box-sizing: border-box;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  padding: 16px 18px 28px;
  overflow-y: auto;
  overflow-x: hidden;
}

.sk-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex: none;
}

.sk-header__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.sk-header__subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-color-3, #888);
}

.sk-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}

.sk-hints {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: none;
}

.sk-hint {
  padding: 5px 10px;
  border: 1px solid rgba(250, 173, 20, 0.35);
  border-radius: 6px;
  background: rgba(250, 173, 20, 0.1);
  color: #faad14;
  font-size: 12px;
  line-height: 1.5;
}

.sk-status-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex: none;
}

.sk-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.1));
  border-radius: 999px;
  background: var(--bg-color-2, rgba(255, 255, 255, 0.03));
  font-size: 12px;
  color: var(--text-color-2, #aaa);
}

.sk-chip b {
  color: var(--text-color-1, #eee);
}

.sk-chip__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #888;
}

.sk-chip.is-on .sk-chip__dot {
  background: #52c41a;
  box-shadow: 0 0 6px rgba(82, 196, 26, 0.6);
}

.sk-layout {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  flex: none;
  min-height: 0;
}

.sk-bottom {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr);
  gap: 12px;
  align-items: start;
  flex: none;
}

.sk-card {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  min-height: 0;
  padding: 12px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.08));
  border-radius: 10px;
  background: var(--bg-color-2, rgba(255, 255, 255, 0.03));
}

.sk-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex: none;
}

.sk-card__heading {
  min-width: 0;
}

.sk-card__title {
  font-size: 13px;
  font-weight: 600;
}

.sk-card__subtitle {
  margin-top: 3px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-color-3, #888);
}

.sk-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: flex-end;
}

.sk-legend {
  max-width: 260px;
  font-size: 11px;
  line-height: 1.4;
  text-align: right;
  color: var(--text-color-3, #888);
}

.sk-champions-card {
  height: min(660px, 68vh);
  min-height: 440px;
}

.sk-champ-search {
  position: relative;
  flex: 0 0 150px;
}

.sk-search-clear {
  position: absolute;
  top: 2px;
  right: 4px;
  z-index: 2;
  width: 18px;
  height: 22px;
  border: none;
  background: transparent;
  color: var(--text-color-3, #888);
  cursor: pointer;
  line-height: 1;
}

.sk-role-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  flex: none;
}

.sk-champion-list {
  flex: 1;
  min-height: 0;
}

.sk-champ-group {
  padding: 6px 8px 4px;
  font-size: 10px;
  color: var(--text-color-3, #888);
}

.sk-champ {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 5px 7px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.sk-champ:hover {
  background: var(--hover-color, rgba(255, 255, 255, 0.07));
}

.sk-champ.is-active {
  background: rgba(248, 63, 111, 0.16);
  color: #f83f6f;
}

.sk-champ.is-follow .sk-champ__name::after {
  content: '●';
  margin-left: 4px;
  font-size: 8px;
  color: #52c41a;
}

.sk-champ__icon {
  width: 30px;
  height: 30px;
  flex: none;
  border-radius: 4px;
  object-fit: cover;
  background: linear-gradient(110deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.12));
}

.sk-champ__icon--fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-color-3, #888);
  font-size: 13px;
}

.sk-champ__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.sk-champ__name,
.sk-champ__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sk-champ__title {
  font-size: 10px;
  color: var(--text-color-3, #888);
}

.sk-champ__count {
  flex: none;
  font-size: 11px;
  opacity: 0.6;
}

.sk-skins-card {
  height: min(660px, 68vh);
  min-height: 460px;
}

.sk-skins-spin {
  flex: 1;
  min-height: 0;
}

.sk-skins-card :deep(.n-spin-container),
.sk-skins-card :deep(.n-spin-content) {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.sk-hero {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
}

.sk-hero__icon {
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 6px;
  object-fit: cover;
  background: linear-gradient(110deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.12));
}

.sk-hero__icon--fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-color-3, #888);
  font-size: 16px;
}

.sk-hero__name {
  font-size: 14px;
  font-weight: 600;
}

.sk-hero__sub {
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-stage {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: 220px;
  flex: none;
  overflow: hidden;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(248, 63, 111, 0.18), rgba(0, 0, 0, 0.35));
}

.sk-stage__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 图源加载失败/无图时的占位底，替代裂图 */
.sk-stage__img--fallback {
  background:
    radial-gradient(circle at 30% 30%, rgba(0, 0, 0, 0.06) 0 12px, transparent 13px) 0 0 / 48px 48px repeat,
    repeating-linear-gradient(45deg, rgba(0, 0, 0, 0.04) 0 8px, rgba(0, 0, 0, 0.07) 8px 16px),
    var(--n-color-target, #eef2f7);
}

.sk-stage__shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.88) 0%, rgba(0, 0, 0, 0.25) 48%, transparent 100%);
}

.sk-stage__meta {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 14px;
}

.sk-stage__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 700;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.7);
}

.sk-stage__dot {
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 50%;
}

.sk-stage__sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.8);
}

.sk-stage__actions {
  position: absolute;
  right: 14px;
  bottom: 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: 62%;
}

.sk-chroma-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex: none;
}

.sk-chroma-row__label {
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-chroma-swatch {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 25px;
  height: 25px;
  padding: 2px;
  border: 1px solid transparent;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}

.sk-chroma-swatch.is-on {
  border-color: #f83f6f;
}

.sk-chroma-swatch__fill {
  display: block;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: var(--sw, transparent);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.25);
}

.sk-chroma-swatch__fill.is-base {
  background: linear-gradient(135deg, #f83f6f, #6c5ce7);
}

.sk-filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  flex: none;
}

.sk-filter-bar__left,
.sk-filter-bar__right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.sk-filter-bar__count {
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-filter-bar__search {
  width: 150px;
}

/* ---------- 皮肤网格（小鲸鱼视觉方案） ---------- */

.sk-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 10px;
  align-content: start;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 2px 8px;
}

.sk-grid__empty {
  display: flex;
  align-items: center;
  padding: 14px 4px;
  font-size: 12px;
  color: var(--text-color-3, #888);
}

.sk-grid-card {
  position: relative;
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 10px;
  background: var(--bg-color-3, rgba(255, 255, 255, 0.04));
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.sk-grid-card:hover {
  z-index: 1;
  transform: scale(1.03);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
}

.sk-grid-card.is-miss {
  border-color: rgba(250, 173, 20, 0.75);
}

.sk-grid-card.is-active {
  box-shadow: 0 0 0 2px #4098fc;
}

/* 已部署绿 ring 优先于预选中蓝 ring */
.sk-grid-card.is-applied {
  box-shadow: 0 0 0 2px #52c41a;
}

.sk-grid-card.is-deploying {
  opacity: 0.65;
}

.sk-grid-card__media {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  /* 加载占位浅灰渐变，避免白块闪烁 */
  background: linear-gradient(110deg, rgba(255, 255, 255, 0.05) 30%, rgba(255, 255, 255, 0.12) 50%, rgba(255, 255, 255, 0.05) 70%);
}

.sk-grid-card__img {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.sk-grid-card__fallback {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: var(--text-color-3, #888);
  filter: grayscale(1);
}

.sk-grid-card__shade {
  position: absolute;
  inset: 0;
  z-index: 2;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.85) 0%, rgba(0, 0, 0, 0.2) 45%, transparent 70%);
}

.sk-grid-card__name {
  position: absolute;
  right: 8px;
  bottom: 6px;
  left: 8px;
  z-index: 3;
  overflow: hidden;
  font-size: 12px;
  color: #fff;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.7);
}

.sk-grid-card__chroma-badge {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border: none;
  border-radius: 999px;
  background: rgba(108, 92, 231, 0.85);
  color: #fff;
  font-size: 10px;
  line-height: 1.5;
  cursor: pointer;
}

.sk-grid-card__chroma-badge.is-open {
  background: rgba(108, 92, 231, 1);
}

.sk-grid-card__chroma-badge-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: linear-gradient(135deg, #f83f6f, #6c5ce7);
}

.sk-grid-card__dot {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 3;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
}

.sk-grid-card__dot--miss {
  background: #faad14;
}

.sk-grid-card__dot--chroma {
  right: 24px;
}

.sk-grid-card__chromas {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 6px 8px;
}

.sk-grid-card__swatch {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 1px;
  border: 1px solid transparent;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}

.sk-grid-card__swatch.is-on {
  border-color: #f83f6f;
}

.sk-grid-card__swatch-fill {
  display: block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--sw, transparent);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.25);
}

.sk-grid-card__swatch-fill.is-base {
  background: linear-gradient(135deg, #f83f6f, #6c5ce7);
}

.sk-empty {
  padding: 14px 4px;
  text-align: center;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-color-3, #888);
}

.sk-empty--hint {
  text-align: left;
}

.sk-empty-big {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 260px;
  text-align: center;
}

.sk-empty-big__icon {
  font-size: 32px;
  color: #f83f6f;
}

.sk-empty-big__title {
  font-size: 14px;
  font-weight: 600;
}

.sk-empty-big__sub {
  max-width: 420px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-color-3, #888);
}

/* ---------- 来源 / 日志 ---------- */

.sk-line-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex: none;
  font-size: 12px;
}

.sk-line-row__label {
  color: var(--text-color-3, #888);
}

.sk-line-chip {
  padding: 2px 10px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.1));
  border-radius: 999px;
  background: transparent;
  color: var(--text-color-2, #aaa);
  font-size: 11px;
  line-height: 1.6;
  cursor: pointer;
}

.sk-line-chip.is-on {
  border-color: #4098fc;
  background: rgba(64, 152, 252, 0.12);
  color: #4098fc;
}

.sk-line-chip:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.sk-line-row__order {
  overflow: hidden;
  max-width: 220px;
  font-size: 10px;
  color: var(--text-color-3, #888);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sk-line-row__net {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-source-current {
  flex: none;
  font-size: 12px;
}

.sk-source-current.is-ok {
  color: #52c41a;
}

.sk-source-current.is-miss {
  color: #faad14;
}

.sk-source-stats {
  flex: none;
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-source-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sk-source-list__group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}

.sk-source__path {
  display: inline-block;
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}

.sk-source__hit {
  margin-left: 8px;
  font-size: 11px;
}

.sk-source__hit.is-ok {
  color: #52c41a;
}

.sk-source__hit.is-miss {
  color: #faad14;
}

.sk-source__type {
  margin-left: 8px;
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-source-actions,
.sk-manual-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sk-manual-row .n-input {
  flex: 1;
  min-width: 0;
}

.sk-zip-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(250, 173, 20, 0.08);
  font-size: 11px;
  line-height: 1.5;
}

.sk-log-card {
  min-height: 0;
}

.sk-log {
  box-sizing: border-box;
  height: 180px;
  margin: 0;
  padding: 8px 10px;
  border-radius: 6px;
  overflow-y: auto;
  background: var(--bg-color, #1b1c22);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
  color: var(--text-color-2, #aaa);
}

/* ---------- 残留清理 ---------- */

.sk-clean-card__warn {
  color: #ff7d75;
}

.sk-clean-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 8px;
}

.sk-clean-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.08));
  border-radius: 8px;
  font-size: 12px;
}

.sk-clean-group b {
  color: var(--text-color-1, #eee);
}

.sk-clean-group__meta {
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-clean-group__hint {
  font-size: 10px;
  color: #faad14;
}

.sk-clean-group__preview {
  overflow: hidden;
  font-size: 10px;
  color: var(--text-color-3, #888);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sk-clean-result {
  padding: 8px 10px;
  border: 1px solid rgba(82, 196, 26, 0.35);
  border-radius: 8px;
  background: rgba(82, 196, 26, 0.08);
  font-size: 12px;
  line-height: 1.6;
}

.sk-clean-result__main {
  color: #52c41a;
}

.sk-clean-result__failed {
  margin-top: 4px;
  color: #faad14;
  font-size: 11px;
  word-break: break-all;
}

@media (max-width: 1000px) {
  .sk-layout,
  .sk-bottom {
    grid-template-columns: minmax(0, 1fr);
  }

  .sk-champions-card {
    height: 340px;
    min-height: 340px;
  }

  .sk-stage__actions {
    position: static;
    max-width: none;
    justify-content: flex-start;
    margin-top: 8px;
  }

  .sk-stage__meta {
    bottom: 48px;
  }
}
</style>
