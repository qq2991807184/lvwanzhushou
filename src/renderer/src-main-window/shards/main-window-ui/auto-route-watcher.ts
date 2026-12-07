import { useHksStore } from '@renderer-shared/shards/hks/store'
import { useOngoingGameStore } from '@renderer-shared/shards/ongoing-game/store'
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'

export function watchAutoRouteWhenGameStarts() {
  const router = useRouter()
  const store = useOngoingGameStore()
  const hks = useHksStore()

  const shouldRoute = computed(() => {
    if (store.queryStage.phase === 'unavailable' || store.queryStage.phase === 'lobby') {
      return false
    }
    // 选人阶段让位：海斗页自动切换开启时，对局页等进入对局（phase 变化）再接管
    if (store.queryStage.phase === 'champ-select' && hks.autoRouteWhenChampSelect) {
      return false
    }
    return true
  })

  watch(
    () => shouldRoute.value,
    (value) => {
      if (value && store.settings.autoRouteWhenGameStarts) {
        router.replace({ name: 'ongoing-game' })
      }
    },
    { immediate: true }
  )
}
