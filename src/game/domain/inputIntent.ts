export interface InputIntent {
  readonly moveX: number
  readonly moveY: number
}

export interface MovementKeys {
  readonly up: boolean
  readonly down: boolean
  readonly left: boolean
  readonly right: boolean
}

/**
 * Touch sticks report a small amount of noise while the thumb is resting.
 * Keeping the dead zone in the intent layer gives keyboard, touch and future
 * input adapters the same stable movement contract.
 */
export const INPUT_DEADZONE = 0.12

/**
 * Keeps direction changes responsive while removing the hard stop that can
 * make a thumb stick or keyboard transition feel abrupt. The runtime applies
 * this to world-space velocity, so the public input contract remains a
 * normalized direction intent.
 */
export const MOVEMENT_ACCELERATION_RESPONSE_MS = 32
export const MOVEMENT_DECELERATION_RESPONSE_MS = 24

export interface MovementVelocity {
  readonly x: number
  readonly y: number
}

export function advanceMovementVelocity(
  current: MovementVelocity,
  target: MovementVelocity,
  deltaMs: number,
): MovementVelocity {
  const safeDeltaMs = Math.max(0, Number.isFinite(deltaMs) ? deltaMs : 0)
  const targetMagnitude = Math.hypot(target.x, target.y)
  const responseMs = targetMagnitude > 0
    ? MOVEMENT_ACCELERATION_RESPONSE_MS
    : MOVEMENT_DECELERATION_RESPONSE_MS
  const blend = 1 - Math.exp(-safeDeltaMs / responseMs)
  return {
    x: current.x + (target.x - current.x) * blend,
    y: current.y + (target.y - current.y) * blend,
  }
}

export function createInputIntent(partial: Partial<InputIntent> = {}): InputIntent {
  const moveX = Number.isFinite(partial.moveX) ? partial.moveX! : 0
  const moveY = Number.isFinite(partial.moveY) ? partial.moveY! : 0
  const magnitude = Math.hypot(moveX, moveY)
  if (magnitude <= INPUT_DEADZONE) {
    return { moveX: 0, moveY: 0 }
  }

  const adjustedMagnitude = Math.min(1, (magnitude - INPUT_DEADZONE) / (1 - INPUT_DEADZONE))
  const scale = adjustedMagnitude / magnitude

  return {
    moveX: moveX * scale,
    moveY: moveY * scale,
  }
}

export function mergeMovementIntent(keys: MovementKeys): InputIntent {
  return createInputIntent({
    moveX: Number(keys.right) - Number(keys.left),
    moveY: Number(keys.down) - Number(keys.up),
  })
}
