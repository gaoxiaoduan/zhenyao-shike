/**
 * A short action buffer keeps a cast pressed just before cooldown completion
 * from feeling like a dropped input. The window is deliberately brief so a
 * stale tap cannot unexpectedly fire several seconds later.
 */
export const SPELL_INPUT_BUFFER_MS = 220

function finiteMs(value: number) {
  return Number.isFinite(value) ? Math.max(0, value) : 0
}

export function queueSpellCast(cooldownMs: number, queuedMs = 0) {
  const cooldown = finiteMs(cooldownMs)
  const queued = finiteMs(queuedMs)
  if (cooldown <= 0 || cooldown > SPELL_INPUT_BUFFER_MS) {
    return queued
  }
  return Math.max(queued, SPELL_INPUT_BUFFER_MS)
}

export interface SpellCastBufferAdvance {
  readonly cooldownMs: number
  readonly queuedMs: number
  readonly shouldCast: boolean
}

export function advanceSpellCastBuffer(
  cooldownMs: number,
  queuedMs: number,
  deltaMs: number,
): SpellCastBufferAdvance {
  const delta = finiteMs(deltaMs)
  const nextCooldown = Math.max(0, finiteMs(cooldownMs) - delta)
  const nextQueued = Math.max(0, finiteMs(queuedMs) - delta)
  return {
    cooldownMs: nextCooldown,
    queuedMs: nextQueued,
    shouldCast: nextCooldown === 0 && nextQueued > 0,
  }
}
