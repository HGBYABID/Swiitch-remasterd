import { useState, useEffect, useRef } from 'react'
import { SongItem, RemixSegment, RemixStylePresetId, RemixEffectOptions } from '../types'
import {
  PlayIcon,
  PauseIcon,
  SparklesIcon,
  CheckIcon,
  CloseIcon,
  MusicIcon,
  SearchIcon,
  ChevronDownIcon
} from './Icons'
import { audioBufferToWav } from '../utils/wavEncoder'
import { formatTime } from '../utils/artUtils'

interface RemixLabProps {
  songs: SongItem[]
  currentSong: SongItem | null
  currentFolder: string
  onRemixSaved: (savedFilename?: string, savedPath?: string) => void
  onPlaySong: (song: SongItem) => void
}

const STYLE_PRESETS: Array<{
  id: RemixStylePresetId
  name: string
  tagline: string
  badge: string
  color: string
  options: RemixEffectOptions
}> = [
  {
    id: 'lofi',
    name: 'Lo-Fi Warm',
    tagline: 'Rolled-off highs, warm bass, and subtle room delay',
    badge: 'LO-FI',
    color: '#a78bfa',
    options: {
      speed: 0.88,
      pitchCents: -180,
      bassBoostDb: 5,
      midDb: 2,
      trebleDb: -6,
      reverbIntensity: 0.35,
      distortionDrive: 0.05,
      lowpassFreq: 4200
    }
  },
  {
    id: 'nightcore',
    name: 'Nightcore',
    tagline: 'Faster tempo, raised pitch, and bright highs',
    badge: 'FAST',
    color: '#f472b6',
    options: {
      speed: 1.25,
      pitchCents: 350,
      bassBoostDb: 2,
      midDb: 1,
      trebleDb: 6,
      reverbIntensity: 0.12,
      distortionDrive: 0.0,
      lowpassFreq: 20000
    }
  },
  {
    id: 'slowed',
    name: 'Slowed + Reverb',
    tagline: 'Slower tempo with a deeper room decay',
    badge: 'SLOWED',
    color: '#38bdf8',
    options: {
      speed: 0.82,
      pitchCents: -300,
      bassBoostDb: 4,
      midDb: -1,
      trebleDb: -2,
      reverbIntensity: 0.65,
      distortionDrive: 0.0,
      lowpassFreq: 14000
    }
  },
  {
    id: 'metal',
    name: 'Overdrive',
    tagline: 'Saturation drive with boosted mids and low end',
    badge: 'DRIVE',
    color: '#ef4444',
    options: {
      speed: 1.0,
      pitchCents: 0,
      bassBoostDb: 8,
      midDb: 6,
      trebleDb: 4,
      reverbIntensity: 0.2,
      distortionDrive: 0.45,
      lowpassFreq: 18000
    }
  },
  {
    id: 'classic',
    name: 'Concert Hall',
    tagline: 'Balanced EQ with wider room reflection',
    badge: 'HALL',
    color: '#fbbf24',
    options: {
      speed: 1.0,
      pitchCents: 0,
      bassBoostDb: 2,
      midDb: 1,
      trebleDb: 3,
      reverbIntensity: 0.5,
      distortionDrive: 0.0,
      lowpassFreq: 20000
    }
  },
  {
    id: 'bass808',
    name: 'Sub-Bass Boost',
    tagline: 'Heavy low-frequency boost at 100 Hz',
    badge: 'BASS',
    color: '#c6ff00',
    options: {
      speed: 1.0,
      pitchCents: 0,
      bassBoostDb: 14,
      midDb: -2,
      trebleDb: 2,
      reverbIntensity: 0.1,
      distortionDrive: 0.08,
      lowpassFreq: 20000
    }
  },
  {
    id: 'arcade',
    name: 'Retro Filter',
    tagline: 'Narrow band filter with light grit',
    badge: 'RETRO',
    color: '#2dd4bf',
    options: {
      speed: 1.08,
      pitchCents: 120,
      bassBoostDb: -3,
      midDb: 7,
      trebleDb: -4,
      reverbIntensity: 0.15,
      distortionDrive: 0.25,
      lowpassFreq: 3600
    }
  },
  {
    id: 'custom',
    name: 'Custom',
    tagline: 'Manual control over every parameter',
    badge: 'CUSTOM',
    color: '#e2e8f0',
    options: {
      speed: 1.0,
      pitchCents: 0,
      bassBoostDb: 0,
      midDb: 0,
      trebleDb: 0,
      reverbIntensity: 0.0,
      distortionDrive: 0.0,
      lowpassFreq: 20000
    }
  }
]

