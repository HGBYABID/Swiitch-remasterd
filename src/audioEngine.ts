// Web Audio API Engine for Equalizer, Spatial Ambience, Bass Boost, Panning, and Visualizer

export interface EqualizerPreset {
  name: string
  label: string
  bands: [number, number, number, number, number] // [60Hz, 250Hz, 1kHz, 4kHz, 12kHz] in dB
}

export const EQ_PRESETS: EqualizerPreset[] = [
  { name: 'flat', label: 'Flat', bands: [0, 0, 0, 0, 0] },
  { name: 'bass', label: 'Bass Boost', bands: [6, 4, 1, 0, -1] },
  { name: 'vocal', label: 'Vocal Clarity', bands: [-2, 1, 5, 4, 2] },
  { name: 'lofi', label: 'Lo-Fi Warm', bands: [4, 2, -1, -4, -8] },
  { name: 'electronic', label: 'Electronic', bands: [7, 4, -1, 3, 6] },
  { name: 'acoustic', label: 'Acoustic', bands: [2, 2, 3, 2, 3] },
  { name: 'rock', label: 'Rock', bands: [5, 3, -2, 4, 5] },
  { name: 'treble', label: 'Treble Boost', bands: [-3, 0, 1, 5, 8] }
]

export const EQ_BAND_FREQUENCIES = [60, 250, 1000, 4000, 12000]
export const EQ_BAND_LABELS = ['60 Hz', '250 Hz', '1 kHz', '4 kHz', '12 kHz']

export class AudioEngine {
  private ctx: AudioContext | null = null
  private boundElement: HTMLAudioElement | null = null
  private sourceNode: MediaElementAudioSourceNode | null = null
  private filterNodes: BiquadFilterNode[] = []
  private bassBoostNode: BiquadFilterNode | null = null
  private pannerNode: StereoPannerNode | null = null
  private spatialGain: GainNode | null = null
  private dryGain: GainNode | null = null
  private delayNode: DelayNode | null = null
  private feedbackGain: GainNode | null = null
  private masterGain: GainNode | null = null
  private compressorNode: DynamicsCompressorNode | null = null
  private analyserNode: AnalyserNode | null = null

  private isInitialized = false
  /** True while a fade-out/fade-in owns the master gain. Volume changes only
   *  update the stored target so they cannot un-mute a transition. */
  private transitionActive = false
  /** Invalidates the delayed cleanup of an older fade-in. */
  private fadeSequence = 0

  public currentBands: [number, number, number, number, number] = [0, 0, 0, 0, 0]
  public currentPreset = 'flat'
  public bassBoostDb = 0
  public pan = 0 // -1 to 1
  public spatialEnabled = false
  public spatialIntensity = 0.35
  public masterVolume = 0.85

  private toPerceptualGain(vol: number): number {
    const clamped = Math.max(0, Math.min(1, vol))
    return clamped === 0 ? 0 : Math.pow(clamped, 1.75)
  }

  hasActiveGraph(): boolean {
    return Boolean(this.isInitialized && this.masterGain && this.ctx)
  }

  setMasterVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol))
    this.masterVolume = clamped
    if (this.transitionActive) return
    const gainVal = this.toPerceptualGain(clamped)
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setTargetAtTime(gainVal, now, 0.015)
    }
  }

  /** Hold an audio param at its current value before scheduling a new ramp. */
  private holdParam(param: AudioParam, at: number) {
    const hold = (
      param as AudioParam & { cancelAndHoldAtTime?: (time: number) => AudioParam }
    ).cancelAndHoldAtTime
    if (typeof hold === 'function') {
      hold.call(param, at)
      return
    }
    // cancelScheduledValues keeps the value the automation had reached at
    // `at`; the following ramp starts from there without a jump.
    param.cancelScheduledValues(at)
  }

  /** Fade the whole graph to silence. Keeps the transition latched so a volume
   *  slider update cannot bring the signal back before the next source loads. */
  async fadeOut(durationSeconds = 0.06) {
    ++this.fadeSequence
    this.transitionActive = true
    if (!this.masterGain || !this.ctx) return

    const now = this.ctx.currentTime
    const duration = Math.max(0.01, durationSeconds)
    this.holdParam(this.masterGain.gain, now)
    this.masterGain.gain.linearRampToValueAtTime(0, now + duration)
    await new Promise<void>((resolve) => setTimeout(resolve, duration * 1000))
  }

  /** Jump to silence without waiting. Used when playback fails and there is no
   *  useful audio to fade. */
  holdSilent() {
    ++this.fadeSequence
    this.transitionActive = true
    if (!this.masterGain || !this.ctx) return
    const now = this.ctx.currentTime
    this.holdParam(this.masterGain.gain, now)
    this.masterGain.gain.linearRampToValueAtTime(0, now + 0.02)
  }

  /** Ramp back to the user's configured volume after playback starts. */
  fadeIn(durationSeconds = 0.12) {
    if (!this.masterGain || !this.ctx) {
      this.transitionActive = false
      return
    }

    const sequence = ++this.fadeSequence
    this.transitionActive = true
    const now = this.ctx.currentTime
    const duration = Math.max(0.01, durationSeconds)
    this.holdParam(this.masterGain.gain, now)
    this.masterGain.gain.linearRampToValueAtTime(
      this.toPerceptualGain(this.masterVolume),
      now + duration
    )

    // Keep volume-slider updates from interrupting the ramp. Any change made
    // during the fade is picked up once it finishes.
    window.setTimeout(() => {
      if (sequence !== this.fadeSequence) return
      this.transitionActive = false
      if (!this.masterGain || !this.ctx) return
      try {
        const at = this.ctx.currentTime
        this.masterGain.gain.cancelScheduledValues(at)
        this.masterGain.gain.setTargetAtTime(
          this.toPerceptualGain(this.masterVolume),
          at,
          0.015
        )
      } catch {
        // The context can be closed while the timer is pending.
      }
    }, duration * 1000 + 20)
  }

  init(audioElement: HTMLAudioElement) {
    if (this.isInitialized && this.boundElement === audioElement) return

    // If React StrictMode remounted a new <audio> element, cleanly close the old context first
    if (this.ctx && this.boundElement !== audioElement) {
      try {
        this.sourceNode?.disconnect()
        void this.ctx.close()
      } catch {
        // Ignore cleanup errors
      }
      this.ctx = null
      this.sourceNode = null
      this.filterNodes = []
      this.isInitialized = false
    }

    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new AudioContextClass()
      this.ctx = ctx
      this.boundElement = audioElement

      this.sourceNode = ctx.createMediaElementSource(audioElement)

      // 1. Equalizer 5-Band Filters
      const f0 = ctx.createBiquadFilter()
      f0.type = 'lowshelf'
      f0.frequency.value = 60
      f0.gain.value = this.currentBands[0]

      const f1 = ctx.createBiquadFilter()
      f1.type = 'peaking'
      f1.frequency.value = 250
      f1.Q.value = 1.0
      f1.gain.value = this.currentBands[1]

      const f2 = ctx.createBiquadFilter()
      f2.type = 'peaking'
      f2.frequency.value = 1000
      f2.Q.value = 1.0
      f2.gain.value = this.currentBands[2]

      const f3 = ctx.createBiquadFilter()
      f3.type = 'peaking'
      f3.frequency.value = 4000
      f3.Q.value = 1.0
      f3.gain.value = this.currentBands[3]

      const f4 = ctx.createBiquadFilter()
      f4.type = 'highshelf'
      f4.frequency.value = 12000
      f4.gain.value = this.currentBands[4]

      this.filterNodes = [f0, f1, f2, f3, f4]

      // 2. Sub-Bass Shelf (90 Hz)
      this.bassBoostNode = ctx.createBiquadFilter()
      this.bassBoostNode.type = 'lowshelf'
      this.bassBoostNode.frequency.value = 90
      this.bassBoostNode.gain.value = this.bassBoostDb

      // 3. Stereo Panner
      if (ctx.createStereoPanner) {
        this.pannerNode = ctx.createStereoPanner()
        this.pannerNode.pan.value = this.pan
      }

      // 4. Subtle Room Delay Network for Spatial Mode
      this.dryGain = ctx.createGain()
      this.dryGain.gain.value = 1.0

      this.spatialGain = ctx.createGain()
      this.spatialGain.gain.value = this.spatialEnabled ? this.spatialIntensity : 0

      this.delayNode = ctx.createDelay()
      this.delayNode.delayTime.value = 0.032

      this.feedbackGain = ctx.createGain()
      this.feedbackGain.gain.value = 0.22

      this.delayNode.connect(this.feedbackGain)
      this.feedbackGain.connect(this.delayNode)
      this.delayNode.connect(this.spatialGain)

      // 5. Soft Safety Limiter to prevent digital clipping on high EQ gains
      this.compressorNode = ctx.createDynamicsCompressor()
      this.compressorNode.threshold.value = -3
      this.compressorNode.knee.value = 12
      this.compressorNode.ratio.value = 6
      this.compressorNode.attack.value = 0.005
      this.compressorNode.release.value = 0.15

      // 6. Analyser Node for Visualizer
      this.analyserNode = ctx.createAnalyser()
      this.analyserNode.fftSize = 128
      this.analyserNode.smoothingTimeConstant = 0.8

      // 7. Master Gain (driven smoothly by dock / cinema volume slider)
      this.masterGain = ctx.createGain()
      this.masterGain.gain.value = this.toPerceptualGain(this.masterVolume)

      // Wire audio graph
      this.sourceNode.connect(f0)
      f0.connect(f1)
      f1.connect(f2)
      f2.connect(f3)
      f3.connect(f4)
      f4.connect(this.bassBoostNode)

      const afterPannerNode: AudioNode = this.pannerNode ? this.pannerNode : this.bassBoostNode
      if (this.pannerNode) {
        this.bassBoostNode.connect(this.pannerNode)
      }

      afterPannerNode.connect(this.dryGain)
      afterPannerNode.connect(this.delayNode)

      this.dryGain.connect(this.masterGain)
      this.spatialGain.connect(this.masterGain)

      this.masterGain.connect(this.compressorNode)
      this.compressorNode.connect(this.analyserNode)
      this.analyserNode.connect(ctx.destination)

      this.isInitialized = true
      this.transitionActive = false
      ++this.fadeSequence
    } catch (e) {
      console.warn('Failed to initialize Web Audio engine:', e)
    }
  }

  async resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume()
      } catch (e) {
        console.warn('AudioContext resume error:', e)
      }
    }
  }

  getContextState(): string {
    return this.ctx ? this.ctx.state : 'uninitialized'
  }

  applySnapshot(snapshot: {
    bands?: [number, number, number, number, number]
    preset?: string
    bassBoostDb?: number
    pan?: number
    spatialEnabled?: boolean
    spatialIntensity?: number
  }) {
    if (Array.isArray(snapshot.bands) && snapshot.bands.length === 5) {
      this.currentBands = [...snapshot.bands] as [number, number, number, number, number]
      this.filterNodes.forEach((f, i) => {
        if (f && this.ctx) f.gain.setTargetAtTime(this.currentBands[i], this.ctx.currentTime, 0.03)
      })
    }
    if (snapshot.preset) this.currentPreset = snapshot.preset
    if (typeof snapshot.bassBoostDb === 'number') this.setBassBoost(snapshot.bassBoostDb)
    if (typeof snapshot.pan === 'number') this.setPan(snapshot.pan)
    if (typeof snapshot.spatialEnabled === 'boolean') {
      this.setSpatial(snapshot.spatialEnabled, snapshot.spatialIntensity ?? this.spatialIntensity)
    }
  }

  setBandGain(bandIndex: number, gainDb: number) {
    if (bandIndex >= 0 && bandIndex < 5) {
      this.currentBands[bandIndex] = gainDb
      const filter = this.filterNodes[bandIndex]
      if (filter && this.ctx) {
        filter.gain.setTargetAtTime(gainDb, this.ctx.currentTime, 0.03)
      }
      this.currentPreset = 'custom'
    }
  }

  setPreset(presetName: string) {
    const preset = EQ_PRESETS.find((p) => p.name === presetName)
    if (!preset) return

    this.currentPreset = preset.name
    this.currentBands = [...preset.bands]

    this.filterNodes.forEach((filter, i) => {
      if (filter && this.ctx) {
        filter.gain.setTargetAtTime(preset.bands[i], this.ctx.currentTime, 0.03)
      }
    })
  }

  resetEq() {
    this.setPreset('flat')
  }

  setBassBoost(gainDb: number) {
    this.bassBoostDb = gainDb
    if (this.bassBoostNode && this.ctx) {
      this.bassBoostNode.gain.setTargetAtTime(gainDb, this.ctx.currentTime, 0.03)
    }
  }

  setPan(val: number) {
    this.pan = Math.max(-1, Math.min(1, val))
    if (this.pannerNode && this.ctx) {
      this.pannerNode.pan.setTargetAtTime(this.pan, this.ctx.currentTime, 0.03)
    }
  }

  setSpatial(enabled: boolean, intensity = 0.35) {
    this.spatialEnabled = enabled
    this.spatialIntensity = intensity
    if (this.spatialGain && this.ctx) {
      const target = enabled ? intensity : 0
      this.spatialGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03)
    }
  }

  getFrequencyData(array: Uint8Array) {
    if (this.analyserNode) {
      this.analyserNode.getByteFrequencyData(array as unknown as Uint8Array<ArrayBuffer>)
    }
  }

  getTimeDomainData(array: Uint8Array) {
    if (this.analyserNode) {
      this.analyserNode.getByteTimeDomainData(array as unknown as Uint8Array<ArrayBuffer>)
    }
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyserNode
  }
}

export const audioEngine = new AudioEngine()
