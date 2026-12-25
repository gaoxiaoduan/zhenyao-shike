// @vitest-environment happy-dom

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { DEFAULT_GAME_SETTINGS } from '../../game/settings/gameSettings'
import type { BattleHudSnapshot } from '../../game/session/GameSession'
import BattleHud from './BattleHud.vue'

function createSnapshot(health: number): BattleHudSnapshot {
  return {
    health,
    maxHealth: 100,
    level: 4,
    experience: 20,
    experienceToNextLevel: 100,
    elapsedMs: 42_000,
    enemyCount: 6,
    eliteCount: 0,
    weakestEliteHealthPercent: null,
    stageLabel: '青石岭',
    spellCooldownMs: 0,
    artifacts: [],
    radar: [],
  }
}

describe('BattleHud kill streak feedback', () => {
  it('shows the active streak and remaining window in standard layout', () => {
    const wrapper = mount(BattleHud, { props: { snapshot: { ...createSnapshot(100), killStreak: 3, killStreakRemainingMs: 1_250 }, keyBindings: DEFAULT_GAME_SETTINGS.keyBindings } })
    const streak = wrapper.get('[aria-label="连斩状态"]')
    expect(streak.text()).toContain('连斩 ×3')
    expect(streak.text()).toContain('1.3 秒')
  })

  it('hides the streak after the window expires and keeps compact feedback readable', async () => {
    const snapshot = { ...createSnapshot(100), killStreak: 2, killStreakRemainingMs: 400 }
    const wrapper = mount(BattleHud, { props: { snapshot, compact: true, keyBindings: DEFAULT_GAME_SETTINGS.keyBindings } })
    expect(wrapper.get('[aria-label="连斩状态"]').text()).toContain('连斩 ×2')
    await wrapper.setProps({ snapshot: { ...snapshot, killStreak: 0, killStreakRemainingMs: 0 } })
    expect(wrapper.find('[aria-label="连斩状态"]').exists()).toBe(false)
  })
})

describe('BattleHud critical health feedback', () => {
  it('surfaces a persistent critical state at or below thirty percent health', () => {
    const wrapper = mount(BattleHud, {
      props: {
        snapshot: createSnapshot(30),
        keyBindings: DEFAULT_GAME_SETTINGS.keyBindings,
      },
    })

    const vitals = wrapper.get('.battle-hud__vitals')
    expect(vitals.classes()).toContain('battle-hud__vitals--critical')
    expect(vitals.attributes('aria-label')).toBe('主角状态，生命危急')
    expect(wrapper.get('.battle-hud__critical-label').text()).toBe('危急')
  })

  it('keeps the normal vitals treatment above the critical threshold', () => {
    const wrapper = mount(BattleHud, {
      props: {
        snapshot: createSnapshot(31),
        keyBindings: DEFAULT_GAME_SETTINGS.keyBindings,
      },
    })

    const vitals = wrapper.get('.battle-hud__vitals')
    expect(vitals.classes()).not.toContain('battle-hud__vitals--critical')
    expect(wrapper.find('.battle-hud__critical-label').exists()).toBe(false)
    expect(vitals.attributes('aria-label')).toBe('主角状态')
  })
})

