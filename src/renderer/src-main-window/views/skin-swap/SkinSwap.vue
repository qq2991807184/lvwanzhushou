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

      <!-- 三栏浏览区（小鲸鱼布局）：左英雄列表 / 中 16:9 皮肤网格 / 右应用预览 -->
      <div class="skx">
        <aside class="skx__left">
          <div class="skx-left__search">
            <NInput
              v-model:value="championQuery"
              size="small"
              clearable
              :placeholder="t('skinSwap.searchChampionPlaceholder')"
            />
          </div>
          <div v-if="roles.length" class="skx-left__roles">
            <button
              type="button"
              class="skx-role"
              :class="{ 'is-on': !selectedRoles.length }"
              @click="selectedRoles = []"
            >
              {{ t('skinSwap.roles.all') }}
            </button>
            <button
              v-for="role in roles"
              :key="role.key"
              type="button"
              class="skx-role"
              :class="{ 'is-on': selectedRoles.includes(role.key) }"
              :title="role.label"
              @click="toggleRole(role.key)"
            >
              {{ roleLabel(role) }}
            </button>
          </div>
          <NScrollbar class="skx-left__list">
            <div v-if="loadingChampions" class="sk-empty">{{ t('skinSwap.loadingChampions') }}</div>
            <template v-else-if="filteredChampions.length">
              <button
                v-for="champion in orderedChampions"
                :key="champion.id"
                type="button"
                class="skx-champ"
                :class="{ 'is-active': champion.id === selectedChampionId, 'is-follow': champion.id === followChampion }"
                :title="champion.title"
                @click="selectChampion(champion.id)"
              >
                <span v-if="champion.id === followChampion" class="skx-champ__follow"></span>
                <img
                  v-if="champIconVisible(champion)"
                  :key="champIconSrc(champion)"
                  class="skx-champ__icon"
                  :src="champIconSrc(champion)"
                  :alt="champion.name"
                  loading="lazy"
                  @error="onChampIconError(champion)"
                />
                <span v-else class="skx-champ__icon skx-champ__icon--fallback">{{ champion.name.slice(0, 1) }}</span>
                <span class="skx-champ__text">
                  <span class="skx-champ__name">{{ champion.name }}</span>
                  <span class="skx-champ__title">{{ champion.title }}</span>
                </span>
                <span class="skx-champ__count">{{ champion.skinCount }}</span>
              </button>
            </template>
            <div v-else class="sk-empty sk-empty--hint">
              {{ t('skinSwap.noChampion') }}<br />
              {{ t('skinSwap.noChampionHint') }}
            </div>
          </NScrollbar>
        </aside>

        <section class="skx__main">
          <div class="skx-topbar">
            <span class="skx-topbar__label">{{ t('skinSwap.browse.heroLabel') }}</span>
            <template v-if="selectedChampion">
              <b class="skx-topbar__name">{{ selectedChampion.name }}</b>
              <span class="skx-topbar__sub">{{ t('skinSwap.heroSub', { title: selectedChampion.title, count: totalSkinCount }) }}</span>
            </template>
            <span v-else class="skx-topbar__sub">{{ t('skinSwap.browse.noSelection') }}</span>
            <div class="skx-topbar__spacer"></div>
            <NButton size="tiny" quaternary :loading="loadingSkins" :disabled="!selectedChampionId" @click="() => loadSkins(selectedChampionId)">
              {{ t('skinSwap.refresh') }}
            </NButton>
            <!-- py 版功能入口收进顶栏：小鲸鱼风格的功能按钮位 -->
            <NButton size="tiny" quaternary @click="showSource = true">{{ t('skinSwap.source.title') }}</NButton>
            <NButton size="tiny" quaternary @click="openClean">{{ t('skinSwap.clean.title') }}</NButton>
            <NButton size="tiny" quaternary @click="showLogs = true">{{ t('skinSwap.logs') }}</NButton>
          </div>

          <div class="skx-toolbar">
            <div class="skx-toolbar__tabs">
              <button
                v-for="tab in filterTabs"
                :key="tab.key"
                type="button"
                class="skx-tab"
                :class="{ 'is-on': skinFilter === tab.key }"
                @click="skinFilter = tab.key"
              >
                {{ tab.label }} <b>{{ tab.count }}</b>
              </button>
            </div>
            <div class="skx-toolbar__right">
              <span class="skx-toolbar__count">
                {{ t('skinSwap.filter.grouped', { count: groups.length, chromas: chromaCount }) }}
              </span>
              <NInput v-model:value="skinQuery" size="tiny" clearable :placeholder="t('skinSwap.filter.searchSkin')" class="skx-toolbar__search" />
            </div>
          </div>

          <NSpin class="skx-main__spin" :show="loadingSkins" size="small">
            <NScrollbar class="skx-main__scroll">
              <div v-if="!selectedChampion" class="sk-empty-big">
                <div class="sk-empty-big__icon">✦</div>
                <div class="sk-empty-big__title">{{ t('skinSwap.emptyStageTitle') }}</div>
                <div class="sk-empty-big__sub">{{ t('skinSwap.emptyStageSub') }}</div>
              </div>
              <div v-else-if="visibleGroups.length" ref="gridRef" class="skx-grid">
                <div
                  v-for="group in visibleGroups"
                  :key="group.main.id"
                  class="sk-grid-card"
                  :class="gridCardClass(group)"
                  :title="skinLabel(group.main)"
                  @click="pickSkin(group.main.id)"
                  @dblclick.stop="applySkin(group.main.id)"
                >
                  <div class="skx-card__media">
                    <img
                      v-if="skinImgVisible(group.main)"
                      :key="skinImgSrc(group.main)"
                      class="skx-card__img"
                      :src="skinImgSrc(group.main)"
                      :alt="skinLabel(group.main)"
                      loading="lazy"
                      decoding="async"
                      @error="onGridImgError(group.main)"
                    />
                    <span v-else class="skx-card__fallback">{{ t('skinSwap.noPreview') }}</span>
                    <div class="skx-card__shade"></div>
                    <button
                      v-if="group.chromas.length"
                      type="button"
                      class="skx-card__chroma-badge"
                      :class="{ 'is-open': expandedGroups.has(String(group.main.id)) }"
                      :title="t('skinSwap.grid.chromaBadge', { count: group.chromas.length })"
                      @click.stop="toggleChromaExpand(group.main.id)"
                      @dblclick.stop
                    >
                      <span class="skx-card__chroma-badge-dot"></span>+{{ group.chromas.length }}
                    </button>
                    <span
                      v-if="!group.main.hit"
                      class="skx-card__dot skx-card__dot--miss"
                      :title="t('skinSwap.stage.missingPack')"
                    ></span>
                    <span
                      v-if="group.main.chroma && group.main.chromaColor"
                      class="skx-card__dot skx-card__dot--chroma"
                      :style="{ background: group.main.chromaColor }"
                    ></span>
                  </div>
                  <div class="skx-card__meta">
                    <span class="skx-card__name">{{ skinLabel(group.main) }}</span>
                    <span
                      v-if="group.main.chromaColor"
                      class="skx-card__meta-dot"
                      :style="{ background: group.main.chromaColor }"
                    ></span>
                    <NTag v-if="isGroupApplied(group)" size="tiny" type="success" :bordered="false">
                      {{ t('skinSwap.stage.applied') }}
                    </NTag>
                    <NTag v-else size="tiny" :type="group.main.hit ? 'default' : 'warning'" :bordered="false">
                      {{ group.main.hit ? t('skinSwap.stage.local') : t('skinSwap.stage.missingPack') }}
                    </NTag>
                  </div>
                  <div v-if="expandedGroups.has(String(group.main.id)) && group.chromas.length" class="skx-card__chromas">
                    <button
                      v-for="item in [group.main, ...group.chromas]"
                      :key="item.id"
                      type="button"
                      class="skx-card__swatch"
                      :class="{ 'is-on': item.id === currentSkin?.id }"
                      :style="item.chromaColor ? { '--sw': item.chromaColor } : undefined"
                      :title="item.chroma ? skinLabel(item) : t('skinSwap.stage.baseColor')"
                      @click.stop="pickSkin(item.id)"
                    >
                      <span class="skx-card__swatch-fill" :class="{ 'is-base': !item.chromaColor }"></span>
                    </button>
                  </div>
                </div>
                <div v-if="!visibleGroups.length" class="skx-grid__empty">{{ t('skinSwap.filter.noMatch') }}</div>
              </div>
              <div v-else class="sk-empty sk-empty--pad">{{ t('skinSwap.noSkinsForChampion') }}</div>
            </NScrollbar>
          </NSpin>
        </section>

        <aside class="skx__right">
          <div class="skx-right__head">{{ t('skinSwap.browse.previewTitle') }}</div>
          <NScrollbar class="skx-right__scroll">
            <template v-if="currentSkin">
              <div class="skx-preview__media">
                <img
                  v-if="stageImg.visible"
                  :key="stageImg.src"
                  class="skx-preview__img"
                  :src="stageImg.src"
                  :alt="skinLabel(currentSkin)"
                  decoding="async"
                  @error="onStageImageError"
                />
                <span v-else class="skx-preview__fallback">{{ t('skinSwap.noPreview') }}</span>
              </div>
              <div class="skx-preview__body">
                <div class="skx-preview__name">
                  <span
                    v-if="currentSkin.chroma && currentSkin.chromaColor"
                    class="skx-preview__dot"
                    :style="{ background: currentSkin.chromaColor }"
                  ></span>
                  {{ skinLabel(currentSkin) }}
                </div>
                <div class="skx-preview__tags">
                  <NTag size="tiny" :type="currentSkin.hit ? 'success' : 'warning'" :bordered="false">
                    {{ currentSkin.hit ? t('skinSwap.stage.local') : t('skinSwap.stage.missingPack') }}
                  </NTag>
                  <NTag v-if="isApplied(currentSkin.id)" size="tiny" type="primary" :bordered="false">
                    {{ t('skinSwap.stage.applied') }}
                  </NTag>
                  <NTag v-if="busy && deployingSkinId === currentSkin.id" size="tiny" type="info" :bordered="false">
                    {{ t('skinSwap.stage.deploying') }}
                  </NTag>
                </div>

                <div v-if="chromaItems.length > 1" class="skx-preview__section">
                  <div class="skx-preview__section-title">{{ t('skinSwap.stage.chromaLabel') }}</div>
                  <button
                    v-for="item in chromaItems"
                    :key="Number(item.id)"
                    type="button"
                    class="skx-chroma"
                    :class="{ 'is-on': item.id === currentSkin.id }"
                    :style="item.chromaColor ? { background: item.chromaColor + '22' } : undefined"
                    :title="item.chroma ? skinLabel(item) : t('skinSwap.stage.baseColor')"
                    @click="pickSkin(item.id)"
                  >
                    <span
                      class="skx-chroma__dot"
                      :style="{ background: item.chromaColor || '#888' }"
                    ></span>
                    <span class="skx-chroma__name">{{ item.chroma ? skinLabel(item) : t('skinSwap.stage.baseColor') }}</span>
                  </button>
                </div>

                <div class="skx-preview__options">
                  <NCheckbox :checked="autoApply" :title="t('skinSwap.stage.autoApplyHint')" @update:checked="onAutoApplyChange">
                    {{ t('skinSwap.stage.autoApply') }}
                  </NCheckbox>
                  <NCheckbox :checked="state.autoFallback" :title="t('skinSwap.stage.autoFallbackHint')" @update:checked="onAutoFallback">
                    {{ t('skinSwap.stage.autoFallback') }}
                  </NCheckbox>
                </div>

                <!-- 自定义皮肤（槽位映射）：py 版内核 targetSkinId 参数的 UI 入口 -->
                <div class="skx-preview__section skx-custom">
                  <button type="button" class="skx-custom__toggle" @click="showCustomSlot = !showCustomSlot">
                    <span class="skx-custom__arrow" :class="{ 'is-open': showCustomSlot }">▸</span>
                    {{ t('skinSwap.custom.title') }}
                  </button>
                  <div v-if="showCustomSlot" class="skx-custom__body">
                    <div class="skx-custom__warn">{{ t('skinSwap.custom.warning') }}</div>
                    <NSelect
                      v-model:value="customChampionId"
                      size="tiny"
                      filterable
                      clearable
                      :options="customChampionOptions"
                      :placeholder="t('skinSwap.custom.championPlaceholder')"
                      class="skx-custom__select"
                    />
                    <NSelect
                      v-model:value="customSkinId"
                      size="tiny"
                      filterable
                      clearable
                      :options="customSkinOptions"
                      :placeholder="t('skinSwap.custom.skinPlaceholder')"
                      :disabled="!customChampionId"
                      class="skx-custom__select"
                    />
                    <NButton
                      size="tiny"
                      type="warning"
                      block
                      :disabled="!customSkinId || !currentSkin || busy"
                      :loading="customBusy"
                      @click="onCustomApply"
                    >
                      {{ customBusy ? t('skinSwap.custom.applying') : t('skinSwap.custom.apply') }}
                    </NButton>
                  </div>
                </div>

                <div class="skx-preview__actions">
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
                  <NButton size="small" quaternary :disabled="busy || (!state.hookRunning && !state.appliedSkinId)" @click="onUnapply">
                    {{ t('skinSwap.unapply') }}
                  </NButton>
                </div>
              </div>
            </template>
            <div v-else class="sk-empty sk-empty--pad">{{ t('skinSwap.browse.noSelection') }}</div>
          </NScrollbar>
        </aside>
      </div>

      <NModal v-model:show="showSource" preset="card" class="skx-modal" :title="t('skinSwap.source.title')">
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
      </NModal>

      <NModal v-model:show="showLogs" preset="card" class="skx-modal" :title="t('skinSwap.logs')">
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
      </NModal>

      <NModal v-model:show="showClean" preset="card" class="skx-modal" :title="t('skinSwap.clean.title')">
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

        <div v-if="cleanScan && hijackGroups.length" class="sk-clean-hijack">
          <div class="sk-clean-hijack__title">{{ t('skinSwap.clean.hijackGroupTitle') }}</div>
          <div v-for="group in hijackGroups" :key="group.origin" class="sk-clean-hijack__group">
            <div class="sk-clean-hijack__head">
              <NTag size="small" :type="group.meta.tagType" round>{{ group.meta.label }}</NTag>
              <span class="sk-clean-hijack__hint">{{ t(group.meta.hintKey) }}</span>
            </div>
            <NCheckbox
              v-for="item in group.items"
              :key="item.path"
              class="sk-clean-hijack__item"
              :checked="!!hijackChecked[item.path]"
              :disabled="group.origin === 'official'"
              @update:checked="(value: boolean) => (hijackChecked[item.path] = value)"
            >
              <span class="sk-clean-hijack__path">{{ item.label }}</span>
              <NTag v-if="item.hidden" size="tiny" type="error" round>隐藏属性</NTag>
              <span class="sk-clean-hijack__source">{{ item.source }}</span>
              <span class="sk-clean-hijack__size">{{ formatSize(item.size) }}</span>
            </NCheckbox>
          </div>
        </div>

        <div v-if="cleanScan && cleanCategories.length" class="sk-clean-groups">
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
      </NModal>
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
  NModal,
  NRadio,
  NRadioGroup,
  NScrollbar,
  NSelect,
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
  option: 'cleanSafeItems' | 'cleanResetItems' | 'cleanAceDirs'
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

