/**
 * Runtime object budgets from ADR-0015.
 *
 * These limits describe the pressure scenario that the renderer must observe.
 * They are diagnostic only. The battle rules remain the source of truth and
 * are never changed when a count crosses a budget.
 */
export const BATTLE_PERFORMANCE_BUDGET = {
  maxEnemyCount: 120,
  maxPlayerProjectileCount: 250,
  maxEnemyProjectileCount: 120,
  maxCombatBurstCount: 120,
  maxSpiritCount: 120,
  maxArtifactProjectileSpriteCount: 250,
  maxEnemySpritePoolCount: 120,
  maxCombatBurstPoolCount: 120,
} as const

export interface BattlePerformanceCounts {
  readonly enemyCount: number
  readonly playerProjectileCount: number
  readonly enemyProjectileCount: number
  readonly combatBurstCount: number
  readonly spiritCount: number
  readonly artifactProjectileSpriteCount: number
  readonly enemySpritePoolCount: number
  readonly combatBurstPoolCount: number
}

export interface BattlePerformanceBudgetReport {
  readonly withinBudget: boolean
  readonly exceeded: readonly (keyof BattlePerformanceCounts)[]
}

function nonNegativeCount(value: number) {
  return Math.max(0, Math.floor(Number.isFinite(value) ? value : 0))
}

export function evaluateBattlePerformanceBudget(
  counts: BattlePerformanceCounts,
): BattlePerformanceBudgetReport {
  const limits: Readonly<Record<keyof BattlePerformanceCounts, number>> = {
    enemyCount: BATTLE_PERFORMANCE_BUDGET.maxEnemyCount,
    playerProjectileCount: BATTLE_PERFORMANCE_BUDGET.maxPlayerProjectileCount,
    enemyProjectileCount: BATTLE_PERFORMANCE_BUDGET.maxEnemyProjectileCount,
    combatBurstCount: BATTLE_PERFORMANCE_BUDGET.maxCombatBurstCount,
    spiritCount: BATTLE_PERFORMANCE_BUDGET.maxSpiritCount,
    artifactProjectileSpriteCount: BATTLE_PERFORMANCE_BUDGET.maxArtifactProjectileSpriteCount,
    enemySpritePoolCount: BATTLE_PERFORMANCE_BUDGET.maxEnemySpritePoolCount,
    combatBurstPoolCount: BATTLE_PERFORMANCE_BUDGET.maxCombatBurstPoolCount,
  }
  const exceeded = (Object.keys(limits) as Array<keyof BattlePerformanceCounts>)
    .filter((key) => nonNegativeCount(counts[key]) > limits[key])

  return {
    withinBudget: exceeded.length === 0,
    exceeded,
  }
}