describe('BattleHud compact spell feedback', () => {
  it('keeps the spell status visible when information wings are hidden', async () => {
    const snapshot = createSnapshot(100)
    const wrapper = mount(BattleHud, {
      props: {
        snapshot: { ...snapshot, spellCooldownMs: 2_100 },
        keyBindings: DEFAULT_GAME_SETTINGS.keyBindings,
        compact: true,
      },
    })

    const spell = wrapper.get('[aria-label="术法状态"]')
    expect(spell.text()).toContain('玄光护身诀')
    expect(spell.text()).toContain('冷却中')
    expect(spell.get('[aria-label="术法快捷键"]').text()).toBe('Space')

    await wrapper.setProps({ snapshot: { ...snapshot, spellCooldownMs: 0 } })
    expect(spell.text()).toContain('可施放')
  })

  it('surfaces the current wave and threat pressure in compact layout', async () => {
    const snapshot = createSnapshot(100)
    const wrapper = mount(BattleHud, {
      props: {
        snapshot: { ...snapshot, elapsedMs: 150_000, stageLabel: '合围 · 职责交错', enemyCount: 18, eliteCount: 2 },
        keyBindings: DEFAULT_GAME_SETTINGS.keyBindings,
        compact: true,
      },
    })

    const meta = wrapper.get('[aria-label="战斗进度"]')
    expect(meta.text()).toContain('合围 · 职责交错')
    expect(meta.text()).toContain('02:30 · 妖物 18 · 精英 2')

    await wrapper.setProps({ snapshot: { ...snapshot, boss: { name: '啸月狼王', phase: 'enraged', health: 50, maxHealth: 100, enragedThreshold: 40, breachRemainingMs: 0 } } })
    expect(meta.text()).toContain('狂月决战')
  })

  it('raises the visual urgency of a battlefield event in its final ten seconds', async () => {
    const snapshot = createSnapshot(100)
    const wrapper = mount(BattleHud, {
      props: {
        snapshot: {
          ...snapshot,
          battlefieldEvent: {
            kind: 'demon-lair',
            phase: 'battle',
            name: '妖巢暴动',
            objective: '镇压妖巢',
            remainingMs: 10_000,
            progress: 0.8,
            reward: '妖丹',
          },
        },
        keyBindings: DEFAULT_GAME_SETTINGS.keyBindings,
      },
    })

    const event = wrapper.get('[aria-label="战场事件"]')
    expect(event.classes()).toContain('battle-hud__event--urgent')
    expect(event.text()).toContain('紧迫 · 战斗中')

    await wrapper.setProps({
      snapshot: {
        ...snapshot,
        battlefieldEvent: {
          kind: 'demon-lair',
          phase: 'battle',
          name: '妖巢暴动',
          objective: '镇压妖巢',
          remainingMs: 10_001,
          progress: 0.8,
          reward: '妖丹',
        },
      },
    })
    expect(event.classes()).not.toContain('battle-hud__event--urgent')
    expect(event.text()).toContain('战斗中')
  })
})

describe('BattleHud boss breach feedback', () => {
  it('elevates the boss panel while the breach window is open', () => {
    const wrapper = mount(BattleHud, {
      props: {
        snapshot: {
          ...createSnapshot(100),
          boss: { name: '啸月狼王', phase: 'combat', health: 12_000, maxHealth: 30_000, enragedThreshold: 16_500, breachRemainingMs: 1_200 },
        },
        keyBindings: DEFAULT_GAME_SETTINGS.keyBindings,
      },
    })

    const boss = wrapper.get('.battle-hud__boss')
    expect(boss.classes()).toContain('battle-hud__boss--breach')
    expect(boss.attributes('aria-label')).toBe('妖王生命，破绽开启')
    expect(boss.get('.battle-hud__boss-phase').text()).toBe('破绽开启')
    expect(boss.get('[role="status"]').text()).toContain('伤害提升')
  })

  it('returns to the phase label after the breach expires', async () => {
    const snapshot = {
      ...createSnapshot(100),
      boss: { name: '啸月狼王', phase: 'enraged' as const, health: 12_000, maxHealth: 30_000, enragedThreshold: 16_500, breachRemainingMs: 800 },
    }
    const wrapper = mount(BattleHud, { props: { snapshot, keyBindings: DEFAULT_GAME_SETTINGS.keyBindings } })
    await wrapper.setProps({ snapshot: { ...snapshot, boss: { ...snapshot.boss, breachRemainingMs: 0 } } })
    const boss = wrapper.get('.battle-hud__boss')
    expect(boss.classes()).not.toContain('battle-hud__boss--breach')
    expect(boss.get('.battle-hud__boss-phase').text()).toBe('狂月')
    expect(boss.find('[role="status"]').exists()).toBe(false)
  })
})
