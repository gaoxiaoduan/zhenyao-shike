import wardImpactUrl from '../../assets/game/audio/ward-impact.wav'
import {
  soundCuePriority,
  type AudioOutput,
  type AudioPauseMode,
  type SoundCue,
} from './audioDirector'
import { createBattleMusic } from './battleMusic'

interface ToneSpec {
  readonly frequency: number
  readonly endFrequency?: number
  readonly duration: number
  readonly gain: number
  readonly wave: OscillatorType
  readonly detune?: number
}

// The shield clip is fetched after audio unlock. Keep a short local cue ready
// so the first blocked cast still gets an immediate response while it loads.
const SPELL_BLOCKED_FALLBACK: readonly ToneSpec[] = [
  { frequency: 880, endFrequency: 520, duration: 0.1, gain: 0.11, wave: 'triangle' },
  { frequency: 196, endFrequency: 98, duration: 0.14, gain: 0.08, wave: 'sine' },
]

const MUSIC_DUCK_CUES: ReadonlySet<SoundCue> = new Set([
  'player-hurt',
  'player-critical',
  'artifact-ascended',
  'boss-arrival',
  'boss-howl',
  'boss-enraged',
  'boss-defeated',
  'boss-charge-warning',
  'boss-breach',
  'event-alert',
  'event-complete',
  'kill-streak',
])

