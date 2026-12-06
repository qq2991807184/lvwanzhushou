<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useTranslation } from 'i18next-vue'
import { NButton, NSpin, useMessage } from 'naive-ui'

import {
  HKS_SUPPORTED_GAME_MODES,
  HKS_SUPPORTED_QUEUE_IDS,
  HKS_TIER_COLORS
} from '@shared/shards/hks'

import { useInstance } from '@renderer-shared/shards'
import { HksRenderer } from '@renderer-shared/shards/hks'
import { useHksStore } from '@renderer-shared/shards/hks/store'
import { useLeagueClientStore } from '@renderer-shared/shards/league-client/store'

interface TierRow {
  championId: number
  name: string
  tier: string
  winRate: number
  official: boolean
  officialDesc: string
  officialTips: string
  bench: boolean
}

const { t } = useTranslation()
const message = useMessage()

const lcs = useLeagueClientStore()
const hks = useHksStore()
const hksRenderer = useInstance(HksRenderer)

const showTips = ref(false)

onMounted(() => {
  hksRenderer.ensureTierMap()
})

const session = computed(() => lcs.champSelect.session)

const supportedMode = computed(() => {
  const s = session.value
  if (!s) return false
  // LCU 选人会话实际带 map.gameMode（类型未声明，运行时存在）
  const csMode = String((s as any).map?.gameMode ?? '').toUpperCase()
  const csQueue = s.queueId ?? 0
  if (HKS_SUPPORTED_GAME_MODES.includes(csMode) || HKS_SUPPORTED_QUEUE_IDS.includes(csQueue)) {
    return true
  }
  // 回退 gameflow 会话（与原版 _is_hks_supported_champ_select_mode 一致）
  const gf = lcs.gameflow.session
  if (!gf) return false
  const gfMode = String(gf.map?.gameMode ?? gf.gameData?.queue?.gameMode ?? '').toUpperCase()
  const gfQueue = Number(gf.gameData?.queue?.id ?? 0)
  return HKS_SUPPORTED_GAME_MODES.includes(gfMode) || HKS_SUPPORTED_QUEUE_IDS.includes(gfQueue)
})

function makeRow(championId: number, bench: boolean): TierRow {
  const entry = hks.tierMap[championId]
  return {
    championId,
    name: entry?.name ?? String(championId),
    tier: entry?.tier ?? '?',
    winRate: entry?.winRate ?? 0,
    official: entry?.official ?? false,
    officialDesc: entry?.officialDesc ?? '',
    officialTips: entry?.officialTips ?? '',
    bench
  }
}

const teamRows = computed<TierRow[]>(() => {
  const s = session.value
  if (!s) return []
  const rows: TierRow[] = []
  const seen = new Set<number>()

  for (const cell of s.myTeam ?? []) {
    const cid = cell.championId
    if (!cid || seen.has(cid)) continue
    seen.add(cid)
    rows.push(makeRow(cid, false))
  }
  // 预选意向也显示（championPickIntent 非 0 时）
  for (const cell of s.myTeam ?? []) {
    const intent = cell.championPickIntent
    if (!intent || seen.has(intent)) continue
    seen.add(intent)
    rows.push(makeRow(intent, false))
  }
  for (const b of s.benchChampions ?? []) {
    if (seen.has(b.championId)) continue
    seen.add(b.championId)
    rows.push(makeRow(b.championId, true))
  }
  return rows
})

const visibleRows = computed(() => teamRows.value.filter((r) => r.tier !== '?'))
const tipRows = computed(() => visibleRows.value.filter((r) => r.officialDesc))

watch(
  () => session.value?.timer?.phase,
  () => {
    hksRenderer.ensureTierMap()
  }
)

async function onSync() {
  await hksRenderer.syncCloudData()
  const last = hks.lastSync
  if (last?.savedAt) {
    message.success(last.message)
  } else if (last?.message) {
    message.warning(last.message)
  }
}
</script>

<template>
  <div v-if="session && supportedMode" class="hks-tier-panel">
    <div class="hks-tier-header">
      <span class="hks-tier-title">{{ t('activity.hks.title') }}</span>
      <div class="hks-tier-actions">
        <NButton
          v-if="tipRows.length"
          size="tiny"
          quaternary
          @click="showTips = !showTips"
        >
          {{ t('activity.hks.officialBuilds') }}
        </NButton>
        <NButton size="tiny" quaternary :loading="hks.syncing" @click="onSync">
          {{ t('activity.hks.sync') }}
        </NButton>
      </div>
    </div>

    <NSpin :show="!hks.tierMapLoaded" size="small">
      <div class="hks-tier-list">
        <div
          v-for="row in visibleRows"
          :key="`${row.championId}-${row.bench}`"
          class="hks-tier-row"
        >
          <span
            class="hks-tier-badge"
            :style="{ background: HKS_TIER_COLORS[row.tier] ?? 'rgba(150, 160, 170, 0.82)' }"
          >
            {{ row.tier }}
          </span>
          <span class="hks-tier-name">{{ row.name }}</span>
          <span class="hks-tier-wr">{{ row.winRate.toFixed(1) }}%</span>
          <span v-if="row.bench" class="hks-tier-bench-tag">
            {{ t('activity.hks.bench') }}
          </span>
        </div>
        <div v-if="!visibleRows.length" class="hks-tier-empty">
          {{ t('activity.hks.empty') }}
        </div>
      </div>
    </NSpin>

    <div v-if="showTips" class="hks-tip-list">
      <div v-for="row in tipRows" :key="row.championId" class="hks-tip-row">
        <div class="hks-tip-name">
          <span
            class="hks-tier-badge"
            :style="{ background: HKS_TIER_COLORS[row.tier] ?? 'rgba(150, 160, 170, 0.82)' }"
          >
            {{ row.tier }}
          </span>
          {{ row.name }}
        </div>
        <div class="hks-tip-desc">{{ row.officialDesc }}</div>
        <div v-if="row.officialTips" class="hks-tip-tips">{{ row.officialTips }}</div>
      </div>
    </div>

    <div v-if="hks.lastSync?.savedAt" class="hks-tier-sync-info">
      {{ t('activity.hks.lastSync', { time: hks.lastSync.savedAt }) }}
    </div>
  </div>
</template>

<style scoped>
.hks-tier-panel {
  padding: 8px 10px;
  font-size: 13px;
}

.hks-tier-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.hks-tier-title {
  font-weight: 600;
}

.hks-tier-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.hks-tier-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.hks-tier-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hks-tier-badge {
  display: inline-flex;
  min-width: 34px;
  justify-content: center;
  padding: 1px 6px;
  border-radius: 4px;
  color: #0e1016;
  font-weight: 700;
  font-size: 12px;
}

.hks-tier-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hks-tier-wr {
  color: var(--text-color-2, #888);
  font-variant-numeric: tabular-nums;
}

.hks-tier-bench-tag {
  color: var(--text-color-3, #999);
  font-size: 11px;
}

.hks-tier-empty {
  color: var(--text-color-3, #999);
  text-align: center;
  padding: 6px 0;
}

.hks-tip-list {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hks-tip-row {
  padding: 4px 0;
}

.hks-tip-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}

.hks-tip-desc {
  color: var(--text-color-2, #666);
  margin-top: 2px;
}

.hks-tip-tips {
  color: var(--text-color-3, #999);
  margin-top: 2px;
  font-size: 12px;
}

.hks-tier-sync-info {
  margin-top: 6px;
  color: var(--text-color-3, #999);
  font-size: 11px;
}
</style>
