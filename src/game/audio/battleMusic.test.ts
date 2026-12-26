import { describe, expect, it } from 'vitest'
import { createBattleMusic } from './battleMusic'

function createAudioContextStub() {
  const gainCalls: Array<[number, number, number]> = []
  const cancelCalls: number[] = []
  const gain = {
    value: 0,
    setTargetAtTime(value: number, start: number, timeConstant: number) {
      gainCalls.push([value, start, timeConstant])
    },
    cancelScheduledValues(start: number) {
      cancelCalls.push(start)
      return undefined
    },
  }
  const filter = {
    type: 'lowpass',
    frequency: {
      value: 0,
      setTargetAtTime: () => undefined,
    },
    connect: () => bus,
    disconnect: () => undefined,
  }
  const bus = {
    gain,
    connect: () => undefined,
    disconnect: () => undefined,
  }
  return {
    currentTime: 10,
    destination: {},
    gainCalls,
    cancelCalls,
    createBiquadFilter: () => filter,
    createGain: () => bus,
  } as unknown as AudioContext & {
    gainCalls: Array<[number, number, number]>
    cancelCalls: number[]
  }
}

describe('battle music ducking', () => {
  it('lowers the music bus for urgent cues and releases it after the cue window', () => {
    const context = createAudioContextStub()
    const music = createBattleMusic(context, async () => null)

    music.setMusic('opening', 1)
    music.duck(300, 0.4)

    expect(context.gainCalls).toHaveLength(3)
    expect(context.gainCalls[0]).toEqual([0.78, 10, 0.055])
    expect(context.gainCalls[1]?.[0]).toBeCloseTo(0.312)
    expect(context.gainCalls[1]?.slice(1)).toEqual([10, 0.012])
    expect(context.gainCalls[2]).toEqual([0.78, 10.3, 0.18])
  })

  it('keeps the stronger duck when several urgent cues overlap', () => {
    const context = createAudioContextStub()
    const music = createBattleMusic(context, async () => null)

    music.setMusic('opening', 1)
    music.duck(420, 0.48)
    music.duck(260, 0.34)

    expect(context.gainCalls.at(-2)?.[0]).toBeCloseTo(0.2652)
    expect(context.gainCalls.at(-2)?.slice(1)).toEqual([10, 0.012])
    expect(context.gainCalls.at(-1)).toEqual([0.78, 10.42, 0.18])
  })

  it('cancels an old duck release when the music layer changes', () => {
    const context = createAudioContextStub()
    const music = createBattleMusic(context, async () => null)

    music.setMusic('opening', 1)
    music.duck(300, 0.4)
    music.setMusic('boss', 1)

    expect(context.cancelCalls).toContain(10)
    expect(context.gainCalls.at(-2)).toEqual([0.4, 10, 0.055])
    expect(context.gainCalls.at(-1)).toEqual([1, 10.3, 0.18])
  })
})
