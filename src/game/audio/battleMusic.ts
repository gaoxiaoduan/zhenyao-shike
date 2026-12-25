import ridgePathUrl from '../../assets/game/audio/ridge-path.m4a'
import wolfKingUrl from '../../assets/game/audio/wolf-king.m4a'
import type { MusicStage } from './audioDirector'

const TRANSITION_SECONDS = 0.55
const AAC_PRIMING_SECONDS = 2_112 / 48_000
const RIDGE_PATH = { url: ridgePathUrl, loopDuration: 52.24 }
const WOLF_KING = { url: wolfKingUrl, loopDuration: 50.72 }

const MUSIC_MIX = {
  home: { track: RIDGE_PATH, level: 0.54, cutoff: 3_400 },
  opening: { track: RIDGE_PATH, level: 0.78, cutoff: 5_800 },
  rising: { track: RIDGE_PATH, level: 0.86, cutoff: 8_500 },
  surging: { track: RIDGE_PATH, level: 0.93, cutoff: 13_000 },
  crisis: { track: RIDGE_PATH, level: 1, cutoff: 20_000 },
  boss: { track: WOLF_KING, level: 1, cutoff: 20_000 },
  victory: null,
  defeat: null,
} satisfies Record<MusicStage, { track: typeof RIDGE_PATH; level: number; cutoff: number } | null>

interface LoopVoice {
  readonly url: string
  readonly source: AudioBufferSourceNode
  readonly gain: GainNode
  readonly startedAt: number
}

export function createBattleMusic(context: AudioContext, loadClip: (url: string) => Promise<AudioBuffer | null>) {
  const filter = context.createBiquadFilter()
  const bus = context.createGain()
  filter.type = 'lowpass'
  filter.frequency.value = MUSIC_MIX.home.cutoff
  bus.gain.value = 0
  filter.connect(bus).connect(context.destination)

  let current: LoopVoice | null = null
  let requestedUrl: string | null = null
  let requestedVolume = 0

  function fadeOut(now: number) {
    if (!current) return
    const currentLevel = Math.min(1, (now - current.startedAt) / TRANSITION_SECONDS)
    current.gain.gain.cancelScheduledValues(now)
    current.gain.gain.setValueAtTime(currentLevel, now)
    current.gain.gain.linearRampToValueAtTime(0, now + TRANSITION_SECONDS)
    current.source.stop(now + TRANSITION_SECONDS)
    current = null
  }

  return {
    setMusic(stage: MusicStage, volume: number) {
      const mix = MUSIC_MIX[stage]
      const now = context.currentTime
      requestedUrl = mix?.track.url ?? null
      requestedVolume = volume
      bus.gain.setTargetAtTime(mix ? mix.level * volume : 0, now, 0.055)
      if (!mix) {
        fadeOut(now)
        return
      }
      filter.frequency.setTargetAtTime(mix.cutoff, now, 0.35)
      if (volume <= 0) return
      if (stage === 'surging') void loadClip(WOLF_KING.url)
      const { url, loopDuration } = mix.track
      if (current?.url === url) return

      void loadClip(url).then((buffer) => {
        if (!buffer || requestedUrl !== url || requestedVolume <= 0 || current?.url === url) return

        const start = context.currentTime
        const source = context.createBufferSource()
        const gain = context.createGain()
        source.buffer = buffer
        source.loop = true
        // Decoders differ in whether they remove the AAC priming samples and tail padding.
        const includesPriming = buffer.duration - loopDuration >= AAC_PRIMING_SECONDS - 2 / buffer.sampleRate
        source.loopStart = includesPriming ? AAC_PRIMING_SECONDS : 0
        source.loopEnd = Math.min(buffer.duration, source.loopStart + loopDuration)
        gain.gain.setValueAtTime(0, start)
        gain.gain.linearRampToValueAtTime(1, start + TRANSITION_SECONDS)
        source.connect(gain).connect(filter)
        source.addEventListener('ended', () => {
          source.disconnect()
          gain.disconnect()
        }, { once: true })
        fadeOut(start)
        current = { url, source, gain, startedAt: start }
        source.start(start, source.loopStart)
      })
    },
    dispose() {
      requestedUrl = null
      current?.source.stop()
      current = null
      filter.disconnect()
      bus.disconnect()
    },
  }
}
