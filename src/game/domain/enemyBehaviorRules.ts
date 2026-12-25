import type { EnemyRole } from './combatRules'

export type EnemyAction = 'approach' | 'windup' | 'charge' | 'recover'

const CHARGE_RULES = {
  'armored-charger': { triggerDistance: 170, windupMs: 650, travelMs: 550, recoveryMs: 700, speedMultiplier: 3.4 },
  'elite-pouncer': { triggerDistance: 280, windupMs: 800, travelMs: 520, recoveryMs: 900, speedMultiplier: 4.8 },
}

function chargeRules(role: EnemyRole) {
  return role === 'armored-charger' || role === 'elite-pouncer' ? CHARGE_RULES[role] : undefined
}

export function enemyChargeReach(role: EnemyRole, speed: number): number {
  const charge = chargeRules(role)
  return charge ? speed * charge.speedMultiplier * charge.travelMs / 1_000 : 0
}

export interface EnemyBehaviorState {
  readonly action: EnemyAction
  readonly actionRemainingMs: number
  readonly rangedCooldownMs: number
  readonly chargeConnected: boolean
  readonly recoveryIsVulnerable: boolean
}

export interface EnemyBehaviorInput {
  readonly deltaMs: number
  readonly distanceToPlayer: number
  readonly chargeConnected?: boolean
}

export interface EnemyBehaviorResult {
  readonly nextState: EnemyBehaviorState
  readonly speedMultiplier: number
  readonly contactEnabled: boolean
  readonly shouldFireProjectile: boolean
  readonly vulnerableMultiplier: number
}

export function createEnemyBehaviorState(): EnemyBehaviorState {
  return {
    action: 'approach',
    actionRemainingMs: 0,
    rangedCooldownMs: 1_200,
    chargeConnected: false,
    recoveryIsVulnerable: false,
  }
}

export function advanceEnemyBehavior(
  role: EnemyRole,
  state: EnemyBehaviorState,
  input: EnemyBehaviorInput,
): EnemyBehaviorResult {
  const deltaMs = Math.max(0, input.deltaMs)
  let nextState: EnemyBehaviorState = {
    ...state,
    actionRemainingMs: Math.max(0, state.actionRemainingMs - deltaMs),
    rangedCooldownMs: Math.max(0, state.rangedCooldownMs - deltaMs),
  }

  const charge = chargeRules(role)
  if (state.action === 'recover' && nextState.actionRemainingMs === 0) {
    // 玄光击退后的恢复时间适用于所有妖物。
    nextState = { ...nextState, action: 'approach', chargeConnected: false, recoveryIsVulnerable: false }
  } else if (charge && state.action === 'approach' && input.distanceToPlayer <= charge.triggerDistance) {
    nextState = {
      ...nextState,
      action: 'windup',
      actionRemainingMs: charge.windupMs,
      chargeConnected: false,
      recoveryIsVulnerable: false,
    }
  } else if (charge && state.action === 'windup' && nextState.actionRemainingMs === 0) {
    nextState = { ...nextState, action: 'charge', actionRemainingMs: charge.travelMs }
  } else if (charge && state.action === 'charge' && nextState.actionRemainingMs === 0) {
    const chargeConnected = input.chargeConnected ?? state.chargeConnected
    nextState = {
      ...nextState,
      action: 'recover',
      actionRemainingMs: charge.recoveryMs,
      chargeConnected,
      recoveryIsVulnerable: role === 'elite-pouncer' && !chargeConnected,
    }
  }

  const shouldFireProjectile = role === 'ranged-kiter'
    && nextState.action === 'approach'
    && nextState.rangedCooldownMs === 0
    && input.distanceToPlayer <= 360
  if (shouldFireProjectile) {
    nextState = { ...nextState, rangedCooldownMs: 1_800 }
  }

  const speedMultiplier = nextState.action === 'charge' && charge
    ? charge.speedMultiplier
    : nextState.action === 'recover'
      ? 0.25
      : nextState.action === 'windup'
        ? 0
        : 1

  return {
    nextState,
    speedMultiplier,
    contactEnabled: nextState.action !== 'windup' && nextState.action !== 'recover',
    shouldFireProjectile,
    vulnerableMultiplier: role === 'elite-pouncer' && nextState.recoveryIsVulnerable ? 1.65 : 1,
  }
}
