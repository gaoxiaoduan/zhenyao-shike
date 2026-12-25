import type { ArtifactId } from './artifactInventory'

export type RunResult = 'victory' | 'defeat'
export type RunEventId = 'demon-lair' | 'lingquan'
export type DamageSource = keyof typeof DAMAGE_SOURCE_LABELS

export const DAMAGE_SOURCE_LABELS = {
  'ordinary-enemy': '寻常妖物围攻',
  'elite-enemy': '精英妖物破阵',
  'mist-projectile': '雾蛾雾弹',
  'wolf-king-contact': '狼王扑击',
  'wolf-king-charge': '狼王冲撞',
  'wolf-king-assault': '狂月折返突袭',
  'moon-howl': '狼王月啸',
  unknown: '妖潮压境',
} as const

export function isDamageSource(value: unknown): value is DamageSource {
  return typeof value === 'string' && Object.hasOwn(DAMAGE_SOURCE_LABELS, value)
}

export interface RunArtifactSummary {
  readonly id: ArtifactId
  readonly name: string
  readonly level: number
}

export interface RunSummaryInput {
  readonly result: RunResult
  readonly elapsedMs: number
  readonly defeatedEnemies: number
  readonly defeatedElites: number
  readonly bossElapsedMs: number | null
  readonly bossReachedEnraged: boolean
  readonly completedEvents: readonly RunEventId[]
  readonly artifacts: readonly RunArtifactSummary[]
  readonly finalDamageSource: DamageSource
  readonly practiceMode?: boolean
}

export interface RunSummary {
  readonly result: RunResult
  readonly elapsedMs: number
  readonly defeatedEnemies: number
  readonly defeatedElites: number
  readonly bossElapsedMs: number | null
  readonly bossReachedEnraged: boolean
  readonly completedEvents: readonly RunEventId[]
  readonly artifacts: readonly RunArtifactSummary[]
  readonly spiritStones: number
  readonly demonCores: number
  readonly finalDamageSource: DamageSource
  readonly hint: string
}

const DAMAGE_HINTS: Record<DamageSource, string> = {
  'ordinary-enemy': '妖群贴身造成了最后一击；保持移动，并优先补足范围压制。',
  'elite-enemy': '精英妖物突破了防线；先辨认金色轮廓，再为它预留脱身路线。',
  'mist-projectile': '雾蛾的雾弹造成了最后一击。看到亮紫色弹道时，横向走出弹道。',
  'wolf-king-contact': '狼王近身终结了历练；横向绕行比直线后退更容易避开追击。',
  'wolf-king-charge': '狼王的冲撞落点造成了最后一击。看见金色圆圈时，横向走出圈外。',
  'wolf-king-assault': '狂月折返突袭终结了历练。狼王会反向冲回，留意下一次落点。',
  'moon-howl': '月啸造成了最后一击。沿青色缺口撤离，或退到红色扇区之外。',
  unknown: '此行未竟；调整法器构筑，再从妖潮中寻找破局节奏。',
}

export function createRunSummary(input: RunSummaryInput): RunSummary {
  const completedEvents = [...new Set(input.completedEvents)]
  return {
    result: input.result,
    elapsedMs: input.elapsedMs,
    defeatedEnemies: input.defeatedEnemies,
    defeatedElites: input.defeatedElites,
    bossElapsedMs: input.bossElapsedMs,
    bossReachedEnraged: input.bossReachedEnraged,
    completedEvents,
    artifacts: input.artifacts,
    spiritStones: input.practiceMode
      ? 0
      : input.defeatedElites * 2 + (completedEvents.includes('demon-lair') ? 8 : 0),
    // Only the product shell knows whether this is the first victory for the current node.
    demonCores: 0,
    finalDamageSource: input.finalDamageSource,
    hint:
      input.result === 'victory'
        ? '构筑已经完成从求生到反压制的转折；下一局可以尝试另一条升阶路线。'
        : DAMAGE_HINTS[input.finalDamageSource],
  }
}
