// @vitest-environment happy-dom

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BattleRadar from './BattleRadar.vue'

describe('BattleRadar threat summary', () => {
  it('summarizes clustered enemies, elites, and the wolf king for screen readers', () => {
    const wrapper = mount(BattleRadar, {
      props: {
        markers: [
          { id: 'enemy-0', kind: 'enemy', x: 0.2, y: 0.2, strength: 4 },
          { id: 'elite-0', kind: 'elite', x: 0.4, y: 0.4 },
          { id: 'boss', kind: 'boss', x: 0.8, y: 0.8 },
        ],
      },
    })

    expect(wrapper.attributes('aria-label')).toBe('战场雷达，妖气 5 · 妖王，妖王威胁')
    expect(wrapper.get('.battle-radar__heading span').text()).toBe('妖气 5 · 妖王')
    expect(wrapper.findAll('.battle-radar__legend-dot')).toHaveLength(3)
  })

  it('keeps an empty radar understandable without threat markers', () => {
    const wrapper = mount(BattleRadar, { props: { markers: [] } })

    expect(wrapper.attributes('aria-label')).toBe('战场雷达，暂无妖气，安全')
    expect(wrapper.get('.battle-radar__heading span').text()).toBe('暂无妖气')
  })

  it('keeps compact radar focused on the map while retaining the summary label', () => {
    const wrapper = mount(BattleRadar, {
      props: {
        compact: true,
        markers: [{ id: 'enemy-0', kind: 'enemy', x: 0.5, y: 0.5, strength: 2 }],
      },
    })

    expect(wrapper.classes()).toContain('battle-radar--compact')
    expect(wrapper.attributes('aria-label')).toBe('战场雷达，妖气 2，有妖气')
    expect(wrapper.find('.battle-radar__legend').exists()).toBe(true)
  })

  it('surfaces escalating threat levels as visual state hooks', async () => {
    const wrapper = mount(BattleRadar, {
      props: { markers: [{ id: 'enemy-0', kind: 'enemy', x: 0.5, y: 0.5, strength: 10 }] },
    })

    expect(wrapper.attributes('data-threat-level')).toBe('high')
    expect(wrapper.classes()).toContain('battle-radar--high')

    await wrapper.setProps({ markers: [{ id: 'elite-0', kind: 'elite', x: 0.5, y: 0.5 }] })
    expect(wrapper.attributes('data-threat-level')).toBe('elite')
    expect(wrapper.classes()).toContain('battle-radar--elite')
  })
})
