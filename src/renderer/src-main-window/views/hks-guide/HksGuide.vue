<template>
  <div class="hks-guide">
    <NTabs v-model:value="activeTab" type="line" animated>
      <NTabPane name="heroes" :tab="t('hksGuide.heroTab')">
        <div class="hks-guide__layout">
          <div class="hks-guide__hero-list">
            <NInput
              v-model:value="heroSearch"
              size="small"
              clearable
              :placeholder="t('hksGuide.searchPlaceholder')"
            />
            <div class="hks-guide__grid">
              <div
                v-for="hero in filteredHeroes"
                :key="hero.championId"
                class="hks-guide__hero-card"
                :class="{ 'hks-guide__hero-card--active': hero.name === selectedHeroName }"
                @click="selectHero(hero)"
              >
                <img
                  class="hks-guide__hero-icon"
                  :src="`https://game.gtimg.cn/images/lol/act/img/champion/${hero.alias}.png`"
                  loading="lazy"
                  @error="($event.target as HTMLImageElement).style.visibility = 'hidden'"
                />
                <div class="hks-guide__hero-meta">
                  <span class="hks-guide__hero-name">{{ hero.name }}</span>
                  <span
                    v-if="tierOf(hero.championId)"
                    class="hks-guide__tier-badge"
                    :style="{ background: HKS_TIER_COLORS[tierOf(hero.championId)!] }"
                  >
                    {{ tierOf(hero.championId) }}
                  </span>
                </div>
              </div>
              <div v-if="!filteredHeroes.length" class="hks-guide__empty">
                {{ t('hksGuide.noHero') }}
              </div>
            </div>
          </div>

          <div class="hks-guide__detail">
            <HeroGuideDetail
              v-if="selectedHeroName"
              :hero-name="selectedHeroName"
              :hero-alias="selectedHeroAlias"
              :guide="selectedGuide"
              :bundle="bundle"
              :loading="guideLoading"
              @jump-augment="handleJumpAugment"
            />
            <NEmpty
              v-else
              :description="t('hksGuide.pickHero')"
              style="margin-top: 120px"
            />
          </div>
        </div>
      </NTabPane>

      <NTabPane name="augments" :tab="t('hksGuide.augmentTab')">
        <AugmentsTab
          ref="augmentsTabRef"
          :bundle="bundle"
          :bundle-loading="bundleLoading"
        />
      </NTabPane>
    </NTabs>
  </div>
</template>

<script setup lang="ts">
import { useInstance } from '@renderer-shared/shards'
import { HksRenderer } from '@renderer-shared/shards/hks'
import { useHksStore } from '@renderer-shared/shards/hks/store'
import { HKS_TIER_COLORS } from '@shared/shards/hks'
import { NEmpty, NInput, NTabPane, NTabs } from 'naive-ui'
import { computed, onMounted, ref } from 'vue'
import { useTranslation } from 'i18next-vue'

import AugmentsTab from './AugmentsTab.vue'
import HeroGuideDetail from './HeroGuideDetail.vue'

interface HeroListItem {
  championId: number
  name: string
  alias: string
}

const TIER_WEIGHT: Record<string, number> = { SSS: 5, SS: 4, S: 3, A: 2, B: 1, C: 0, '?': -1 }

const { t } = useTranslation()
const hksRenderer = useInstance(HksRenderer)
const hks = useHksStore()

const activeTab = ref<'heroes' | 'augments'>('heroes')
const heroSearch = ref('')
const heroList = ref<HeroListItem[]>([])
const selectedHeroName = ref<string | null>(null)
const selectedHeroAlias = ref('')
const guideLoading = ref(false)
const guideCache = ref<Record<string, any>>({})
const bundle = ref<any>(null)
const bundleLoading = ref(false)
const augmentsTabRef = ref<InstanceType<typeof AugmentsTab> | null>(null)

const tierOf = (championId: number) => hks.tierMap[championId]?.tier

const filteredHeroes = computed(() => {
  const kw = heroSearch.value.trim().toLowerCase()
  const list = kw
    ? heroList.value.filter(
        (h) =>
          h.name.toLowerCase().includes(kw) ||
          h.alias.toLowerCase().includes(kw) ||
          (h as any).title?.toLowerCase?.().includes?.(kw)
      )
    : heroList.value

  // 按档位权重降序排列，无档位的排后面
  return [...list].sort((a, b) => {
    const wa = TIER_WEIGHT[tierOf(a.championId) ?? '?'] ?? -1
    const wb = TIER_WEIGHT[tierOf(b.championId) ?? '?'] ?? -1
    if (wa !== wb) return wb - wa
    return a.name.localeCompare(b.name, 'zh-CN')
  })
})

const selectedGuide = computed(() =>
  selectedHeroName.value ? guideCache.value[selectedHeroName.value] ?? null : null
)

const selectHero = async (hero: HeroListItem) => {
  selectedHeroName.value = hero.name
  selectedHeroAlias.value = hero.alias
  if (guideCache.value[hero.name]) return
  guideLoading.value = true
  try {
    guideCache.value[hero.name] = await hksRenderer.getHeroGuide(hero.name)
  } catch (e) {
    console.warn('[hks-guide] 英雄攻略拉取失败', e)
    guideCache.value[hero.name] = null
  } finally {
    guideLoading.value = false
  }
}

const handleJumpAugment = async (augmentName: string) => {
  activeTab.value = 'augments'
  await ensureBundle()
  await augmentsTabRef.value?.focusAugment(augmentName)
}

const ensureBundle = async () => {
  if (bundle.value || bundleLoading.value) return
  bundleLoading.value = true
  try {
    bundle.value = await hksRenderer.getAugmentsBundle()
  } catch (e) {
    console.warn('[hks-guide] 海克斯数据拉取失败', e)
  } finally {
    bundleLoading.value = false
  }
}

onMounted(async () => {
  void hksRenderer.ensureTierMap()
  try {
    heroList.value = await hksRenderer.getHeroList()
  } catch (e) {
    console.warn('[hks-guide] 英雄清单拉取失败', e)
  }
  // 预加载海克斯整包（图鉴 tab 与英雄详情的海克斯名都用得到）
  void ensureBundle()
})
</script>

<style lang="less" scoped>
.hks-guide {
  height: 100%;
  overflow: hidden;

  :deep(.n-tabs-pane-wrapper) {
    height: 100%;
  }

  :deep(.n-tab-pane) {
    height: 100%;
    padding-top: 8px;
  }
}

.hks-guide__layout {
  display: flex;
  gap: 12px;
  height: 100%;
}

.hks-guide__hero-list {
  width: 340px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hks-guide__grid {
  flex: 1;
  overflow-y: auto;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
  align-content: start;
  padding-right: 2px;
}

.hks-guide__hero-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  cursor: pointer;
  border: 1px solid transparent;
  transition: background 0.15s;

  &:hover {
    background: var(--n-color-embedded, rgba(128, 128, 128, 0.12));
  }

  &--active {
    border-color: var(--lvwan-accent, #18a058);
    background: rgba(24, 160, 88, 0.1);
  }
}

.hks-guide__hero-icon {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}

.hks-guide__hero-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.hks-guide__hero-name {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hks-guide__tier-badge {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  padding: 1px 6px;
  border-radius: 4px;
}

.hks-guide__empty {
  grid-column: 1 / -1;
  text-align: center;
  padding: 24px;
  opacity: 0.6;
}

.hks-guide__detail {
  flex: 1;
  overflow-y: auto;
  min-width: 0;
}
</style>