// py 版功能卡收进顶栏按钮 + 弹窗（小鲸鱼风格的功能按钮位）
const showSource = ref(false)
const showClean = ref(false)
const showLogs = ref(false)

function openClean(): void {
  showClean.value = true
  if (!cleanScan.value && !cleanBusy.value) {
    void onCleanScan()
  }
}
const cleanOptions = ref<CleanExecuteOptions>({
  cleanHijackDlls: true,
  cleanSafeItems: true,
  cleanResetItems: false,
  cleanAceDirs: true
})
/** 劫持 DLL 逐文件勾选：key 是文件绝对路径 */
const hijackChecked = ref<Record<string, boolean>>({})

/** 各来源分组的展示配置 */
const HIJACK_ORIGIN_META: Record<
  string,
  { label: string; hintKey: string; tagType: 'success' | 'warning' | 'info' | 'error' }
> = {
  'skin-tool': { label: '换肤工具', hintKey: 'skinSwap.clean.originSkinTool', tagType: 'success' },
  official: { label: '官方/系统组件', hintKey: 'skinSwap.clean.originOfficial', tagType: 'info' },
  tencent: { label: '腾讯系组件', hintKey: 'skinSwap.clean.originTencent', tagType: 'warning' },
  unknown: { label: '来源不明', hintKey: 'skinSwap.clean.originUnknown', tagType: 'error' }
}

