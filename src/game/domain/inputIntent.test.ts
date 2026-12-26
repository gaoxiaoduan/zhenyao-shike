import { describe, expect, it } from 'vitest'
import {
  advanceMovementVelocity,
  createInputIntent,
  INPUT_DEADZONE,
  mergeMovementIntent,
} from './inputIntent'
import { advanceSpellCastBuffer, queueSpellCast, SPELL_INPUT_BUFFER_MS } from './spellCastBuffer'

describe('玩家意图', () => {
  it('将相反的方向键归一化为静止', () => {
    expect(
      mergeMovementIntent({ up: true, down: true, left: true, right: true }),
    ).toEqual(createInputIntent())
  })

  it('将斜向移动归一化，避免比直线移动更快', () => {
    const intent = mergeMovementIntent({ up: true, down: false, left: false, right: true })

    expect(Math.hypot(intent.moveX, intent.moveY)).toBeCloseTo(1)
    expect(intent.moveX).toBeGreaterThan(0)
    expect(intent.moveY).toBeLessThan(0)
  })

  it('将任意方向输入归一化为稳定的持续移动意图', () => {
    const intent = createInputIntent({ moveX: 4, moveY: -3 })

    expect(intent.moveX).toBeCloseTo(0.8)
    expect(intent.moveY).toBeCloseTo(-0.6)
  })

  it('过滤摇杆死区并把剩余行程线性映射到移动速度', () => {
    expect(createInputIntent({ moveX: INPUT_DEADZONE * 0.8, moveY: 0 })).toEqual({ moveX: 0, moveY: 0 })

    const intent = createInputIntent({ moveX: 0.56, moveY: 0 })
    expect(intent.moveX).toBeCloseTo(0.5)
    expect(intent.moveY).toBe(0)
  })

  it('把非有限输入收敛为静止，避免异常触控值污染移动', () => {
    expect(createInputIntent({ moveX: Number.NaN, moveY: Number.POSITIVE_INFINITY })).toEqual({
      moveX: 0,
      moveY: 0,
    })
  })

  it('让移动加速保持响应，并在松开方向后快速减速', () => {
    const accelerating = advanceMovementVelocity({ x: 0, y: 0 }, { x: 44, y: 0 }, 16)
    const braking = advanceMovementVelocity({ x: 44, y: 0 }, { x: 0, y: 0 }, 16)

    expect(accelerating.x).toBeGreaterThan(15)
    expect(accelerating.x).toBeLessThan(44)
    expect(braking.x).toBeGreaterThan(0)
    expect(braking.x).toBeLessThan(25)
  })

  it('在方向反转时逐步穿过零点，避免瞬间转向造成硬切', () => {
    const reversed = advanceMovementVelocity({ x: 44, y: 0 }, { x: -44, y: 0 }, 16)

    expect(reversed.x).toBeGreaterThan(-44)
    expect(reversed.x).toBeLessThan(44)
  })

  it('在冷却即将结束时保留一次术法输入', () => {
    expect(queueSpellCast(SPELL_INPUT_BUFFER_MS - 20)).toBe(SPELL_INPUT_BUFFER_MS)
    expect(queueSpellCast(SPELL_INPUT_BUFFER_MS + 1)).toBe(0)
  })

  it('在冷却结束的同一帧消费术法输入缓冲', () => {
    expect(advanceSpellCastBuffer(120, SPELL_INPUT_BUFFER_MS, 120)).toEqual({
      cooldownMs: 0,
      queuedMs: 100,
      shouldCast: true,
    })
    expect(advanceSpellCastBuffer(120, 0, 120).shouldCast).toBe(false)
  })
})
