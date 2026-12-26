// @vitest-environment happy-dom

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import OnboardingGuide from './OnboardingGuide.vue'

describe('OnboardingGuide', () => {
  it('exposes the current tutorial step as a live accessible status', () => {
    const wrapper = mount(OnboardingGuide, { props: { step: 'cast-spell' } })

    expect(wrapper.attributes('aria-label')).toBe('教学提示')
    expect(wrapper.attributes('aria-live')).toBe('polite')
    expect(wrapper.attributes('data-onboarding-step')).toBe('cast-spell')
    expect(wrapper.text()).toContain('玄光护身')
  })
})