/** 劫持 DLL 按来源分组（official 组整组锁死不可选） */
const hijackGroups = computed(() => {
  const scan = cleanScan.value
  if (!scan) return []
  const order: string[] = ['skin-tool', 'official', 'tencent', 'unknown']
  const groups = order
    .map((origin) => ({
      origin,
      meta: HIJACK_ORIGIN_META[origin],
      items: scan.hijackDlls.filter((item) => (item.origin || 'unknown') === origin)
    }))
    .filter((group) => group.items.length > 0)
  return groups
})

function initHijackChecked(scan: CleanScanResult): void {
  const next: Record<string, boolean> = {}
  for (const item of scan.hijackDlls) {
    // 默认勾：已识别的换肤工具来源；或「无签名 + 隐藏属性」的 DLL（正规游戏文件不会隐藏自己，
    // 这是注入工具的强特征）。其余（有签名的腾讯组件、来源不明但有签名的）留给用户决定
    next[item.path] =
      item.origin === 'skin-tool' ||
      (item.hidden === true && (item.source || '').includes('无数字签名'))
  }
  hijackChecked.value = next
}

const selectedHijackPaths = computed(() =>
  Object.entries(hijackChecked.value)
    .filter(([, checked]) => checked)
    .map(([path]) => path)
)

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
    option: CleanCategory['option'],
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
    build('safe', 'cleanSafeItems', t('skinSwap.clean.safe'), '', scan.safeItems),
    build('reset', 'cleanResetItems', t('skinSwap.clean.reset'), t('skinSwap.clean.resetHint'), scan.resetItems),
    build('ace', 'cleanAceDirs', t('skinSwap.clean.ace'), '', scan.aceDirs)
  ]
})