const EFFECT_TONES: Record<Exclude<SoundCue, 'spell-blocked'>, readonly ToneSpec[]> = {
  'ui-confirm': [{ frequency: 440, endFrequency: 660, duration: 0.12, gain: 0.18, wave: 'sine' }],
  'ui-back': [{ frequency: 330, endFrequency: 220, duration: 0.12, gain: 0.14, wave: 'sine' }],
  'sword-cast': [{ frequency: 760, endFrequency: 1_320, duration: 0.09, gain: 0.18, wave: 'sawtooth' }],
  'thunder-cast': [
    { frequency: 92, endFrequency: 44, duration: 0.22, gain: 0.2, wave: 'square' },
    { frequency: 880, endFrequency: 180, duration: 0.16, gain: 0.1, wave: 'sawtooth' },
  ],
  'array-pulse': [{ frequency: 196, endFrequency: 293.66, duration: 0.3, gain: 0.13, wave: 'sine' }],
  'wind-cast': [{ frequency: 540, endFrequency: 980, duration: 0.18, gain: 0.09, wave: 'triangle' }],
  'sword-array-cast': [
    { frequency: 392, endFrequency: 1_176, duration: 0.28, gain: 0.14, wave: 'sawtooth' },
    { frequency: 587.33, endFrequency: 1_568, duration: 0.2, gain: 0.1, wave: 'triangle' },
  ],
  'light-wing-cast': [
    { frequency: 698.46, endFrequency: 1_396.91, duration: 0.24, gain: 0.1, wave: 'triangle' },
    { frequency: 523.25, endFrequency: 1_046.5, duration: 0.18, gain: 0.07, wave: 'sine' },
  ],
  'sky-thunder-cast': [
    { frequency: 72, endFrequency: 34, duration: 0.42, gain: 0.24, wave: 'square' },
    { frequency: 1_320, endFrequency: 82, duration: 0.3, gain: 0.14, wave: 'sawtooth' },
  ],
  'ordinary-hit': [{ frequency: 150, endFrequency: 92, duration: 0.07, gain: 0.12, wave: 'square' }],
  'enemy-defeated': [{ frequency: 240, endFrequency: 120, duration: 0.13, gain: 0.15, wave: 'triangle' }],
  'kill-streak': [
    { frequency: 523.25, endFrequency: 783.99, duration: 0.16, gain: 0.14, wave: 'triangle' },
    { frequency: 1_046.5, endFrequency: 1_396.91, duration: 0.12, gain: 0.08, wave: 'sine' },
  ],
  'boar-charge': [{ frequency: 130, endFrequency: 76, duration: 0.28, gain: 0.16, wave: 'sawtooth' }],
  'mist-shot': [{ frequency: 420, endFrequency: 210, duration: 0.24, gain: 0.1, wave: 'sine' }],
  'elite-warning': [
    { frequency: 220, endFrequency: 440, duration: 0.34, gain: 0.18, wave: 'square' },
    { frequency: 110, endFrequency: 82, duration: 0.42, gain: 0.15, wave: 'sawtooth' },
  ],
  'spirit-collected': [{ frequency: 660, endFrequency: 880, duration: 0.09, gain: 0.13, wave: 'sine' }],
  'player-step': [{ frequency: 92, endFrequency: 68, duration: 0.045, gain: 0.045, wave: 'triangle' }],
  'player-hurt': [{ frequency: 120, endFrequency: 58, duration: 0.24, gain: 0.24, wave: 'sawtooth' }],
  'player-critical': [
    { frequency: 90, endFrequency: 45, duration: 0.3, gain: 0.28, wave: 'sawtooth' },
    { frequency: 180, endFrequency: 72, duration: 0.22, gain: 0.16, wave: 'square' },
  ],
  'spell-cast': [
    { frequency: 196, endFrequency: 392, duration: 0.34, gain: 0.16, wave: 'sine' },
    { frequency: 293.66, endFrequency: 587.33, duration: 0.3, gain: 0.1, wave: 'triangle' },
  ],
  'spell-end': [{ frequency: 587.33, endFrequency: 293.66, duration: 0.28, gain: 0.1, wave: 'sine' }],
  'hit-protected': [{ frequency: 520, endFrequency: 780, duration: 0.08, gain: 0.07, wave: 'triangle' }],
  'boss-charge-warning': [
    { frequency: 174.61, endFrequency: 261.63, duration: 0.42, gain: 0.18, wave: 'square' },
    { frequency: 87.31, endFrequency: 65.41, duration: 0.36, gain: 0.12, wave: 'sawtooth' },
  ],
  'boss-charge-start': [{ frequency: 110, endFrequency: 55, duration: 0.25, gain: 0.18, wave: 'sawtooth' }],
  'boss-breach': [
    { frequency: 330, endFrequency: 660, duration: 0.24, gain: 0.14, wave: 'sine' },
    { frequency: 660, endFrequency: 990, duration: 0.16, gain: 0.1, wave: 'triangle' },
  ],
  'event-alert': [{ frequency: 246.94, endFrequency: 493.88, duration: 0.38, gain: 0.15, wave: 'sine' }],
  'lingquan-complete': [
    { frequency: 392, endFrequency: 784, duration: 0.4, gain: 0.14, wave: 'sine' },
    { frequency: 587.33, endFrequency: 1_174.66, duration: 0.28, gain: 0.08, wave: 'triangle' },
  ],
  'lair-destroyed': [
    { frequency: 98, endFrequency: 49, duration: 0.3, gain: 0.2, wave: 'square' },
    { frequency: 440, endFrequency: 880, duration: 0.22, gain: 0.1, wave: 'sawtooth' },
  ],
  'event-complete': [{ frequency: 523.25, endFrequency: 1_046.5, duration: 0.32, gain: 0.12, wave: 'sine' }],
  'artifact-ascended': [
    { frequency: 220, endFrequency: 440, duration: 0.45, gain: 0.17, wave: 'sine' },
    { frequency: 329.63, endFrequency: 659.25, duration: 0.5, gain: 0.13, wave: 'triangle' },
  ],
  'boss-arrival': [{ frequency: 73.42, endFrequency: 110, duration: 0.9, gain: 0.3, wave: 'sawtooth' }],
  'boss-howl': [
    { frequency: 174.61, endFrequency: 523.25, duration: 0.62, gain: 0.24, wave: 'sawtooth' },
    { frequency: 87.31, endFrequency: 58.27, duration: 0.7, gain: 0.2, wave: 'square' },
  ],
  'boss-enraged': [{ frequency: 110, endFrequency: 55, duration: 0.8, gain: 0.28, wave: 'square' }],
  'boss-defeated': [{ frequency: 146.83, endFrequency: 587.33, duration: 0.8, gain: 0.2, wave: 'triangle' }],
}

