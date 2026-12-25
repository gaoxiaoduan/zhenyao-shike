import { describe, expect, it } from 'vitest'
import {
  WOLF_KING_ENRAGED_HEALTH_RATIO,
  WOLF_KING_INTRO_DURATION_MS,
  WOLF_KING_MAX_HEALTH,
  advanceWolfKingEncounter,
  createWolfKingMinionStats,
  createWolfKingEncounter,
  damageWolfKing,
  WOLF_KING_BREACH_DAMAGE_MULTIPLIER,
  WOLF_KING_BREACH_DURATION_MS,
  resolveWolfKingAttack,
  WOLF_KING_ASSAULT_PASSES,
  WOLF_KING_ASSAULT_WARNING_MS,
  WOLF_KING_ASSAULT_DURATION_MS,
  WOLF_KING_HEAVY_HIT_RADIUS,
  WOLF_KING_HOWL_RADIUS,
  getWolfKingHeavyPassPosition,
  isWolfKingHeavyHit,
  isWolfKingHowlHit,
  locateWolfKingArrival,
  planWolfKingHeavyPass,
} from './wolfKingRules'

describe('啸月狼王决战规则', () => {
  it('以更高生命让合理构筑拥有九十秒级决战，并在 55% 进入狂月', () => {
    expect(WOLF_KING_MAX_HEALTH).toBeGreaterThan(10_000)
    expect(WOLF_KING_ENRAGED_HEALTH_RATIO).toBe(0.55)
  })
  it('完成三秒转场后才进入战斗阶段', () => {
    const arrival = createWolfKingEncounter()

    const beforeCombat = advanceWolfKingEncounter(arrival, WOLF_KING_INTRO_DURATION_MS - 1)
    expect(beforeCombat.encounter.phase).toBe('arrival')
    expect(beforeCombat.events).toEqual([])

    const combat = advanceWolfKingEncounter(beforeCombat.encounter, 1)
    expect(combat.encounter.phase).toBe('combat')
    expect(combat.events).toEqual([{ type: 'combat-started' }])
  })

  it('从侧翼登场并在地图边缘向内选位', () => {
    const center = { x: 1024, y: 1024 }
    const arrival = locateWolfKingArrival(center, Math.PI / 2, 2048)
    expect(Math.abs(arrival.y - center.y)).toBeLessThanOrEqual(90)
    expect(Math.hypot(arrival.x - center.x, arrival.y - center.y)).toBeCloseTo(180)

    const corner = { x: 2020, y: 2020 }
    const inward = locateWolfKingArrival(corner, Math.PI / 4, 2048)
    expect(inward.x).toBeLessThan(1968)
    expect(inward.y).toBeLessThan(1968)
    expect(Math.hypot(inward.x - corner.x, inward.y - corner.y)).toBeCloseTo(180)
  })

  it('生命降至一半时进入狂月阶段并提高召唤规模', () => {
    const combat = advanceWolfKingEncounter(
      createWolfKingEncounter(),
      WOLF_KING_INTRO_DURATION_MS,
    ).encounter

    const result = damageWolfKing(combat, WOLF_KING_MAX_HEALTH / 2)

    expect(result.encounter.phase).toBe('enraged')
    expect(result.encounter.health).toBe(WOLF_KING_MAX_HEALTH / 2)
    expect(result.events).toEqual([{ type: 'enraged' }])

    const summon = advanceWolfKingEncounter(result.encounter, result.encounter.summonCooldownMs)
    expect(summon.events).toContainEqual({ type: 'summon-requested', count: 3 })
  })

  it('按战斗节奏请求召唤和月啸', () => {
    const combat = advanceWolfKingEncounter(
      createWolfKingEncounter(),
      WOLF_KING_INTRO_DURATION_MS,
    ).encounter

    const result = advanceWolfKingEncounter(combat, 9_000)

    expect(result.events).toContainEqual({ type: 'summon-requested', count: 2 })
    expect(result.events).toContainEqual({ type: 'moon-howl' })
  })

  it('被击杀后进入终结阶段且不再发出战斗事件', () => {
    const combat = advanceWolfKingEncounter(
      createWolfKingEncounter(),
      WOLF_KING_INTRO_DURATION_MS,
    ).encounter

    const defeated = damageWolfKing(combat, WOLF_KING_MAX_HEALTH + 1)
    expect(defeated.encounter.phase).toBe('defeated')
    expect(defeated.encounter.health).toBe(0)
    expect(defeated.events).toEqual([{ type: 'defeated' }])

    expect(advanceWolfKingEncounter(defeated.encounter, 60_000).events).toEqual([])
    expect(damageWolfKing(defeated.encounter, 10).events).toEqual([])
  })

  it('成功躲开重击后打开短暂妖王破绽，破绽期间伤害提高 25%', () => {
    const combat = advanceWolfKingEncounter(
      createWolfKingEncounter(),
      WOLF_KING_INTRO_DURATION_MS,
    ).encounter
    const resolved = resolveWolfKingAttack(combat, true)
    expect(resolved.encounter.breachRemainingMs).toBe(WOLF_KING_BREACH_DURATION_MS)
    expect(WOLF_KING_BREACH_DAMAGE_MULTIPLIER).toBe(1.25)

    const damaged = damageWolfKing(resolved.encounter, 100)
    expect(damaged.encounter.health).toBe(combat.health - 125)
  })

  it('狂月突袭会在同一招内连续折返三次', () => {
    const combat = damageWolfKing(
      advanceWolfKingEncounter(createWolfKingEncounter(), WOLF_KING_INTRO_DURATION_MS).encounter,
      WOLF_KING_MAX_HEALTH * 0.5,
    ).encounter
    const warning = advanceWolfKingEncounter(
      combat,
      combat.attackCooldownMs,
    )
    expect(warning.encounter.assaultPassesRemaining).toBe(WOLF_KING_ASSAULT_PASSES)
    const first = advanceWolfKingEncounter(warning.encounter, WOLF_KING_ASSAULT_WARNING_MS)
    expect(first.events).toContainEqual({ type: 'moon-shadow-assault' })
    const rebound = advanceWolfKingEncounter(first.encounter, WOLF_KING_ASSAULT_DURATION_MS)
    expect(rebound.events).toContainEqual({ type: 'moon-shadow-assault-pass-resolved' })
    expect(rebound.events).toContainEqual({ type: 'moon-shadow-assault-rebound-warning' })
    expect(rebound.encounter.assaultPassesRemaining).toBe(WOLF_KING_ASSAULT_PASSES - 1)
  })

  it('冲撞在边界前落地，移动终点和伤害圈使用预警锁定的位置', () => {
    const origin = { x: 175, y: 120 }
    const pass = planWolfKingHeavyPass('charge', origin, Math.PI / 4, 256)
    expect(getWolfKingHeavyPassPosition(pass, pass.durationMs)).toEqual(origin)
    expect(pass.landing.x).toBeCloseTo(196)
    expect(pass.landing.y).toBeCloseTo(141)
    expect(getWolfKingHeavyPassPosition(pass, 0)).toEqual(pass.landing)
    expect(isWolfKingHeavyHit(pass, { x: pass.landing.x, y: pass.landing.y + WOLF_KING_HEAVY_HIT_RADIUS })).toBe(true)
    expect(isWolfKingHeavyHit(pass, { x: pass.landing.x, y: pass.landing.y + WOLF_KING_HEAVY_HIT_RADIUS + 1 })).toBe(false)
  })

  it('折返从上一段落点开始，沿原路线向相反方向突袭', () => {
    const first = planWolfKingHeavyPass('assault', { x: 512, y: 512 }, -0.8, 2048)
    const rebound = planWolfKingHeavyPass('assault', first.landing, first.angle + Math.PI, 2048)
    expect(rebound.origin).toEqual(first.landing)
    expect(rebound.landing.x).toBeCloseTo(first.origin.x)
    expect(rebound.landing.y).toBeCloseTo(first.origin.y)
  })

  it('月啸跨过角度接缝时保留预警的安全缺口和外沿', () => {
    const center = { x: 50, y: 50 }
    const area = { center, safeGapAngle: Math.PI - 0.1 }
    const point = (angle: number, distance: number) => ({
      x: center.x + Math.cos(angle) * distance,
      y: center.y + Math.sin(angle) * distance,
    })
    expect(isWolfKingHowlHit(area, point(-Math.PI + 0.2, 100))).toBe(false)
    expect(isWolfKingHowlHit(area, point(-Math.PI + 0.6, 100))).toBe(true)
    expect(isWolfKingHowlHit(area, point(0, WOLF_KING_HOWL_RADIUS))).toBe(true)
    expect(isWolfKingHowlHit(area, point(0, WOLF_KING_HOWL_RADIUS + 1))).toBe(false)
  })

  it('为妖王提供独立的月影狼召唤物数值', () => {
    const normal = createWolfKingMinionStats(false)
    const enraged = createWolfKingMinionStats(true)

    expect(normal.id).toBe('xiaoyue-wolf-king-moon-shadow')
    expect(normal.health).toBeGreaterThan(34)
    expect(normal.color).not.toBe(0x6f884c)
    expect(enraged.health).toBeGreaterThan(normal.health)
    expect(enraged.speed).toBeGreaterThan(normal.speed)
  })
})
