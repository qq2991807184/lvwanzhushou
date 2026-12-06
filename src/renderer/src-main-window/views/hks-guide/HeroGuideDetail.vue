<template>
  <div class="hero-detail">
    <NSpin :show="loading">
      <!-- 头部：英雄名 + 大乱斗 buff -->
      <div class="hero-detail__header">
        <img
          class="hero-detail__icon"
          :src="`https://game.gtimg.cn/images/lol/act/img/champion/${heroAlias}.png`"
        />
        <div>
          <div class="hero-detail__title">{{ heroName }}</div>
          <div v-if="buffText" class="hero-detail__buff">
            {{ t('hksGuide.aramBuff') }}：{{ buffText }}
          </div>
        </div>
        <NTag v-if="!guide" :type="loading ? 'default' : 'warning'" size="small">
          {{ loading ? t('hksGuide.loading') : t('hksGuide.noGuide') }}
        </NTag>
      </div>

      <NTabs v-if="guide" type="segment" size="small">
        <!-- 出装 -->
        <NTabPane name="builds" :tab="t('hksGuide.tabBuilds')">
          <div class="hero-detail__section">
            <template v-for="(b, i) in guide.recommend.builds ?? []" :key="i">
              <div class="hero-detail__build-title">
                {{ b.title || `${t('hksGuide.build')} ${Number(i) + 1}` }}
              </div>
              <ItemRow v-if="b.startItems?.length" :label="t('hksGuide.startItems')">
                <span
                  v-for="(pair, j) in b.startItems"
                  :key="j"
                  style="display: inline-flex; gap: 4px; margin-right: 10px"
                >
                  <ItemIcon
                    v-for="(n, k) in Array.isArray(pair) ? pair : [pair]"
                    :key="k"
                    :item="itemOf(n)"
                  />
                </span>
              </ItemRow>
              <ItemRow v-if="b.complateItems?.length" :label="t('hksGuide.coreItems')">
                <ItemIcon v-for="n in b.complateItems" :key="n" :item="itemOf(n)" />
              </ItemRow>
              <ItemRow v-if="b.shoes?.length" :label="t('hksGuide.shoes')">
                <ItemIcon v-for="n in b.shoes" :key="n" :item="itemOf(n)" />
              </ItemRow>
              <ItemRow v-if="b.otherItems?.length" :label="t('hksGuide.otherItems')">
                <ItemIcon v-for="n in b.otherItems" :key="n" :item="itemOf(n)" />
              </ItemRow>
              <ItemRow v-if="b.forge?.length" :label="t('hksGuide.forge')">
                <span class="hero-detail__forge-tags">
                  <NTag v-for="f in b.forge" :key="f" size="small" :bordered="false">{{ f }}</NTag>
                </span>
              </ItemRow>
              <NDivider v-if="Number(i) < (guide.recommend.builds?.length ?? 0) - 1" style="margin: 8px 0" />
            </template>

            <!-- 高胜率组合 -->
            <template v-if="guide.recommend.highRate?.coreItems?.length">
              <div class="hero-detail__build-title">{{ t('hksGuide.highRate') }}</div>
              <div
                v-for="(combo, i) in guide.recommend.highRate.coreItems"
                :key="i"
                class="hero-detail__combo-row"
              >
                <ItemIcon v-for="n in combo" :key="n" :item="itemOf(n)" />
              </div>
            </template>
          </div>
        </NTabPane>

        <!-- 加点 -->
        <NTabPane name="points" :tab="t('hksGuide.tabPoints')">
          <div class="hero-detail__section">
            <template v-if="guide.recommend.points">
              <div class="hero-detail__priority">
                {{ t('hksGuide.priority') }}：
                <NTag v-for="s in guide.recommend.points.priority" :key="s" size="small" type="info">
                  {{ s }}
                </NTag>
              </div>
              <div class="hero-detail__skill-order">
                <div
                  v-for="(skill, lv) in skillOrderList"
                  :key="lv"
                  class="hero-detail__skill-cell"
                  :class="{ 'hero-detail__skill-cell--r': skill === 'R' }"
                >
                  <span class="hero-detail__skill-lv">{{ lv }}</span>
                  <span class="hero-detail__skill-letter">{{ skill }}</span>
                </div>
              </div>
            </template>
            <NEmpty v-else :description="t('hksGuide.noPoints')" size="small" />
          </div>
        </NTabPane>

        <!-- 海克斯 -->
        <NTabPane name="augments" :tab="t('hksGuide.tabAugments')">
          <div class="hero-detail__section">
            <div class="hero-detail__augment-grid">
              <div
                v-for="(a, i) in guide.recommend.recommendAugments ?? []"
                :key="i"
                class="hero-detail__augment-card"
                @click="$emit('jumpAugment', a.name)"
              >
                <img v-if="augmentOf(a.name)" class="hero-detail__augment-icon" :src="augmentOf(a.name).icon" />
                <div class="hero-detail__augment-meta">
                  <span class="hero-detail__augment-name">{{ a.name }}</span>
                  <span class="hero-detail__augment-badges">
                    <span class="hero-detail__rarity" :style="{ color: rarityColor(a.rarity) }">
                      {{ rarityLabel(a.rarity) }}
                    </span>
                    <span class="hero-detail__level" :style="{ background: levelColor(a.level) }">
                      {{ a.level }}
                    </span>
                    <span v-if="a.hot" class="hero-detail__hot">{{ t('hksGuide.hot') }}</span>
                  </span>
                </div>
              </div>
            </div>

            <template v-if="guide.recommend.augmentsCombinations?.length">
              <div class="hero-detail__build-title">{{ t('hksGuide.augmentCombos') }}</div>
              <div
                v-for="(combo, i) in guide.recommend.augmentsCombinations"
                :key="i"
                class="hero-detail__combo-row"
              >
                <template v-for="(name, j) in combo" :key="j">
                  <span v-if="Number(j) > 0" class="hero-detail__combo-plus">+</span>
                  <NTag size="small" :bordered="false" type="info">{{ name }}</NTag>
                </template>
              </div>
            </template>
          </div>
        </NTabPane>

        <!-- 技能 -->
        <NTabPane name="skills" :tab="t('hksGuide.tabSkills')">
          <div class="hero-detail__section">
            <div v-for="key in ['passive', 'q', 'w', 'e', 'r']" :key="key" class="hero-detail__skill">
              <img v-if="skillOf(key)?.abilityIconPath" class="hero-detail__skill-icon" :src="skillOf(key)?.abilityIconPath" />
              <div class="hero-detail__skill-body">
                <div class="hero-detail__skill-name">
                  {{ skillLabel(key) }} · {{ skillOf(key)?.name }}
                  <span v-if="key !== 'passive' && skillOf(key)?.cooldownupgrade" class="hero-detail__skill-cd">
                    CD：{{ skillOf(key)?.cooldownupgrade }}
                  </span>
                </div>
                <div class="hero-detail__skill-desc">{{ skillOf(key)?.description }}</div>
              </div>
            </div>
          </div>
        </NTabPane>
      </NTabs>
    </NSpin>
  </div>