interface NoiseAccent {
  readonly duration: number
  readonly filterFrequency: number
  readonly gain: number
  readonly type: BiquadFilterType
}

const NOISE_ACCENTS: Partial<Record<SoundCue, NoiseAccent>> = {
  'sword-cast': { duration: 0.045, filterFrequency: 3_200, gain: 0.08, type: 'highpass' },
  'ordinary-hit': { duration: 0.045, filterFrequency: 2_400, gain: 0.12, type: 'highpass' },
  'enemy-defeated': { duration: 0.12, filterFrequency: 1_100, gain: 0.09, type: 'bandpass' },
  'kill-streak': { duration: 0.09, filterFrequency: 2_800, gain: 0.07, type: 'highpass' },
  'thunder-cast': { duration: 0.22, filterFrequency: 340, gain: 0.16, type: 'lowpass' },
  'sky-thunder-cast': { duration: 0.34, filterFrequency: 260, gain: 0.2, type: 'lowpass' },
  'boss-charge-start': { duration: 0.18, filterFrequency: 420, gain: 0.12, type: 'lowpass' },
  'boss-breach': { duration: 0.1, filterFrequency: 3_200, gain: 0.1, type: 'highpass' },
  'lair-destroyed': { duration: 0.24, filterFrequency: 520, gain: 0.14, type: 'lowpass' },
}