async function onCleanScan(): Promise<void> {
  cleanBusy.value = true
  try {
    const scan = await skinSwap.scanClean()
    cleanScan.value = scan
    initHijackChecked(scan)
    cleanResult.value = null
  } catch {
    cleanScan.value = null
    message.warning(t('skinSwap.clean.scanFailed'))
  } finally {
    // 扫描结束（无论成败）必须复位，否则按钮永久转圈
    cleanBusy.value = false
  }
}

async function onCleanExecute(): Promise<void> {
  if (!cleanScan.value) return
  cleanExecuting.value = true
  try {
    cleanResult.value = await skinSwap.executeClean({
      ...cleanOptions.value,
      // 劫持 DLL 走逐文件清单；一个都没勾就相当于不清 DLL
      cleanHijackDlls: selectedHijackPaths.value.length > 0,
      hijackPaths: selectedHijackPaths.value
    })
  } catch {
    message.warning(t('skinSwap.clean.executeFailed'))
  } finally {
    cleanExecuting.value = false
  }
}

// ---------- 自定义皮肤（槽位映射） ----------
// py 版内核 apply(skinId, targetSkinId) 的槽位映射入口：把当前选中的皮肤包
// 映射到任意英雄的任意皮肤槽位进游戏。主进程 IPC 本来就收 targetSkinId，这里只补 UI。

