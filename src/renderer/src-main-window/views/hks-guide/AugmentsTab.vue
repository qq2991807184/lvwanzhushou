<template>
  <div class="augments-tab">
    <div class="augments-tab__toolbar">
      <NInput
        v-model:value="search"
        size="small"
        clearable
        :placeholder="t('hksGuide.augmentSearch')"
        style="width: 220px"
      />
      <NSelect
        v-model:value="rarityFilter"
        size="small"
        style="width: 140px"
        :options="rarityOptions"
      />
      <span class="augments-tab__count">
        {{ filteredAugments.length }} / {{ augments.length }}
      </span>
    </div>

    <NSpin :show="bundleLoading">
      <div class="augments-tab__grid">
        <div
          v-for="a in filteredAugments"
          :key="a.name"
          :ref="(el) => setCardRef(a.name, el as HTMLElement)"
          class="augments-tab__card"
          @click="openDetail(a)"
        >
          <img v-if="a.icon" class="augments-tab__icon" :src="a.icon" loading="lazy" />
          <div class="augments-tab__meta">
            <div class="augments-tab__name">
              {{ a.name }}
              <span class="augments-tab__rarity" :style="{ color: rarityColor(a.rarity) }">
                {{ rarityLabel(a.rarity) }}
              </span>
            </div>
            <div v-if="a.winRate" class="augments-tab__wr">胜率 {{ a.winRate }}%</div>
          </div>
        </div>
        <div v-if="!filteredAugments.length" class="augments-tab__empty">
          {{ t('hksGuide.noAugment') }}
        </div>
      </div>
    </NSpin>

    <NModal v-model:show="detailShow" preset="card" :title="detailName" style="max-width: 620px">
      <div v-if="detailAugment" class="augments-tab__detail">
        <div class="augments-tab__detail-head">
          <img v-if="detailAugment.icon" class="augments-tab__detail-icon" :src="detailAugment.icon" />
          <div>
            <div class="augments-tab__detail-name">
              <span :style="{ color: rarityColor(detailAugment.rarity) }">
                {{ rarityLabel(detailAugment.rarity) }}
              </span>
              {{ detailName }}
              <span v-if="detailAugment.winRate" style="opacity: 0.7; font-size: 12px">
                胜率 {{ detailAugment.winRate }}%
              </span>
            </div>
            <div class="augments-tab__detail-desc" v-html="detailAugment.description"></div>
          </div>
        </div>

        <!-- 推荐英雄 -->
        <template v-if="detailHeroes.length">
          <div class="augments-tab__section-title">{{ t('hksGuide.recommendHeroes') }}</div>
          <div class="augments-tab__hero-row">
            <span
              v-for="(h, i) in detailHeroes"
              :key="i"
              class="augments-tab__hero-chip"
              :style="{ borderColor: levelColor(h.level) }"
            >
              {{ h.name }}
              <span class="augments-tab__hero-level" :style="{ background: levelColor(h.level) }">
                {{ h.level }}
              </span>
              <span v-if="h.hot" class="augments-tab__hot">{{ t('hksGuide.hot') }}</span>
            </span>
          </div>
        </template>

        <!-- 版本改动 -->
        <template v-if="detailAugment.changes?.length">
          <div class="augments-tab__section-title">{{ t('hksGuide.versionChanges') }}</div>
          <div v-for="(c, i) in detailAugment.changes" :key="i" class="augments-tab__change">
            <span class="augments-tab__change-version">{{ c.version }}</span>
            <span v-html="c.changesHtml"></span>
          </div>
        </template>
      </div>
    </NModal>
  </div>
</template>

<script setup lang="ts">
import { NInput, NModal, NSelect, NSpin } from 'naive-ui'
import { computed, ref } from 'vue'
import { useTranslation } from 'i18next-vue'

interface AugmentInfo {
  name: string
  description: string
  icon: string
  rarity: string
  winRate?: number
  changes?: { version: string; changesHtml: string }[]
}

const props = defineProps<{
  bundle: any | null
  bundleLoading: boolean
}>()

const { t } = useTranslation()

const search = ref('')
const rarityFilter = ref<string>('all')
const detailShow = ref(false)
const detailName = ref('')

const RARITY_MAP: Record<string, { label: string; color: string }> = {
  prismatic: { label: '棱彩', color: '#c671ff' },
  gold: { label: '黄金', color: '#e0a52e' },
  silver: { label: '白银', color: '#98a2ad' }
}