export function createBrowserAudioOutput(): AudioOutput {
  let context: AudioContext | null = null
  let music: ReturnType<typeof createBattleMusic> | null = null
  let sfxGain: GainNode | null = null
  let noiseBuffer: AudioBuffer | null = null
  let wardImpact: AudioBuffer | null = null
  let pauseMode: AudioPauseMode = 'active'
  let activeVoices = 0
  let clipRequests: AbortController | null = null
  const clips = new Map<string, Promise<AudioBuffer | null>>()

  function loadClip(url: string): Promise<AudioBuffer | null> {
    const currentContext = context
    if (!currentContext || !clipRequests) return Promise.resolve(null)
    const cached = clips.get(url)
    if (cached) return cached

    const request = fetch(url, { signal: clipRequests.signal }).then((response) => {
      if (!response.ok) throw new Error(`Audio asset returned ${response.status}`)
      return response.arrayBuffer()
    }).then((bytes) => currentContext.decodeAudioData(bytes)).catch(() => {
      if (context === currentContext) clips.delete(url)
      return null
    })
    clips.set(url, request)
    return request
  }

  function createTone(
    destination: AudioNode,
    spec: ToneSpec,
    volume: number,
    priority: 'high' | 'normal' = 'normal',
  ) {
    const voiceLimit = priority === 'high' ? 14 : 10
    if (!context || activeVoices >= voiceLimit || volume <= 0) {
      return
    }

    const now = context.currentTime
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    oscillator.type = spec.wave
    oscillator.detune.setValueAtTime(spec.detune ?? 0, now)
    oscillator.frequency.setValueAtTime(spec.frequency, now)
    if (spec.endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, spec.endFrequency), now + spec.duration)
    }
    envelope.gain.setValueAtTime(0.0001, now)
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, spec.gain * volume), now + 0.015)
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + spec.duration)
    oscillator.connect(envelope).connect(destination)
    activeVoices += 1
    oscillator.addEventListener('ended', () => {
      activeVoices = Math.max(0, activeVoices - 1)
      oscillator.disconnect()
      envelope.disconnect()
    })
    oscillator.start(now)
    oscillator.stop(now + spec.duration + 0.02)
  }

  function getNoiseBuffer() {
    if (!context) {
      return null
    }
    if (noiseBuffer) {
      return noiseBuffer
    }
    const length = Math.floor(context.sampleRate * 0.5)
    noiseBuffer = context.createBuffer(1, length, context.sampleRate)
    const channel = noiseBuffer.getChannelData(0)
    let state = 0x6d2b79f5
    for (let index = 0; index < channel.length; index += 1) {
      state = Math.imul(state ^ (state >>> 15), state | 1)
      state ^= state + Math.imul(state ^ (state >>> 7), state | 61)
      channel[index] = ((state ^ (state >>> 14)) >>> 0) / 0x1_0000_0000 * 2 - 1
    }
    return noiseBuffer
  }

  function createNoiseBurst(destination: AudioNode, accent: NoiseAccent, volume: number, priority: 'high' | 'normal') {
    const voiceLimit = priority === 'high' ? 14 : 10
    if (!context || activeVoices >= voiceLimit || volume <= 0) {
      return
    }
    const buffer = getNoiseBuffer()
    if (!buffer) {
      return
    }
    const now = context.currentTime
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const envelope = context.createGain()
    source.buffer = buffer
    filter.type = accent.type
    filter.frequency.setValueAtTime(accent.filterFrequency, now)
    filter.Q.setValueAtTime(accent.type === 'bandpass' ? 1.4 : 0.7, now)
    envelope.gain.setValueAtTime(0.0001, now)
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, accent.gain * volume), now + 0.004)
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + accent.duration)
    source.connect(filter).connect(envelope).connect(destination)
    activeVoices += 1
    source.addEventListener('ended', () => {
      activeVoices = Math.max(0, activeVoices - 1)
      source.disconnect()
      filter.disconnect()
      envelope.disconnect()
    })
    source.start(now)
    source.stop(now + accent.duration + 0.01)
  }

  function playWardImpact(volume: number) {
    if (!context || !sfxGain || !wardImpact || activeVoices >= 14 || volume <= 0) return false
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = wardImpact
    gain.gain.value = volume
    source.connect(gain).connect(sfxGain)
    activeVoices += 1
    source.addEventListener('ended', () => {
      activeVoices = Math.max(0, activeVoices - 1)
      source.disconnect()
      gain.disconnect()
    }, { once: true })
    source.start()
    return true
  }

  return {
    async unlock() {
      if (!context) {
        const currentContext = new AudioContext({ latencyHint: 'interactive' })
        context = currentContext
        clipRequests = new AbortController()
        sfxGain = context.createGain()
        sfxGain.connect(context.destination)
        music = createBattleMusic(context, loadClip)
        void loadClip(wardImpactUrl).then((buffer) => {
          if (context === currentContext) wardImpact = buffer
        })
      }
      await context.resume()
    },
    setMusic(stage, volume) {
      music?.setMusic(stage, volume)
    },
    setPauseMode(mode) {
      pauseMode = mode
      if (context && sfxGain) {
        sfxGain.gain.setTargetAtTime(mode === 'full' ? 0 : 1, context.currentTime, 0.035)
      }
    },
    playEffect(cue, volume) {
      if (!sfxGain || pauseMode === 'full') {
        return
      }
      if (cue === 'spell-blocked') {
        if (!playWardImpact(volume)) {
          for (const tone of SPELL_BLOCKED_FALLBACK) {
            createTone(sfxGain, tone, volume, 'high')
          }
        }
        return
      }
      const priority = soundCuePriority(cue)
      if (priority === 'high' && MUSIC_DUCK_CUES.has(cue)) {
        music?.duck(cue === 'boss-howl' || cue === 'boss-arrival' ? 420 : 260, cue === 'player-critical' ? 0.34 : 0.48)
      }
      for (const tone of EFFECT_TONES[cue]) {
        createTone(sfxGain, tone, volume, priority)
      }
      const noiseAccent = NOISE_ACCENTS[cue]
      if (noiseAccent) {
        createNoiseBurst(sfxGain, noiseAccent, volume, priority)
      }
    },
    vibrate(cue) {
      if (!('vibrate' in navigator)) {
        return
      }
      const pattern = cue === 'artifact-ascended'
        ? [30, 30, 55]
        : cue === 'player-critical'
          ? [60, 35, 60]
          : 35
      try {
        navigator.vibrate(pattern)
      } catch {
        // Haptics are optional and must never affect the battle loop.
      }
    },
    dispose() {
      music?.dispose()
      clipRequests?.abort()
      void context?.close()
      context = null
      music = null
      sfxGain = null
      noiseBuffer = null
      wardImpact = null
      clipRequests = null
      clips.clear()
    },
  }
}