const showCustomSlot = ref(false)
const customChampionId = ref<number | null>(null)
const customSkins = ref<UiSkin[]>([])
const customSkinId = ref<number | null>(null)
const customBusy = ref(false)

const customChampionOptions = computed(() =>
  champions.value
    .filter((champion) => champion.skinCount > 0)
    .map((champion) => ({ label: `${champion.name}（${champion.skinCount}）`, value: champion.id }))
)

const customSkinOptions = computed(() =>
  customSkins.value
    .filter((skin) => !skin.chroma)
    .map((skin) => ({ label: skinLabel(skin), value: skin.id }))
)

watch(customChampionId, async (id) => {
  customSkins.value = []
  customSkinId.value = null
  if (!id) return
  try {
    // 目标英雄与当前浏览的英雄多半不同，单独拉一份它的皮肤槽位列表
    customSkins.value = await skinSwap.getSkins(id)
  } catch {
    // 加载失败选择器留空即可，不弹窗打断
  }
})

async function onCustomApply(): Promise<void> {
  const skin = currentSkin.value
  const targetSkinId = customSkinId.value
  if (!skin || !targetSkinId || customBusy.value) return
  customBusy.value = true
  deployingSkinId.value = skin.id
  message.info(`${t('skinSwap.custom.applying')}：${t('skinSwap.applyToastHint')}`)
  try {
    const result = await skinSwap.applySkin(skin.id, targetSkinId)
    if (result.ok) message.success(result.message || t('skinSwap.applySuccess'))
    else message.warning(result.message || t('skinSwap.applyFailed'))
  } catch {
    message.error(t('skinSwap.applyFailed'))
  } finally {
    customBusy.value = false
    deployingSkinId.value = null
    await refreshAll()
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
  state.value = { ...state.value, autoFallback: value }
  try {
    state.value = await skinSwap.setAutoFallback(value)
  } catch {
    state.value = { ...state.value, autoFallback: !value }
    message.warning(t('skinSwap.unsupported'))
  }
}

async function onWatchToggle(): Promise<void> {
  // 乐观更新：先本地翻转立刻反馈，IPC 回包再对齐主进程快照
  const next = !state.value.watchEnabled
  state.value = { ...state.value, watchEnabled: next }
  try {
    state.value = await skinSwap.watchToggle(next)
  } catch {
    state.value = { ...state.value, watchEnabled: !next }
    message.warning(t('skinSwap.unsupported'))
  }
}

async function onOverlayToggle(): Promise<void> {
  const next = !state.value.overlayEnabled
  state.value = { ...state.value, overlayEnabled: next }
  try {
    state.value = await skinSwap.setOverlayEnabled(next)
  } catch {
    state.value = { ...state.value, overlayEnabled: !next }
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
  font-size: 12px;
  color: var(--text-color-2, #aaa);
}

.sk-chip__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-color-4, #555);
}

.sk-chip.is-on {
  color: var(--text-color-1, #eee);
  border-color: rgba(82, 196, 26, 0.5);
}

.sk-chip.is-on .sk-chip__dot {
  background: #52c41a;
}

/* ================= 三栏浏览区（小鲸鱼布局） ================= */

.skx {
  display: flex;
  /* 撑满页面剩余高度，不再写死 clamp——窗口高就多显示，不留大片空白 */
  flex: 1 1 auto;
  gap: 0;
  min-height: 460px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.08));
  border-radius: 12px;
  background: var(--bg-color-2, rgba(255, 255, 255, 0.02));
  overflow: hidden;
}

/* ---- 左：英雄列表 ---- */

.skx__left {
  display: flex;
  flex-direction: column;
  flex: none;
  width: 232px;
  min-height: 0;
  border-right: 1px solid var(--divider-color, rgba(255, 255, 255, 0.08));
}

.skx-left__search {
  flex: none;
  padding: 10px 10px 6px;
}

.skx-left__roles {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  flex: none;
  padding: 0 10px 8px;
}

.skx-role {
  padding: 2px 8px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12));
  border-radius: 999px;
  background: transparent;
  color: var(--text-color-2, #aaa);
  font-size: 11px;
  cursor: pointer;
}

