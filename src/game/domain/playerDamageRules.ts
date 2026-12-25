export const PLAYER_HIT_PROTECTION_MS = 300
export const PROTECTIVE_SPELL_KNOCKBACK_RADIUS = 170
// Fractional frame steps can leave a timer a few picoseconds above zero.
const TIMER_EPSILON_MS = 1e-6

export type PlayerDamageKind = 'ordinary' | 'boss-heavy'

export interface PlayerDamageState {
  readonly health: number
  readonly maxHealth: number
  readonly hitProtectionRemainingMs: number
  readonly shieldRemainingMs: number
}

export interface PlayerDamageInput {
  readonly nextHealth: number
  readonly kind: PlayerDamageKind
}

export interface PlayerDamageResult {
  readonly nextState: PlayerDamageState
  readonly appliedDamage: number
  readonly blockedByShield: boolean
  readonly blockedByProtection: boolean
}

export function advancePlayerDamageState(
  state: PlayerDamageState,
  deltaMs: number,
): PlayerDamageState {
  const delta = Math.max(0, deltaMs)
  const protection = state.hitProtectionRemainingMs - delta
  const shield = state.shieldRemainingMs - delta
  return {
    ...state,
    hitProtectionRemainingMs: protection > TIMER_EPSILON_MS ? protection : 0,
    shieldRemainingMs: shield > TIMER_EPSILON_MS ? shield : 0,
  }
}

export function resolvePlayerDamage(
  state: PlayerDamageState,
  input: PlayerDamageInput,
): PlayerDamageResult {
  const requestedHealth = Math.max(0, Math.min(state.maxHealth, input.nextHealth))
  const requestedDamage = Math.max(0, state.health - requestedHealth)
  if (state.shieldRemainingMs > 0) {
    return {
      nextState: state,
      appliedDamage: 0,
      blockedByShield: requestedDamage > 0,
      blockedByProtection: false,
    }
  }
  if (input.kind === 'ordinary' && state.hitProtectionRemainingMs > 0) {
    return {
      nextState: state,
      appliedDamage: 0,
      blockedByShield: false,
      blockedByProtection: requestedDamage > 0,
    }
  }

  const appliedDamage = requestedDamage
  return {
    nextState: {
      ...state,
      health: requestedHealth,
      hitProtectionRemainingMs: input.kind === 'ordinary' && appliedDamage > 0
        ? PLAYER_HIT_PROTECTION_MS
        : state.hitProtectionRemainingMs,
    },
    appliedDamage,
    blockedByShield: false,
    blockedByProtection: false,
  }
}
