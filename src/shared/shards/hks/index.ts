export const HKS_MAIN_NAMESPACE = 'hks-main'

export const HKS_SUPPORTED_QUEUE_IDS = [2400, 450, 3240]
export const HKS_SUPPORTED_GAME_MODES = ['KIWI', 'CUSTOM_KIWI', 'ARAM', 'CUSTOM_ARAM']

/** 六档权重，SSS 最高。与原版 levelWeightMap 语义一致 */
export const HKS_TIER_WEIGHT: Record<string, number> = {
  SSS: 5,
  SS: 4,
  S: 3,
  A: 2,
  B: 1,
  C: 0
}

/** 官方构筑档位徽章配色（对齐原版 TIER_COLORS） */
export const HKS_TIER_COLORS: Record<string, string> = {
  SSS: 'rgba(255, 72, 96, 0.92)',
  SS: 'rgba(255, 140, 56, 0.91)',
  S: 'rgba(255, 196, 58, 0.9)',
  A: 'rgba(55, 190, 120, 0.89)',
  B: 'rgba(90, 150, 255, 0.86)',
  C: 'rgba(150, 160, 170, 0.82)'
}

export interface HksSyncInfo {
  savedAt: string
  officialCount: number
  approvedCount: number
  message: string
}