.skx-role.is-on {
  border-color: #4098fc;
  background: rgba(64, 152, 252, 0.14);
  color: #5aabff;
}

.skx-left__list {
  flex: 1;
  min-height: 0;
}

.skx-champ {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 10px;
  border: none;
  background: transparent;
  color: var(--text-color-2, #bbb);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.skx-champ:hover {
  background: rgba(128, 128, 128, 0.1);
}

.skx-champ.is-active {
  background: rgba(64, 152, 252, 0.14);
  color: var(--text-color-1, #eee);
}

.skx-champ__follow {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: #52c41a;
}

.skx-champ__icon {
  width: 30px;
  height: 30px;
  flex: none;
  border-radius: 6px;
  object-fit: cover;
}

.skx-champ__icon--fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(128, 128, 128, 0.18);
  font-size: 13px;
}

.skx-champ__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.skx-champ__name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 12px;
  color: inherit;
}

.skx-champ__title {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 10px;
  color: var(--text-color-3, #888);
}

.skx-champ__count {
  flex: none;
  font-size: 10px;
  color: var(--text-color-3, #888);
}

/* ---- 中：皮肤网格 ---- */

.skx__main {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.skx-topbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  padding: 8px 14px;
  border-bottom: 1px solid var(--divider-color, rgba(255, 255, 255, 0.08));
  font-size: 12px;
  color: var(--text-color-2, #aaa);
}

.skx-topbar__label {
  color: var(--text-color-3, #888);
}

.skx-topbar__name {
  font-size: 13px;
  color: var(--text-color-1, #eee);
}

.skx-topbar__sub {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.skx-topbar__spacer {
  flex: 1;
}

.skx-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: none;
  padding: 6px 14px;
}

.skx-toolbar__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.skx-tab {
  padding: 3px 10px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12));
  border-radius: 6px;
  background: transparent;
  color: var(--text-color-2, #aaa);
  font-size: 11px;
  cursor: pointer;
}

.skx-tab.is-on {
  border-color: #4098fc;
  background: rgba(64, 152, 252, 0.14);
  color: #5aabff;
}

.skx-toolbar__right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.skx-toolbar__count {
  font-size: 11px;
  color: var(--text-color-3, #888);
  white-space: nowrap;
}

.skx-toolbar__search {
  width: 160px;
}

.skx-main__spin {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.skx-main__spin :deep(.n-spin-content) {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.skx-main__scroll {
  flex: 1;
  min-height: 0;
}

.skx-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 14px;
  align-content: start;
  padding: 8px 14px 16px;
}

.skx-grid__empty {
  grid-column: 1 / -1;
  padding: 14px 4px;
  font-size: 12px;
  color: var(--text-color-3, #888);
}

/* 卡片：小鲸鱼样式 —— 圆角大卡 + 16:9 图 + 图下名称行 */
.sk-grid-card {
  position: relative;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.1));
  border-radius: 14px;
  background: var(--bg-color-3, rgba(255, 255, 255, 0.04));
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.sk-grid-card:hover {
  transform: translateY(-2px);
  border-color: var(--divider-color, rgba(255, 255, 255, 0.25));
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
}

.sk-grid-card.is-active {
  border-color: transparent;
  box-shadow: 0 0 0 2px #4098fc;
}

/* 已部署绿 ring 优先于预选中蓝 ring */
.sk-grid-card.is-applied {
  border-color: transparent;
  box-shadow: 0 0 0 2px #52c41a;
}

.sk-grid-card.is-deploying {
  opacity: 0.65;
}

.skx-card__media {
  position: relative;
  width: 100%;
  /* padding-top 占位画 16:9，不依赖 aspect-ratio（部分环境 aspect-ratio 不生效会塌成一条线） */
  padding-top: 56.25%;
  border-radius: 10px;
  overflow: hidden;
  background: linear-gradient(110deg, rgba(255, 255, 255, 0.05) 30%, rgba(255, 255, 255, 0.12) 50%, rgba(255, 255, 255, 0.05) 70%);
}

.skx-card__img {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.skx-card__fallback {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: var(--text-color-3, #888);
  filter: grayscale(1);
}

.skx-card__shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.45) 0%, transparent 40%);
}

.skx-card__chroma-badge {
  position: absolute;
  top: 6px;
  left: 6px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border: none;
  border-radius: 999px;
  background: rgba(108, 92, 231, 0.85);
  color: #fff;
  font-size: 10px;
  cursor: pointer;
}

.skx-card__chroma-badge-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: conic-gradient(#e5484d, #f5a623, #ffd60a, #4cc38a, #0091ff, #8e4ec6, #e5484d);
}

.skx-card__dot {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.skx-card__dot--miss {
  background: #faad14;
}

.skx-card__dot--chroma {
  background: #6c5ce7;
}

.skx-card__meta {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding: 6px 8px 8px;
}

.skx-card__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 12px;
  color: var(--text-color-1, #eee);
}

.skx-card__meta-dot {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.25);
}

.skx-card__chromas {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 0 8px 8px;
}

.skx-card__swatch {
  width: 22px;
  height: 22px;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 50%;
  background: none;
  cursor: pointer;
}

.skx-card__swatch.is-on {
  border-color: #4098fc;
}

.skx-card__swatch-fill {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: var(--sw, transparent);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.skx-card__swatch-fill.is-base {
  background: conic-gradient(#e5484d, #f5a623, #ffd60a, #4cc38a, #0091ff, #8e4ec6, #e5484d);
}

/* ---- 右：应用预览 ---- */

.skx__right {
  display: flex;
  flex-direction: column;
  flex: none;
  width: 300px;
  min-height: 0;
  border-left: 1px solid var(--divider-color, rgba(255, 255, 255, 0.08));
}

.skx-right__head {
  flex: none;
  padding: 10px 12px 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-color-2, #bbb);
}

.skx-right__scroll {
  flex: 1;
  min-height: 0;
}

.skx-preview__media {
  position: relative;
  width: calc(100% - 20px);
  margin: 0 10px;
  padding-top: 56.25%;
  border-radius: 10px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.05);
}

.skx-preview__img {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.skx-preview__fallback {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: var(--text-color-3, #888);
}

.skx-preview__body {
  padding: 10px 12px 14px;
}

.skx-preview__name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-color-1, #eee);
}

.skx-preview__dot {
  flex: none;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.3);
}

.skx-preview__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
}

.skx-preview__section {
  margin-top: 10px;
}

.skx-preview__section-title {
  font-size: 11px;
  color: var(--text-color-3, #888);
  margin-bottom: 5px;
}

.skx-chroma {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  margin-bottom: 4px;
  padding: 5px 8px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.1));
  border-radius: 7px;
  background: transparent;
  color: var(--text-color-2, #bbb);
  font-size: 11px;
  text-align: left;
  cursor: pointer;
}

.skx-chroma:hover {
  border-color: rgba(255, 255, 255, 0.25);
}

.skx-chroma.is-on {
  border-color: #4098fc;
  color: var(--text-color-1, #eee);
}

.skx-chroma__dot {
  flex: none;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.3);
}

.skx-chroma__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.skx-preview__options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin-top: 12px;
  font-size: 12px;
}

/* ---- 自定义皮肤（槽位映射） ---- */

.skx-custom {
  margin-top: 12px;
}

.skx-custom__toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  border: none;
  background: none;
  color: var(--text-color-2, #bbb);
  font-size: 12px;
  cursor: pointer;
}

.skx-custom__toggle:hover {
  color: var(--text-color-1, #eee);
}

.skx-custom__arrow {
  display: inline-block;
  transition: transform 0.15s ease;
}

.skx-custom__arrow.is-open {
  transform: rotate(90deg);
}

.skx-custom__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
}

.skx-custom__warn {
  padding: 6px 8px;
  border: 1px solid rgba(250, 173, 20, 0.35);
  border-radius: 6px;
  background: rgba(250, 173, 20, 0.1);
  color: #faad14;
  font-size: 11px;
  line-height: 1.5;
}

.skx-custom__select {
  width: 100%;
}

.skx-preview__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

/* ================= 通用空态 / 底部功能卡 ================= */

.sk-empty {
  padding: 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-color-3, #888);
}

.sk-empty--hint {
  font-size: 11px;
}

.sk-empty--pad {
  padding: 20px 16px;
}

.sk-empty-big {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 100%;
  min-height: 300px;
}

.sk-empty-big__icon {
  font-size: 26px;
  color: var(--text-color-4, #555);
}

.sk-empty-big__title {
  font-size: 14px;
  color: var(--text-color-2, #aaa);
}

.sk-empty-big__sub {
  font-size: 12px;
  color: var(--text-color-3, #888);
}

/* 功能卡弹窗（顶栏按钮打开） */
.skx-modal {
  width: 760px;
  max-width: 92vw;
}

.sk-card {
  box-sizing: border-box;
  padding: 12px 14px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.08));
  border-radius: 12px;
  background: var(--bg-color-2, rgba(255, 255, 255, 0.02));
  min-width: 0;
}

.sk-clean-card {
  flex: none;
}

.sk-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.sk-card__title {
  font-size: 13px;
  font-weight: 600;
}

.sk-card__subtitle {
  margin-top: 2px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-color-3, #888);
}

.sk-clean-card__warn {
  color: #faad14;
}

.sk-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: flex-end;
}

.sk-line-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 6px 0;
  font-size: 12px;
}

.sk-line-row__label {
  color: var(--text-color-3, #888);
}

.sk-line-chip {
  padding: 2px 10px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.14));
  border-radius: 999px;
  background: transparent;
  color: var(--text-color-2, #aaa);
  font-size: 11px;
  cursor: pointer;
}

.sk-line-chip.is-on {
  border-color: #4098fc;
  background: rgba(64, 152, 252, 0.14);
  color: #5aabff;
}

.sk-line-chip:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.sk-line-row__order {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  max-width: 280px;
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-line-row__net {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  font-size: 11px;
  color: var(--text-color-2, #aaa);
  white-space: nowrap;
}

.sk-source-current {
  font-size: 12px;
  margin-top: 4px;
}

.sk-source-current.is-ok {
  color: #52c41a;
}

.sk-source-current.is-miss {
  color: #faad14;
}

.sk-source-stats {
  font-size: 11px;
  color: var(--text-color-3, #888);
  margin-top: 2px;
}

.sk-source-body {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sk-source-list__group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sk-source__path {
  word-break: break-all;
  font-size: 11px;
}

.sk-source__hit {
  font-size: 11px;
  margin-left: 6px;
}

.sk-source__hit.is-ok {
  color: #52c41a;
}

.sk-source__hit.is-miss {
  color: #faad14;
}

.sk-source__type {
  font-size: 10px;
  color: var(--text-color-3, #888);
  margin-left: 6px;
}

.sk-source-actions {
  display: flex;
  gap: 8px;
}

.sk-zip-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--text-color-2, #aaa);
}

.sk-zip-row span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.sk-manual-row {
  display: flex;
  gap: 8px;
}

.sk-log {
  margin: 0;
  max-height: 180px;
  overflow-y: auto;
  font-family: var(--font-family-mono, Menlo, Consolas, monospace);
  font-size: 11px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  color: var(--text-color-2, #aaa);
}

.sk-clean-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
}

.sk-clean-hijack {
  margin-bottom: 10px;
  padding: 10px 12px;
  border: 1px dashed var(--divider-color, rgba(255, 255, 255, 0.12));
  border-radius: 10px;
}

.sk-clean-hijack__title {
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 8px;
}

.sk-clean-hijack__group + .sk-clean-hijack__group {
  margin-top: 8px;
}

.sk-clean-hijack__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.sk-clean-hijack__hint {
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-clean-hijack__item {
  display: flex;
  width: 100%;
  margin: 2px 0;
}

.sk-clean-hijack__item :deep(.n-checkbox__label) {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.sk-clean-hijack__path {
  font-family: monospace;
  font-size: 11px;
  flex: none;
}

.sk-clean-hijack__source {
  font-size: 11px;
  color: var(--text-color-3, #888);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
}

.sk-clean-hijack__size {
  font-size: 11px;
  color: var(--text-color-3, #888);
  flex: none;
}

.sk-clean-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.08));
  border-radius: 8px;
  min-width: 0;
}

.sk-clean-group__meta {
  font-size: 11px;
  color: var(--text-color-3, #888);
}

.sk-clean-group__hint {
  font-size: 11px;
  color: #faad14;
}

.sk-clean-group__preview {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 10px;
  color: var(--text-color-3, #888);
}

.sk-clean-result {
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(82, 196, 26, 0.08);
  font-size: 12px;
}

.sk-clean-result__main {
  color: #52c41a;
}

.sk-clean-result__failed {
  margin-top: 4px;
  color: #ff7875;
  word-break: break-all;
}
</style>
