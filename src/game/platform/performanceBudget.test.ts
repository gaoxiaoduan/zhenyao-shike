import { describe, expect, it } from 'vitest'
import {
  BATTLE_PERFORMANCE_BUDGET,
  evaluateBattlePerformanceBudget,
} from './performanceBudget'

describe('battle performance budget', () => {
  it('accepts the ADR pressure-scenario ceilings', () => {
    const report = evaluateBattlePerformanceBudget({
      enemyCount: BATTLE_PERFORMANCE_BUDGET.maxEnemyCount,
      playerProjectileCount: BATTLE_PERFORMANCE_BUDGET.maxPlayerProjectileCount,
      enemyProjectileCount: BATTLE_PERFORMANCE_BUDGET.maxEnemyProjectileCount,
      combatBurstCount: BATTLE_PERFORMANCE_BUDGET.maxCombatBurstCount,
      spiritCount: BATTLE_PERFORMANCE_BUDGET.maxSpiritCount,
      artifactProjectileSpriteCount: BATTLE_PERFORMANCE_BUDGET.maxArtifactProjectileSpriteCount,
      enemySpritePoolCount: BATTLE_PERFORMANCE_BUDGET.maxEnemySpritePoolCount,
      combatBurstPoolCount: BATTLE_PERFORMANCE_BUDGET.maxCombatBurstPoolCount,
    })

    expect(report).toEqual({ withinBudget: true, exceeded: [] })
  })

  it('reports every count above budget without mutating the input', () => {
    const counts = {
      enemyCount: 121,
      playerProjectileCount: 251,
      enemyProjectileCount: 121,
      combatBurstCount: 121,
      spiritCount: 121,
      artifactProjectileSpriteCount: 251,
      enemySpritePoolCount: 121,
      combatBurstPoolCount: 121,
    } as const

    const report = evaluateBattlePerformanceBudget(counts)

    expect(report.withinBudget).toBe(false)
    expect(report.exceeded).toEqual([
      'enemyCount',
      'playerProjectileCount',
      'enemyProjectileCount',
      'combatBurstCount',
      'spiritCount',
      'artifactProjectileSpriteCount',
      'enemySpritePoolCount',
      'combatBurstPoolCount',
    ])
    expect(counts.enemyCount).toBe(121)
  })

  it('normalizes invalid diagnostic values to zero', () => {
    const report = evaluateBattlePerformanceBudget({
      enemyCount: Number.NaN,
      playerProjectileCount: -1,
      enemyProjectileCount: Number.POSITIVE_INFINITY,
      combatBurstCount: 0,
      spiritCount: 0,
      artifactProjectileSpriteCount: 0,
      enemySpritePoolCount: 0,
      combatBurstPoolCount: 0,
    })

    expect(report).toEqual({ withinBudget: true, exceeded: [] })
  })
})