export function RemixLab({
  songs,
  currentSong,
  currentFolder,
  onRemixSaved,
  onPlaySong
}: RemixLabProps) {
  const [selectedSongId, setSelectedSongId] = useState<string>(
    currentSong ? currentSong.id : songs[0]?.id || ''
  )
  const activeSong = songs.find((s) => s.id === selectedSongId) || currentSong || songs[0] || null

  const [isTrackDropdownOpen, setIsTrackDropdownOpen] = useState<boolean>(false)
  const [trackSearchQuery, setTrackSearchQuery] = useState<string>('')
  const trackDropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isTrackDropdownOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (trackDropdownRef.current && !trackDropdownRef.current.contains(e.target as Node)) {
        setIsTrackDropdownOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTrackDropdownOpen(false)
      }
    }
    window.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isTrackDropdownOpen])

  const filteredSongs = songs.filter((s) => {
    if (!trackSearchQuery.trim()) return true
    const q = trackSearchQuery.toLowerCase()
    return (
      s.title.toLowerCase().includes(q) ||
      (s.artist && s.artist.toLowerCase().includes(q)) ||
      s.extension.toLowerCase().includes(q)
    )
  })

  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null)
  const [isLoadingBuffer, setIsLoadingBuffer] = useState<boolean>(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [wavePeaks, setWavePeaks] = useState<number[]>([])
  const [waveformClickTarget, setWaveformClickTarget] = useState<'start' | 'end'>('start')

  const [segments, setSegments] = useState<RemixSegment[]>([
    { id: 'seg_1', name: 'Cut 1', startSec: 0, endSec: 30 }
  ])
  const [activeSegmentIndex, setActiveSegmentIndex] = useState<number>(0)

  const [selectedPresetId, setSelectedPresetId] = useState<RemixStylePresetId>('lofi')
  const [effects, setEffects] = useState<RemixEffectOptions>(STYLE_PRESETS[0].options)

  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false)
  const [previewProgressSec, setPreviewProgressSec] = useState<number>(0)
  const [isLoopingPreview, setIsLoopingPreview] = useState<boolean>(true)
  const isLoopingRef = useRef<boolean>(true)

  const previewCtxRef = useRef<AudioContext | null>(null)
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null)
  const previewStartTimestampRef = useRef<number>(0)
  const previewTimerRef = useRef<number | null>(null)

  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false)
  const [remixTitle, setRemixTitle] = useState<string>('')
  const [isExporting, setIsExporting] = useState<boolean>(false)
  const [exportSuccessMessage, setExportSuccessMessage] = useState<{
    text: string
    filename: string
    filePath?: string
  } | null>(null)

  useEffect(() => {
    isLoopingRef.current = isLoopingPreview
    if (previewSourceRef.current) {
      try {
        previewSourceRef.current.loop = isLoopingPreview
      } catch {
        // Ignore
      }
    }
  }, [isLoopingPreview])

  const stopPreview = () => {
    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current)
      previewTimerRef.current = null
    }
    if (previewSourceRef.current) {
      try {
        previewSourceRef.current.onended = null
        previewSourceRef.current.stop()
        previewSourceRef.current.disconnect()
      } catch {
        // Already stopped
      }
      previewSourceRef.current = null
    }
    if (previewCtxRef.current) {
      previewCtxRef.current.close().catch(() => {})
      previewCtxRef.current = null
    }
    setIsPreviewPlaying(false)
    setPreviewProgressSec(0)
  }

  useEffect(() => {
    if (!activeSong) {
      setAudioBuffer(null)
      setWavePeaks([])
      setLoadError(null)
      return
    }

    let isCancelled = false
    setIsLoadingBuffer(true)
    setLoadError(null)
    setAudioBuffer(null)
    stopPreview()

    const loadAudio = async () => {
      try {
        let fetchUrl = activeSong.url
        if (window.api?.resolveMediaUrl && activeSong.path && !activeSong.url.startsWith('http://127.0.0.1')) {
          fetchUrl = await window.api.resolveMediaUrl(activeSong.path)
        }
        const response = await fetch(fetchUrl)
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} while loading audio`)
        }
        const arrayBuffer = await response.arrayBuffer()
        const AudioCtxClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        const tempCtx = new AudioCtxClass()
        const decoded = await tempCtx.decodeAudioData(arrayBuffer)
        tempCtx.close().catch(() => {})

        if (!isCancelled) {
          setAudioBuffer(decoded)

          const channelData = decoded.getChannelData(0)
          const step = Math.max(1, Math.floor(channelData.length / 120))
          const peaks: number[] = []
          for (let i = 0; i < 120; i++) {
            let max = 0
            const offset = i * step
            const sampleStride = Math.max(1, Math.floor(step / 25))
            for (let j = 0; j < step; j += sampleStride) {
              const val = Math.abs(channelData[offset + j] || 0)
              if (val > max) max = val
            }
            peaks.push(max)
          }
          setWavePeaks(peaks)

          const dur = decoded.duration
          const defaultEnd = Math.min(dur, Math.max(15, dur * 0.4))
          setSegments([
            {
              id: 'seg_1',
              name: 'Cut 1',
              startSec: 0,
              endSec: Math.round(defaultEnd)
            }
          ])
          setActiveSegmentIndex(0)

          const cleanName = activeSong.title || 'Track'
          setRemixTitle(`${activeSong.artist || 'Remix'} - ${cleanName} (Remix)`)
          setIsLoadingBuffer(false)
        }
      } catch (err: any) {
        console.error('Failed to decode audio file for remixing:', err)
        if (!isCancelled) {
          setLoadError(
            err?.message
              ? `Could not load audio: ${err.message}`
              : 'Could not decode this audio file.'
          )
          setIsLoadingBuffer(false)
        }
      }
    }

    loadAudio()

    return () => {
      isCancelled = true
      stopPreview()
    }
  }, [activeSong?.id])

  const handleSelectPreset = (presetId: RemixStylePresetId) => {
    setSelectedPresetId(presetId)
    const preset = STYLE_PRESETS.find((p) => p.id === presetId)
    if (preset) {
      setEffects({ ...preset.options })
      if (activeSong) {
        const styleLabel = preset.badge
        setRemixTitle(`${activeSong.artist || 'Remix'} - ${activeSong.title} (${styleLabel})`)
      }
      if (isPreviewPlaying) {
        void startPreview(preset.options)
      }
    }
  }

  const handleEffectChange = <K extends keyof RemixEffectOptions>(
    field: K,
    val: RemixEffectOptions[K]
  ) => {
    setSelectedPresetId('custom')
    const updated = { ...effects, [field]: val }
    setEffects(updated)
    if (isPreviewPlaying) {
      void startPreview(updated)
    }
  }

  const currentSegment = segments[activeSegmentIndex] || segments[0]

  const handleUpdateSegmentRange = (start: number, end: number) => {
    if (!audioBuffer) return
    const maxDur = audioBuffer.duration
    const safeStart = Math.max(0, Math.min(start, maxDur - 0.5))
    const safeEnd = Math.max(safeStart + 0.5, Math.min(end, maxDur))

    const updated = [...segments]
    updated[activeSegmentIndex] = {
      ...updated[activeSegmentIndex],
      startSec: Math.round(safeStart * 10) / 10,
      endSec: Math.round(safeEnd * 10) / 10
    }
    setSegments(updated)

    if (isPreviewPlaying) {
      stopPreview()
    }
  }

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioBuffer || !currentSegment) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const clickSec = ratio * audioBuffer.duration

    if (waveformClickTarget === 'start') {
      const nextEnd = clickSec >= currentSegment.endSec ? Math.min(audioBuffer.duration, clickSec + 15) : currentSegment.endSec
      handleUpdateSegmentRange(clickSec, nextEnd)
      setWaveformClickTarget('end')
    } else {
      const nextStart = clickSec <= currentSegment.startSec ? Math.max(0, clickSec - 15) : currentSegment.startSec
      handleUpdateSegmentRange(nextStart, clickSec)
      setWaveformClickTarget('start')
    }
  }

  const handleAddSegment = () => {
    if (!audioBuffer) return
    const maxDur = audioBuffer.duration
    const lastSeg = segments[segments.length - 1]
    const newStart = lastSeg ? Math.min(lastSeg.endSec + 1, Math.max(0, maxDur - 10)) : 0
    const newEnd = Math.min(newStart + 25, maxDur)

    const newSeg: RemixSegment = {
      id: 'seg_' + Date.now(),
      name: `Cut ${segments.length + 1}`,
      startSec: Math.round(newStart),
      endSec: Math.round(newEnd)
    }
    setSegments([...segments, newSeg])
    setActiveSegmentIndex(segments.length)
  }

  const handleRemoveSegment = (index: number) => {
    if (segments.length <= 1) return
    const updated = segments.filter((_, idx) => idx !== index)
    setSegments(updated)
    setActiveSegmentIndex(Math.max(0, index - 1))
  }

  const buildEffectsGraph = (
    ctx: BaseAudioContext,
    source: AudioBufferSourceNode,
    opts: RemixEffectOptions
  ) => {
    source.playbackRate.value = opts.speed

    const lpFilter = ctx.createBiquadFilter()
    lpFilter.type = 'lowpass'
    lpFilter.frequency.value = opts.lowpassFreq

    const bassFilter = ctx.createBiquadFilter()
    bassFilter.type = 'lowshelf'
    bassFilter.frequency.value = 100
    bassFilter.gain.value = opts.bassBoostDb

    const midFilter = ctx.createBiquadFilter()
    midFilter.type = 'peaking'
    midFilter.frequency.value = 1200
    midFilter.Q.value = 1.0
    midFilter.gain.value = opts.midDb

    const trebleFilter = ctx.createBiquadFilter()
    trebleFilter.type = 'highshelf'
    trebleFilter.frequency.value = 8000
    trebleFilter.gain.value = opts.trebleDb

    let postFilterNode: AudioNode = trebleFilter
    if (opts.distortionDrive > 0.04) {
      const shaper = ctx.createWaveShaper()
      shaper.curve = makeDistortionCurve(opts.distortionDrive * 50) as any
      shaper.oversample = '4x'
      trebleFilter.connect(shaper)
      postFilterNode = shaper
    }

    const dryGain = ctx.createGain()
    dryGain.gain.value = 1.0

    const wetGain = ctx.createGain()
    wetGain.gain.value = opts.reverbIntensity

    const delay = ctx.createDelay()
    delay.delayTime.value = 0.045
    const feedback = ctx.createGain()
    feedback.gain.value = 0.35

    delay.connect(feedback)
    feedback.connect(delay)
    delay.connect(wetGain)

    const masterGain = ctx.createGain()
    masterGain.gain.value = 0.92

    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -2
    limiter.knee.value = 10
    limiter.ratio.value = 8
    limiter.attack.value = 0.004
    limiter.release.value = 0.12

    source.connect(lpFilter)
    lpFilter.connect(bassFilter)
    bassFilter.connect(midFilter)
    midFilter.connect(trebleFilter)

    postFilterNode.connect(dryGain)
    postFilterNode.connect(delay)

    dryGain.connect(masterGain)
    wetGain.connect(masterGain)
    masterGain.connect(limiter)
    limiter.connect(ctx.destination)
  }

  const startPreview = async (customOpts?: RemixEffectOptions) => {
    if (!audioBuffer) return
    stopPreview()

    const opts = customOpts || effects
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AudioCtxClass()
    previewCtxRef.current = ctx

    if (ctx.state === 'suspended') {
      await ctx.resume()
    }

    const slicedBuffer = createSlicedBuffer(ctx, audioBuffer, segments)
    if (!slicedBuffer) return

    const source = ctx.createBufferSource()
    source.buffer = slicedBuffer
    source.loop = isLoopingRef.current
    previewSourceRef.current = source

    buildEffectsGraph(ctx, source, opts)

    source.onended = () => {
      if (!isLoopingRef.current && previewSourceRef.current === source) {
        stopPreview()
      }
    }

    source.start(0)
    setIsPreviewPlaying(true)
    previewStartTimestampRef.current = Date.now()

    const totalSlicedDuration = Math.max(0.1, slicedBuffer.duration / opts.speed)

    previewTimerRef.current = window.setInterval(() => {
      const elapsed = (Date.now() - previewStartTimestampRef.current) / 1000
      if (!isLoopingRef.current && elapsed >= totalSlicedDuration) {
        stopPreview()
      } else {
        setPreviewProgressSec(elapsed % totalSlicedDuration)
      }
    }, 80)
  }

  const togglePreview = () => {
    if (isPreviewPlaying) {
      stopPreview()
    } else {
      void startPreview()
    }
  }

  const handleExportRemix = async () => {
    if (!audioBuffer) return
    setIsExporting(true)

    try {
      const opts = effects
      const slicedDur = calculateTotalSegmentsDuration(segments)
      const outputDuration = Math.max(1, slicedDur / opts.speed)

      const offlineCtx = new OfflineAudioContext(
        audioBuffer.numberOfChannels,
        Math.ceil(outputDuration * audioBuffer.sampleRate),
        audioBuffer.sampleRate
      )

      const slicedBuffer = createSlicedBuffer(offlineCtx, audioBuffer, segments)
      if (!slicedBuffer) {
        setIsExporting(false)
        return
      }

      const source = offlineCtx.createBufferSource()
      source.buffer = slicedBuffer
      buildEffectsGraph(offlineCtx, source, opts)

      source.start(0)

      const renderedBuffer = await offlineCtx.startRendering()
      const wavArrayBuffer = audioBufferToWav(renderedBuffer)
      const finalFilename = remixTitle.trim() ? remixTitle.trim() : 'Remix Track'

      if (window.api && window.api.saveRemixFile) {
        const res = await window.api.saveRemixFile({
          filename: finalFilename,
          buffer: wavArrayBuffer,
          folderPath: currentFolder
        })

        if (res && res.success) {
          setIsExporting(false)
          setIsExportModalOpen(false)
          setExportSuccessMessage({
            text: `Saved "${res.filename}" to ${currentFolder}`,
            filename: res.filename || finalFilename,
            filePath: res.filePath
          })
          onRemixSaved(res.filename, res.filePath)
        } else {
          setLoadError('Failed to save remix: ' + (res?.error || 'Unknown error'))
          setIsExporting(false)
        }
      } else {
        setLoadError('File saving requires the Switch desktop app.')
        setIsExporting(false)
      }
    } catch (err: any) {
      console.error('Error rendering remix:', err)
      setLoadError('Error rendering remix: ' + (err?.message || String(err)))
      setIsExporting(false)
    }
  }

  const totalCutDuration = calculateTotalSegmentsDuration(segments)

  return (
    <div className="remix-lab-container">
      {/* Header & Track Selector */}
      <div className="remix-header-card">
        <div className="remix-header-left">
          <div>
            <h1 className="remix-title">Remix Lab</h1>
            <p className="remix-subtitle">
              Trim sections, adjust speed and EQ, preview in real time, and export WAV files.
            </p>
          </div>
        </div>

        <div className="remix-track-picker-wrap" ref={trackDropdownRef}>
          <span className="picker-label">Source Track</span>
          <button
            type="button"
            className={`remix-track-picker-btn ${isTrackDropdownOpen ? 'open' : ''}`}
            onClick={() => setIsTrackDropdownOpen(!isTrackDropdownOpen)}
            title="Select audio track to remix"
          >
            <div className="picker-btn-track-info">
              <MusicIcon size={14} color="var(--accent-primary)" />
              <span className="picker-btn-title">
                {activeSong ? `${activeSong.title} — ${activeSong.artist}` : 'Select a track...'}
              </span>
              {activeSong && (
                <span className="picker-btn-badge">{activeSong.extension.toUpperCase()}</span>
              )}
            </div>
            <ChevronDownIcon
              size={14}
              className={`picker-chevron ${isTrackDropdownOpen ? 'rotated' : ''}`}
            />
          </button>

          {isTrackDropdownOpen && (
            <div className="remix-track-popover">
              <div className="track-popover-search">
                <SearchIcon size={14} color="var(--text-muted)" />
                <input
                  type="text"
                  placeholder="Search library..."
                  value={trackSearchQuery}
                  onChange={(e) => setTrackSearchQuery(e.target.value)}
                  autoFocus
                />
                {trackSearchQuery && (
                  <button
                    type="button"
                    className="track-search-clear"
                    onClick={() => setTrackSearchQuery('')}
                  >
                    <CloseIcon size={12} />
                  </button>
                )}
              </div>

              <div className="track-popover-list">
                {filteredSongs.length === 0 ? (
                  <div className="track-popover-empty">No matching tracks found</div>
                ) : (
                  filteredSongs.map((s) => {
                    const isSelected = s.id === (activeSong?.id || selectedSongId)
                    return (
                      <div
                        key={s.id}
                        className={`track-popover-item ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedSongId(s.id)
                          setIsTrackDropdownOpen(false)
                          setTrackSearchQuery('')
                        }}
                      >
                        <div className="track-item-left">
                          <div className={`track-item-indicator ${isSelected ? 'active' : ''}`} />
                          <div className="track-item-titles">
                            <span className="track-item-title">{s.title}</span>
                            <span className="track-item-artist">{s.artist}</span>
                          </div>
                        </div>
                        <div className="track-item-right">
                          <span className="track-ext-tag">{s.extension.toUpperCase()}</span>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {loadError && (
        <div
          className="remix-success-banner"
          style={{
            borderColor: 'rgba(239, 68, 68, 0.4)',
            background: 'rgba(239, 68, 68, 0.08)'
          }}
        >
          <div className="success-banner-content">
            <CloseIcon size={18} color="#ef4444" />
            <div>
              <span className="success-banner-title" style={{ color: '#fca5a5' }}>
                Audio Load Issue
              </span>
              <span className="success-banner-sub">{loadError}</span>
            </div>
          </div>
          <button type="button" className="close-banner-btn" onClick={() => setLoadError(null)}>
            <CloseIcon size={14} />
          </button>
        </div>
      )}

      {/* Export Success Banner */}
      {exportSuccessMessage && (
        <div className="remix-success-banner">
          <div className="success-banner-content">
            <CheckIcon size={18} color="#10b981" />
            <div>
              <span className="success-banner-title">Remix Saved</span>
              <span className="success-banner-sub">{exportSuccessMessage.text}</span>
            </div>
          </div>
          <div className="success-banner-actions">
            <button
              type="button"
              className="banner-listen-now-btn"
              onClick={() => {
                const match = songs.find(
                  (s) =>
                    s.filename === exportSuccessMessage.filename ||
                    (exportSuccessMessage.filePath && s.path === exportSuccessMessage.filePath)
                )
                if (match) {
                  onPlaySong(match)
                } else if (activeSong) {
                  onPlaySong(activeSong)
                }
              }}
            >
              <span>Play Remix</span>
            </button>
            <button
              type="button"
              className="close-banner-btn"
              onClick={() => setExportSuccessMessage(null)}
            >
              <CloseIcon size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Workbench Grid */}
      <div className="remix-workbench-grid">
        <div className="remix-main-card">
          <div className="remix-card-header">
            <div className="section-title-wrap">
              <h3 className="section-heading">Waveform & Cuts</h3>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="add-segment-btn"
                onClick={() => setWaveformClickTarget((t) => (t === 'start' ? 'end' : 'start'))}
                title="Choose which handle moves when clicking the waveform"
              >
                Click sets: {waveformClickTarget === 'start' ? 'Start (A)' : 'End (B)'}
              </button>
              <div className="segment-total-badge">
                <span>Output:</span>
                <strong>{formatTime(totalCutDuration / effects.speed)}</strong>
              </div>
            </div>
          </div>

          <div
            className="waveform-scrubber-stage"
            onClick={handleWaveformClick}
            style={{ cursor: audioBuffer ? 'crosshair' : 'default' }}
            title="Click on the waveform to move Cut Point A or B"
          >
            {isLoadingBuffer ? (
              <div className="waveform-loading-state">
                <span className="spinner-dot" />
                <span>Decoding audio waveform...</span>
              </div>
            ) : !audioBuffer ? (
              <div className="waveform-loading-state">
                <span>Select an audio track above to load its waveform</span>
              </div>
            ) : (
              <div className="waveform-display-box">
                <svg
                  className="waveform-svg"
                  viewBox={`0 0 ${Math.max(1, wavePeaks.length) * 4} 80`}
                  preserveAspectRatio="none"
                >
                  {wavePeaks.map((peak, idx) => {
                    const h = Math.max(4, peak * 75)
                    const y = (80 - h) / 2
                    const totalDur = audioBuffer?.duration || 1
                    const timeAtPeak = (idx / wavePeaks.length) * totalDur
                    const isInActiveSegment =
                      currentSegment &&
                      timeAtPeak >= currentSegment.startSec &&
                      timeAtPeak <= currentSegment.endSec

                    return (
                      <rect
                        key={idx}
                        x={idx * 4}
                        y={y}
                        width="2.6"
                        height={h}
                        rx="1.3"
                        fill={
                          isInActiveSegment ? 'var(--accent-primary)' : 'rgba(255,255,255,0.18)'
                        }
                      />
                    )
                  })}
                </svg>

                {isPreviewPlaying && audioBuffer && (
                  <div
                    className="preview-playhead"
                    style={{
                      left: `${Math.min(100, (previewProgressSec / Math.max(0.1, calculateTotalSegmentsDuration(segments) / effects.speed)) * 100)}%`
                    }}
                  />
                )}
              </div>
            )}

            <div className="waveform-time-labels">
              <span>0:00</span>
              <span>{audioBuffer ? formatTime(audioBuffer.duration) : '--:--'}</span>
            </div>
          </div>

          {currentSegment && audioBuffer && (
            <div className="active-segment-controls">
              <div className="segment-meta-row">
                <div className="segment-name-wrap">
                  <span className="point-indicator point-a">A</span>
                  <span className="point-label">
                    Start: <strong>{formatTime(currentSegment.startSec)}</strong>
                  </span>
                </div>
                <div className="segment-name-wrap">
                  <span className="point-indicator point-b">B</span>
                  <span className="point-label">
                    End: <strong>{formatTime(currentSegment.endSec)}</strong>
                  </span>
                </div>
              </div>

              <div className="points-sliders-row">
                <div className="point-slider-col">
                  <span className="slider-small-tag">Start Point</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, currentSegment.endSec - 0.5)}
                    step={0.5}
                    value={currentSegment.startSec}
                    onChange={(e) =>
                      handleUpdateSegmentRange(parseFloat(e.target.value), currentSegment.endSec)
                    }
                    className="sound-range-input"
                  />
                </div>

                <div className="point-slider-col">
                  <span className="slider-small-tag">End Point</span>
                  <input
                    type="range"
                    min={Math.min(audioBuffer.duration, currentSegment.startSec + 0.5)}
                    max={audioBuffer.duration}
                    step={0.5}
                    value={currentSegment.endSec}
                    onChange={(e) =>
                      handleUpdateSegmentRange(currentSegment.startSec, parseFloat(e.target.value))
                    }
                    className="sound-range-input"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="segments-cluster">
            <div className="segments-header-row">
              <span className="sound-section-tag">Clips ({segments.length})</span>
              <button
                type="button"
                className="add-segment-btn"
                onClick={handleAddSegment}
                disabled={!audioBuffer}
              >
                + Add Clip
              </button>
            </div>

            <div className="segments-chips-list">
              {segments.map((seg, idx) => (
                <div
                  key={seg.id}
                  className={`segment-chip ${activeSegmentIndex === idx ? 'active' : ''}`}
                  onClick={() => setActiveSegmentIndex(idx)}
                >
                  <span className="segment-chip-title">{seg.name}</span>
                  <span className="segment-chip-time">
                    {formatTime(seg.startSec)} – {formatTime(seg.endSec)} (
                    {Math.round(seg.endSec - seg.startSec)}s)
                  </span>
                  {segments.length > 1 && (
                    <button
                      type="button"
                      className="delete-seg-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleRemoveSegment(idx)
                      }}
                      title="Remove clip"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Effects Panel */}
        <div className="remix-side-card">
          <div className="remix-card-header">
            <div className="section-title-wrap">
              <h3 className="section-heading">Sound Presets & Tuning</h3>
            </div>
          </div>

          <div className="style-presets-grid">
            {STYLE_PRESETS.map((preset) => (
              <div
                key={preset.id}
                className={`style-preset-card ${selectedPresetId === preset.id ? 'active-style' : ''}`}
                onClick={() => handleSelectPreset(preset.id)}
              >
                <div className="style-card-top">
                  <span
                    className="style-badge"
                    style={{
                      backgroundColor: `${preset.color}18`,
                      color: preset.color,
                      borderColor: `${preset.color}40`
                    }}
                  >
                    {preset.badge}
                  </span>
                  {selectedPresetId === preset.id && (
                    <CheckIcon size={14} color="var(--accent-primary)" />
                  )}
                </div>
                <span className="style-card-name">{preset.name}</span>
                <span className="style-card-tagline">{preset.tagline}</span>
              </div>
            ))}
          </div>

          <div className="fine-tuning-panel">
            <span className="sound-section-tag">Effect Parameters</span>

            <div className="dial-row">
              <div className="dial-meta">
                <span className="dial-label">Speed & Pitch</span>
                <span className="dial-val">{effects.speed.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.02}
                value={effects.speed}
                onChange={(e) => handleEffectChange('speed', parseFloat(e.target.value))}
                className="sound-range-input"
              />
            </div>

            <div className="dial-row">
              <div className="dial-meta">
                <span className="dial-label">Bass (100 Hz)</span>
                <span className="dial-val">
                  {effects.bassBoostDb > 0 ? `+${effects.bassBoostDb}` : effects.bassBoostDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-10}
                max={16}
                step={1}
                value={effects.bassBoostDb}
                onChange={(e) => handleEffectChange('bassBoostDb', parseFloat(e.target.value))}
                className="sound-range-input"
              />
            </div>

            <div className="dial-row">
              <div className="dial-meta">
                <span className="dial-label">Treble (8 kHz)</span>
                <span className="dial-val">
                  {effects.trebleDb > 0 ? `+${effects.trebleDb}` : effects.trebleDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={effects.trebleDb}
                onChange={(e) => handleEffectChange('trebleDb', parseFloat(e.target.value))}
                className="sound-range-input"
              />
            </div>

            <div className="dial-row">
              <div className="dial-meta">
                <span className="dial-label">Low-Pass Cutoff</span>
                <span className="dial-val">
                  {effects.lowpassFreq >= 19500 ? 'Open' : `${(effects.lowpassFreq / 1000).toFixed(1)} kHz`}
                </span>
              </div>
              <input
                type="range"
                min={1200}
                max={20000}
                step={200}
                value={effects.lowpassFreq}
                onChange={(e) => handleEffectChange('lowpassFreq', parseFloat(e.target.value))}
                className="sound-range-input"
              />
            </div>

            <div className="dial-row">
              <div className="dial-meta">
                <span className="dial-label">Reverb Mix</span>
                <span className="dial-val">{Math.round(effects.reverbIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.9}
                step={0.05}
                value={effects.reverbIntensity}
                onChange={(e) => handleEffectChange('reverbIntensity', parseFloat(e.target.value))}
                className="sound-range-input"
              />
            </div>

            <div className="dial-row">
              <div className="dial-meta">
                <span className="dial-label">Overdrive</span>
                <span className="dial-val">{Math.round(effects.distortionDrive * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.05}
                value={effects.distortionDrive}
                onChange={(e) => handleEffectChange('distortionDrive', parseFloat(e.target.value))}
                className="sound-range-input"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="remix-action-footer">
        <div className="footer-left-info">
          <MusicIcon size={18} color="var(--accent-primary)" />
          <div>
            <span className="footer-song-title">
              {activeSong ? `${activeSong.title} — ${activeSong.artist}` : 'No track selected'}
            </span>
            <span className="footer-song-sub">
              {segments.length} clip{segments.length > 1 ? 's' : ''} •{' '}
              {formatTime(totalCutDuration / effects.speed)} •{' '}
              {STYLE_PRESETS.find((p) => p.id === selectedPresetId)?.name || 'Custom'}
            </span>
          </div>
        </div>

        <div className="footer-controls-group">
          <button
            type="button"
            className={`preview-loop-btn ${isLoopingPreview ? 'active' : ''}`}
            onClick={() => setIsLoopingPreview(!isLoopingPreview)}
            title="Loop Preview"
          >
            <span>Loop</span>
          </button>

          <button
            type="button"
            className={`preview-play-btn ${isPreviewPlaying ? 'playing' : ''}`}
            onClick={togglePreview}
            disabled={!audioBuffer || isLoadingBuffer}
          >
            {isPreviewPlaying ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
            <span>{isPreviewPlaying ? 'Stop' : 'Preview'}</span>
          </button>

          <button
            type="button"
            className="export-save-btn"
            onClick={() => setIsExportModalOpen(true)}
            disabled={!audioBuffer || isLoadingBuffer}
          >
            <SparklesIcon size={16} />
            <span>Export WAV</span>
          </button>
        </div>
      </div>

      {/* Export Modal */}
      {isExportModalOpen && (
        <div className="modal-backdrop" onClick={() => !isExporting && setIsExportModalOpen(false)}>
          <div className="modal-card export-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title-group">
                <div>
                  <h3 className="modal-title">Export Remix Track</h3>
                  <p className="modal-subtitle">Saves a 16-bit WAV file directly to your library folder</p>
                </div>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => !isExporting && setIsExportModalOpen(false)}
                disabled={isExporting}
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <div className="export-modal-body">
              <div className="export-field-group">
                <label className="export-field-label">Filename</label>
                <input
                  type="text"
                  value={remixTitle}
                  onChange={(e) => setRemixTitle(e.target.value)}
                  className="export-text-input"
                  placeholder="Enter remix filename..."
                  disabled={isExporting}
                  autoFocus
                />
              </div>

              <div className="export-summary-box">
                <div className="summary-row">
                  <span className="summary-key">Source:</span>
                  <span className="summary-val">{activeSong?.title}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-key">Style:</span>
                  <span className="summary-val">
                    {STYLE_PRESETS.find((p) => p.id === selectedPresetId)?.name}
                  </span>
                </div>
                <div className="summary-row">
                  <span className="summary-key">Duration:</span>
                  <span className="summary-val">{formatTime(totalCutDuration / effects.speed)}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-key">Folder:</span>
                  <span className="summary-val mono">{currentFolder}</span>
                </div>
              </div>

              <button
                type="button"
                className="confirm-export-btn"
                onClick={handleExportRemix}
                disabled={isExporting}
              >
                {isExporting ? (
                  <>
                    <span className="spinner-dot" />
                    <span>Rendering WAV...</span>
                  </>
                ) : (
                  <>
                    <CheckIcon size={16} />
                    <span>Save to Library</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function createSlicedBuffer(
  ctx: BaseAudioContext,
  sourceBuffer: AudioBuffer,
  segments: RemixSegment[]
): AudioBuffer | null {
  if (segments.length === 0) return null

  const sampleRate = sourceBuffer.sampleRate
  const channels = sourceBuffer.numberOfChannels

  let totalSamples = 0
  const segmentSampleRanges = segments.map((seg) => {
    const startSample = Math.max(0, Math.floor(seg.startSec * sampleRate))
    const endSample = Math.min(sourceBuffer.length, Math.floor(seg.endSec * sampleRate))
    const length = Math.max(0, endSample - startSample)
    totalSamples += length
    return { startSample, endSample, length }
  })

  if (totalSamples <= 0) return null

  const newBuffer = ctx.createBuffer(channels, totalSamples, sampleRate)

  for (let ch = 0; ch < channels; ch++) {
    const srcData = sourceBuffer.getChannelData(ch)
    const dstData = newBuffer.getChannelData(ch)

    let dstOffset = 0
    segmentSampleRanges.forEach(({ startSample, length }) => {
      if (length > 0) {
        dstData.set(srcData.subarray(startSample, startSample + length), dstOffset)
        dstOffset += length
      }
    })
  }

  return newBuffer
}

function calculateTotalSegmentsDuration(segments: RemixSegment[]): number {
  return segments.reduce((acc, s) => acc + Math.max(0, s.endSec - s.startSec), 0)
}

function makeDistortionCurve(amount = 20): Float32Array {
  const k = typeof amount === 'number' ? amount : 20
  const n_samples = 44100
  const curve = new Float32Array(n_samples)
  const deg = Math.PI / 180
  for (let i = 0; i < n_samples; ++i) {
    const x = (i * 2) / n_samples - 1
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x))
  }
  return curve
}