</template>

<script setup lang="ts">
import { NDivider, NEmpty, NTag, NSpin, NTabPane, NTabs } from 'naive-ui'
import { computed } from 'vue'
import { useTranslation } from 'i18next-vue'

import ItemIcon from './ItemIcon.vue'

const props = defineProps<{
  heroName: string
  heroAlias: string
  guide: any | null
  bundle: any | null
  loading: boolean
}>()

defineEmits<{ jumpAugment: [name: string] }>()

const { t } = useTranslation()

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

const buffText = computed(() => {
  const b = props.guide?.aramBuff
  if (!b) return ''
  return Object.entries(b)
    .map(([k, v]) => `${k} × ${v}`)
    .join('，')
})

const itemsMap = computed(() => props.bundle?.items ?? {})
const itemOf = (name: string) => ({ name, ...(itemsMap.value[name] ?? {}) })

const augmentOf = (name: string) => (props.bundle?.augments ?? {})[name] ?? null

const skillOrderList = computed(() => {
  const order = props.guide?.recommend?.points?.skillOrder
  if (!order) return []
  return Object.keys(order)
    .sort((a, b) => Number(a) - Number(b))
    .map((lv) => order[lv])
})

const skillOf = (key: string) => props.guide?.skills?.[key] ?? null

const SKILL_LABELS: Record<string, string> = {
  passive: '被动',
  q: 'Q',
  w: 'W',
  e: 'E',
  r: 'R'
}
const skillLabel = (key: string) => SKILL_LABELS[key] ?? key
</script>

<style lang="less" scoped>
.hero-detail__header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.hero-detail__icon {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  object-fit: cover;
}

.hero-detail__title {
  font-size: 17px;
  font-weight: 700;
}

.hero-detail__buff {
  font-size: 12px;
  opacity: 0.75;
  margin-top: 2px;
}

.hero-detail__section {
  padding-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hero-detail__build-title {
  font-size: 13px;
  font-weight: 700;
  margin-top: 6px;
}

.hero-detail__combo-row {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.hero-detail__combo-plus {
  opacity: 0.5;
  margin: 0 2px;
}

.hero-detail__forge-tags {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.hero-detail__priority {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

.hero-detail__skill-order {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(38px, 1fr));
  gap: 4px;
}

.hero-detail__skill-cell {
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-radius: 6px;
  text-align: center;
  padding: 4px 0;
  font-size: 13px;
  font-weight: 700;

  &--r {
    color: #e6b422;
  }
}

.hero-detail__skill-lv {
  display: block;
  font-size: 10px;
  opacity: 0.55;
  font-weight: 400;
}

.hero-detail__augment-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 6px;
}

.hero-detail__augment-card {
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

.hero-detail__augment-icon {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  flex-shrink: 0;
}

.hero-detail__augment-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.hero-detail__augment-name {
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hero-detail__augment-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
}

.hero-detail__hot {
  color: #d03050;
}

.hero-detail__skill {
  display: flex;
  gap: 10px;
  padding: 6px 0;
}

.hero-detail__skill-icon {
  width: 40px;
  height: 40px;
  border-radius: 6px;
  flex-shrink: 0;
}

.hero-detail__skill-name {
  font-size: 13px;
  font-weight: 700;
}

.hero-detail__skill-cd {
  font-weight: 400;
  font-size: 11px;
  opacity: 0.65;
  margin-left: 6px;
}

.hero-detail__skill-desc {
  font-size: 12px;
  opacity: 0.8;
  white-space: pre-line;
  margin-top: 2px;
  line-height: 1.5;
}
</style>