const LEVEL_COLORS: Record<string, string> = {
  S: '#e6b422',
  A: '#18a058',
  B: '#4098fc',
  C: '#98a2ad'
}

const rarityColor = (r: string) => RARITY_MAP[r]?.color ?? '#98a2ad'
const rarityLabel = (r: string) => RARITY_MAP[r]?.label ?? r
const levelColor = (l: string) => LEVEL_COLORS[l] ?? '#98a2ad'

const rarityOptions = [
  { label: '全部稀有度', value: 'all' },
  { label: '棱彩', value: 'prismatic' },
  { label: '黄金', value: 'gold' },
  { label: '白银', value: 'silver' }
]

const augments = computed<AugmentInfo[]>(() =>
  Object.values(props.bundle?.augments ?? {}) as AugmentInfo[]
)

const detailAugment = computed(() =>
  (props.bundle?.augments ?? {})[detailName.value] ?? null
)

const detailHeroes = computed(() => {
  const rec = props.bundle?.recommendByAugment?.[detailName.value]
  return rec?.recommendHeroes ?? rec?.data?.recommendHeroes ?? []
})

const filteredAugments = computed(() => {
  const kw = search.value.trim().toLowerCase()
  return augments.value.filter((a) => {
    if (rarityFilter.value !== 'all' && a.rarity !== rarityFilter.value) return false
    if (kw && !a.name.toLowerCase().includes(kw)) return false
    return true
  })
})

const openDetail = (a: AugmentInfo) => {
  detailName.value = a.name
  detailShow.value = true
}

// 供英雄详情页「跳转到海克斯」定位
const cardRefs = new Map<string, HTMLElement>()
const setCardRef = (name: string, el: HTMLElement | null) => {
  if (el) cardRefs.set(name, el)
  else cardRefs.delete(name)
}

const focusAugment = async (name: string) => {
  search.value = name
  rarityFilter.value = 'all'
  await new Promise((r) => setTimeout(r, 60))
  cardRefs.get(name)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

defineExpose({ focusAugment })
</script>

<style lang="less" scoped>
.augments-tab__toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.augments-tab__count {
  font-size: 12px;
  opacity: 0.55;
}

.augments-tab__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 6px;
  max-height: calc(100vh - 190px);
  overflow-y: auto;
  align-content: start;
  padding-right: 2px;
}

.augments-tab__card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px;
  border-radius: 8px;
  cursor: pointer;
  border: 1px solid rgba(128, 128, 128, 0.18);

  &:hover {
    background: rgba(128, 128, 128, 0.1);
  }
}

.augments-tab__icon {
  width: 34px;
  height: 34px;
  border-radius: 6px;
  flex-shrink: 0;
}

.augments-tab__meta {
  min-width: 0;
}

.augments-tab__name {
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.augments-tab__rarity {
  font-size: 11px;
  flex-shrink: 0;
}

.augments-tab__wr {
  font-size: 11px;
  opacity: 0.6;
  margin-top: 1px;
}

.augments-tab__empty {
  grid-column: 1 / -1;
  text-align: center;
  padding: 24px;
  opacity: 0.6;
}

.augments-tab__detail-head {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
}

.augments-tab__detail-icon {
  width: 52px;
  height: 52px;
  border-radius: 8px;
  flex-shrink: 0;
}

.augments-tab__detail-name {
  font-size: 15px;
  font-weight: 700;
}

.augments-tab__detail-desc {
  font-size: 12px;
  opacity: 0.85;
  margin-top: 4px;
  line-height: 1.5;
}

.augments-tab__section-title {
  font-size: 13px;
  font-weight: 700;
  margin: 10px 0 6px;
}

.augments-tab__hero-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.augments-tab__hero-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  border: 1px solid rgba(128, 128, 128, 0.3);
  border-radius: 6px;
  padding: 3px 7px;
}

.augments-tab__hero-level {
  color: #fff;
  font-size: 11px;
  padding: 0 5px;
  border-radius: 4px;
}

.augments-tab__hot {
  color: #d03050;
  font-size: 11px;
}

.augments-tab__change {
  font-size: 12px;
  margin-bottom: 4px;
  opacity: 0.85;
}

.augments-tab__change-version {
  font-weight: 700;
  margin-right: 8px;
  color: #4098fc;
}
</style>
