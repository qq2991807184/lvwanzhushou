import { useHksStore } from '@renderer-shared/shards/hks/store'
import { useLeagueClientStore } from '@renderer-shared/shards/league-client/store'
import { watch } from 'vue'
import { useRouter } from 'vue-router'

/**
 * 选人阶段自动切到海斗攻略页（设置：hks-main/autoRouteWhenChampSelect）。
 * 与对局页自动切换的优先级在 ongoing-game 的 auto-route-watcher 里处理：
 * 本设置开启时，选人阶段让给海斗页，进入对局后对局页照常接管。
 */
export function watchAutoRouteToHksWhenChampSelect() {
  const router = useRouter()
  const lcs = useLeagueClientStore()
  const hks = useHksStore()

  watch(
    () => lcs.gameflow.phase,
    (phase) => {
      if (phase === 'ChampSelect' && hks.autoRouteWhenChampSelect) {
        router.replace({ name: 'hks' })
      }
    },
    { immediate: true }
  )
}
