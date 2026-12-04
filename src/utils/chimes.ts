// Synthesized bells and chimes for study timer transitions

let sharedChimeCtx: AudioContext | null = null

function getChimeContext(): AudioContext | null {
  try {
    if (!sharedChimeCtx || sharedChimeCtx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      sharedChimeCtx = new AudioCtx()
    }
    if (sharedChimeCtx.state === 'suspended') {
      void sharedChimeCtx.resume()
    }
    return sharedChimeCtx
  } catch {
    return null
  }
}

export function playStudyChime(type: 'focusComplete' | 'breakComplete' | 'tap' = 'focusComplete') {
  const ctx = getChimeContext()
  if (!ctx) return

  try {
    if (type === 'tap') {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(440, ctx.currentTime)
      gain.gain.setValueAtTime(0.06, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.05)
      return
    }

    const baseFreq = type === 'focusComplete' ? 528 : 660
    const partials = [1, 1.5, 2, 2.76]
    const gains = [0.22, 0.1, 0.06, 0.03]

    partials.forEach((mult, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(baseFreq * mult, ctx.currentTime)

      gain.gain.setValueAtTime(gains[i], ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.0)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start()
      osc.stop(ctx.currentTime + 2.05)
    })
  } catch {
    // Audio context unavailable
  }
}
