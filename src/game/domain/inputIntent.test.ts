import { describe, expect, it } from 'vitest'
import { createInputIntent, INPUT_DEADZONE, mergeMovementIntent } from './inputIntent'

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
})
