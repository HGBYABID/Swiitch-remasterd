// Zero-asset procedural Web Audio API soundscape generator
// Runs on its own isolated AudioContext so it mixes cleanly alongside <audio> playback.

import { AmbientChannelId, AmbientSoundPreferences } from '../types'
import { DEFAULT_AMBIENT_PREFERENCES } from '../themes'

export interface AmbientChannelMeta {
  id: AmbientChannelId
  name: string
  description: string
}

export const AMBIENT_CHANNELS: AmbientChannelMeta[] = [
  { id: 'brown', name: 'Brown Noise', description: 'Deep warm low-end focus blanket' },
  { id: 'pink', name: 'Soft Air', description: 'Balanced pink noise for reading' },
  { id: 'rain', name: 'Steady Rain', description: 'Filtered rainfall with light shimmer' },
  { id: 'fireplace', name: 'Warm Hearth', description: 'Low ember rumble & soft crackle' },
  { id: 'binaural', name: 'Focus Waves', description: 'Subtle 40Hz Gamma binaural tone' }
]

interface RunningChannel {
  gain: GainNode
  stop: () => void
}

function createLoopableNoiseBuffer(
  ctx: AudioContext,
  durationSec: number,
  mode: 'white' | 'pink' | 'brown' | 'crackle'
): AudioBuffer {
  const sampleRate = ctx.sampleRate
  const length = Math.floor(sampleRate * durationSec)
  const buffer = ctx.createBuffer(2, length, sampleRate)

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)

    if (mode === 'brown') {
      let lastOut = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        lastOut = (lastOut + 0.02 * white) / 1.02
        data[i] = lastOut * 3.2
      }
    } else if (mode === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        b0 = 0.99886 * b0 + white * 0.0555179
        b1 = 0.99332 * b1 + white * 0.0750759
        b2 = 0.96900 * b2 + white * 0.1538520
        b3 = 0.86650 * b3 + white * 0.3104856
        b4 = 0.55000 * b4 + white * 0.5329522
        b5 = -0.7616 * b5 - white * 0.0168980
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
        b6 = white * 0.115926
      }
    } else if (mode === 'crackle') {
      let env = 0
      for (let i = 0; i < length; i++) {
        if (Math.random() < 0.00055) {
          env = Math.random() * 0.85 + 0.15
        }
        env *= 0.985
        data[i] = (Math.random() * 2 - 1) * env * 0.7
      }
    } else {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1
      }
    }

    // Crossfade last 0.15s into start for seamless looping
    const fadeSamples = Math.min(Math.floor(sampleRate * 0.15), Math.floor(length / 4))
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples
      const tailIdx = length - fadeSamples + i
      data[i] = data[i] * t + data[tailIdx] * (1 - t)
    }
  }

  return buffer
}

class AmbientSoundscapeEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private compressor: DynamicsCompressorNode | null = null
  private running = new Map<AmbientChannelId, RunningChannel>()
  private currentPrefs: AmbientSoundPreferences = DEFAULT_AMBIENT_PREFERENCES

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        this.ctx = new AudioCtx()

        this.compressor = this.ctx.createDynamicsCompressor()
        this.compressor.threshold.value = -6
        this.compressor.knee.value = 12
        this.compressor.ratio.value = 4

        this.masterGain = this.ctx.createGain()
        this.masterGain.gain.value = this.toGain(this.currentPrefs.masterVolume)

        this.masterGain.connect(this.compressor)
        this.compressor.connect(this.ctx.destination)
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume()
      }
      return this.ctx
    } catch {
      return null
    }
  }

  private toGain(v: number): number {
    const clamped = Math.max(0, Math.min(1, v))
    return clamped === 0 ? 0 : Math.pow(clamped, 1.6)
  }

  private startChannel(id: AmbientChannelId, volume: number) {
    if (this.running.has(id)) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return

    const chGain = ctx.createGain()
    chGain.gain.value = 0
    chGain.connect(this.masterGain)

    const cleanups: Array<() => void> = []

    if (id === 'brown') {
      const src = ctx.createBufferSource()
      src.buffer = createLoopableNoiseBuffer(ctx, 4, 'brown')
      src.loop = true

      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 280

      src.connect(lp)
      lp.connect(chGain)
      src.start()
      cleanups.push(() => {
        try {
          src.stop()
          src.disconnect()
          lp.disconnect()
        } catch {
          // Ignore
        }
      })
    } else if (id === 'pink') {
      const src = ctx.createBufferSource()
      src.buffer = createLoopableNoiseBuffer(ctx, 4, 'pink')
      src.loop = true

      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1400

      src.connect(lp)
      lp.connect(chGain)
      src.start()
      cleanups.push(() => {
        try {
          src.stop()
          src.disconnect()
          lp.disconnect()
        } catch {
          // Ignore
        }
      })
    } else if (id === 'rain') {
      const bodySrc = ctx.createBufferSource()
      bodySrc.buffer = createLoopableNoiseBuffer(ctx, 4, 'pink')
      bodySrc.loop = true

      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 950
      bp.Q.value = 0.6

      const shimmerSrc = ctx.createBufferSource()
      shimmerSrc.buffer = createLoopableNoiseBuffer(ctx, 3.5, 'white')
      shimmerSrc.loop = true

      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 3200
      const shimmerGain = ctx.createGain()
      shimmerGain.gain.value = 0.14

      bodySrc.connect(bp)
      bp.connect(chGain)
      shimmerSrc.connect(hp)
      hp.connect(shimmerGain)
      shimmerGain.connect(chGain)

      bodySrc.start()
      shimmerSrc.start()
      cleanups.push(() => {
        try {
          bodySrc.stop()
          shimmerSrc.stop()
          bodySrc.disconnect()
          shimmerSrc.disconnect()
          bp.disconnect()
          hp.disconnect()
          shimmerGain.disconnect()
        } catch {
          // Ignore
        }
      })
    } else if (id === 'fireplace') {
      const rumbleSrc = ctx.createBufferSource()
      rumbleSrc.buffer = createLoopableNoiseBuffer(ctx, 4, 'brown')
      rumbleSrc.loop = true
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 160
      const rumbleGain = ctx.createGain()
      rumbleGain.gain.value = 0.85

      const crackleSrc = ctx.createBufferSource()
      crackleSrc.buffer = createLoopableNoiseBuffer(ctx, 4, 'crackle')
      crackleSrc.loop = true
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 2600
      bp.Q.value = 1.1
      const crackleGain = ctx.createGain()
      crackleGain.gain.value = 0.45

      rumbleSrc.connect(lp)
      lp.connect(rumbleGain)
      rumbleGain.connect(chGain)

      crackleSrc.connect(bp)
      bp.connect(crackleGain)
      crackleGain.connect(chGain)

      rumbleSrc.start()
      crackleSrc.start()
      cleanups.push(() => {
        try {
          rumbleSrc.stop()
          crackleSrc.stop()
          rumbleSrc.disconnect()
          crackleSrc.disconnect()
          lp.disconnect()
          bp.disconnect()
          rumbleGain.disconnect()
          crackleGain.disconnect()
        } catch {
          // Ignore
        }
      })
    } else if (id === 'binaural') {
      const oscL = ctx.createOscillator()
      const oscR = ctx.createOscillator()
      oscL.type = 'sine'
      oscR.type = 'sine'
      oscL.frequency.value = 200
      oscR.frequency.value = 240 // 40Hz Gamma beat

      const merger = ctx.createChannelMerger(2)
      const subGain = ctx.createGain()
      subGain.gain.value = 0.22 // Subtle & gentle on headphones

      oscL.connect(merger, 0, 0)
      oscR.connect(merger, 0, 1)
      merger.connect(subGain)
      subGain.connect(chGain)

      oscL.start()
      oscR.start()
      cleanups.push(() => {
        try {
          oscL.stop()
          oscR.stop()
          oscL.disconnect()
          oscR.disconnect()
          merger.disconnect()
          subGain.disconnect()
        } catch {
          // Ignore
        }
      })
    }

    chGain.gain.setTargetAtTime(this.toGain(volume) * 0.5, ctx.currentTime, 0.08)

    this.running.set(id, {
      gain: chGain,
      stop: () => {
        try {
          chGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04)
        } catch {
          // Ignore
        }
        window.setTimeout(() => {
          cleanups.forEach((fn) => fn())
          try {
            chGain.disconnect()
          } catch {
            // Ignore
          }
        }, 90)
      }
    })
  }

  private stopChannel(id: AmbientChannelId) {
    const active = this.running.get(id)
    if (!active) return
    this.running.delete(id)
    active.stop()
  }

  public sync(prefs: AmbientSoundPreferences, userInitiated = false) {
    this.currentPrefs = prefs
    const anyEnabled = Object.values(prefs.channels).some((ch) => ch.enabled)

    if (!anyEnabled) {
      for (const id of Array.from(this.running.keys())) {
        this.stopChannel(id)
      }
      return
    }

    if (!userInitiated && !this.ctx) {
      // Wait for an explicit user interaction to initialize AudioContext cleanly
      return
    }

    const ctx = this.ensureContext()
    if (!ctx) return

    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.toGain(prefs.masterVolume), ctx.currentTime, 0.05)
    }

    for (const meta of AMBIENT_CHANNELS) {
      const ch = prefs.channels[meta.id]
      if (ch?.enabled) {
        const existing = this.running.get(meta.id)
        if (existing) {
          existing.gain.gain.setTargetAtTime(this.toGain(ch.volume) * 0.5, ctx.currentTime, 0.05)
        } else {
          this.startChannel(meta.id, ch.volume)
        }
      } else {
        this.stopChannel(meta.id)
      }
    }
  }

  public stopAll() {
    for (const id of Array.from(this.running.keys())) {
      this.stopChannel(id)
    }
  }

  public isRunningAny(): boolean {
    return this.running.size > 0
  }
}

export const ambientEngine = new AmbientSoundscapeEngine()
