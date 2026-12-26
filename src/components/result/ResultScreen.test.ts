// @vitest-environment happy-dom

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createEmptyRunHistory } from '../../game/domain/runRecord'
import type { RunSummary } from '../../game/domain/runSummary'
import ResultScreen from './ResultScreen.vue'

const summary: RunSummary = {
  result: 'victory',
  elapsedMs: 602_000,
  defeatedEnemies: 213,
  defeatedElites: 3,
  bossElapsedMs: 96_000,
  bossReachedEnraged: true,
  completedEvents: ['demon-lair', 'lingquan'],
  artifacts: [{ id: 'qing-feng-jian-xia', name: '青锋剑匣', level: 3 }],
  spiritStones: 12,
  demonCores: 1,
  finalDamageSource: 'unknown',
  hint: '换一条构筑路线试试。',
}

const replayTarget = {
  id: 'fast-victory-645000',
  kind: 'fast-victory' as const,
  goalMs: 645_000,
  title: '更快镇压妖王',
  description: '在 10:45 内击败啸月狼王，比个人最快胜场再快一步。',
}

const previousReplayTarget = {
  id: 'survival-150000',
  kind: 'survival' as const,
  goalMs: 150_000,
  title: '先撑过 02:30',
  description: '把坚持时间推到 02:30，为下一次升级多留一段走位空间。',
}

describe('ResultScreen', () => {
  it('shows the run record and exposes the retry action', async () => {
    const wrapper = mount(ResultScreen, { props: { summary, newRecord: true, runHistory: createEmptyRunHistory() } })

    expect(wrapper.text()).toContain('妖王伏诛')
    expect(wrapper.attributes('data-result')).toBe('victory')
    expect(wrapper.get('.result-card__outcome').text()).toBe('战斗胜利')
    expect(wrapper.text()).toContain('213')
    expect(wrapper.text()).toContain('精英斩妖')
    expect(wrapper.text()).toContain('10:02')
    expect(wrapper.text()).toContain('1:36')
    expect(wrapper.text()).toContain('狂月已至')
    expect(wrapper.text()).toContain('新纪录')
    expect(wrapper.text()).toContain('妖巢暴动已完成')
    expect(wrapper.text()).toContain('灵泉涌现已完成')
    expect(wrapper.text()).toContain('已写入历练记录')

    await wrapper.get('button[aria-label="查看历练记录"]').trigger('click')
    expect(wrapper.emitted('openHistory')).toHaveLength(1)

    await wrapper.get('button[aria-label="再次进入青石岭"]').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('explains when the history is only kept for the current session', () => {
    const wrapper = mount(ResultScreen, {
      props: { summary, newRecord: false, persistenceStatus: 'session-only' },
    })

    expect(wrapper.text()).toContain('本局记录仅保留在当前会话')
  })

  it('labels an unfinished run as a defeat for assistive technology', () => {
    const wrapper = mount(ResultScreen, {
      props: {
        summary: { ...summary, result: 'defeat', bossElapsedMs: null, completedEvents: [], finalDamageSource: 'ordinary-enemy' },
        newRecord: false,
      },
    })

    expect(wrapper.attributes('data-result')).toBe('defeat')
    expect(wrapper.get('.result-card__outcome').text()).toBe('历练结束')
    expect(wrapper.get('.result-screen').classes()).toContain('result-screen--defeat')
  })

  it('shows the next replay target and completion feedback after a normal run', () => {
    const wrapper = mount(ResultScreen, {
      props: {
        summary,
        newRecord: true,
        replayTarget,
        previousReplayTarget,
        previousReplayTargetCompleted: true,
      },
    })

    expect(wrapper.get('[aria-label="再来一把目标"]').text()).toContain('下一局目标')
    expect(wrapper.text()).toContain('上一局目标已完成')
    expect(wrapper.text()).toContain('更快镇压妖王')
  })

  it('moves keyboard focus to the result summary when the settlement appears', () => {
    const wrapper = mount(ResultScreen, { props: { summary, newRecord: false }, attachTo: document.body })

    expect(wrapper.attributes('tabindex')).toBe('-1')
    expect(wrapper.attributes('aria-labelledby')).toBe('result-title')
    expect(wrapper.attributes('aria-describedby')).toBe('result-summary')
    expect(document.activeElement).toBe(wrapper.element)
    wrapper.unmount()
  })
})
