export interface HksTierEntry {
  /** 英雄中文名（来自 championsmd 映射），渲染层直接展示 */
  name: string
  /** 六档：SSS / SS / S / A / B / C，无法判定为 ? */
  tier: string
  winRate: number
  /** 是否来自官方构筑（而非胜率估算） */
  official: boolean
  officialDesc: string
  officialTips: string
}

/** championId → 评级条目（主进程预解析后的最终形态，渲染层直接按 championId 取） */
export type HksTierMap = Record<number, HksTierEntry>
