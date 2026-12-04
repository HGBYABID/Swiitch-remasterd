import { useState, useEffect } from 'react'
import { audioEngine, EQ_PRESETS, EQ_BAND_LABELS } from '../audioEngine'
import { AmbientChannelId, AmbientSoundPreferences, SongItem } from '../types'
import { DEFAULT_AMBIENT_PREFERENCES } from '../themes'
import { AMBIENT_CHANNELS } from '../utils/ambientSoundscapes'
import { EqualizerIcon, CloseIcon, PlayIcon, PauseIcon } from './Icons'

interface SoundSettingsProps {
  isOpen: boolean
  onClose: () => void
  playbackRate: number
  onPlaybackRateChange: (rate: number) => void
  preservesPitch: boolean
  onPreservesPitchChange: (preserve: boolean) => void
  onSettingsChanged?: () => void
  currentSong?: SongItem | null
  isPlaying?: boolean
  onTogglePlayPause?: () => void
  ambientPreferences?: AmbientSoundPreferences
  onChangeAmbientPreferences?: (prefs: AmbientSoundPreferences) => void
}

export function SoundSettings({
  isOpen,
  onClose,
  playbackRate,
  onPlaybackRateChange,
  preservesPitch,
  onPreservesPitchChange,
  onSettingsChanged,
  currentSong,
  isPlaying,
  onTogglePlayPause,
  ambientPreferences = DEFAULT_AMBIENT_PREFERENCES,
  onChangeAmbientPreferences
}: SoundSettingsProps) {
  const [bands, setBands] = useState<[number, number, number, number, number]>([
    ...audioEngine.currentBands
  ])
  const [currentPreset, setCurrentPreset] = useState<string>(audioEngine.currentPreset)
  const [bassBoost, setBassBoost] = useState<number>(audioEngine.bassBoostDb)
  const [pan, setPan] = useState<number>(audioEngine.pan)
  const [spatialEnabled, setSpatialEnabled] = useState<boolean>(audioEngine.spatialEnabled)
  const [spatialIntensity, setSpatialIntensity] = useState<number>(audioEngine.spatialIntensity)
  const [activeTab, setActiveTab] = useState<'eq' | 'effects' | 'playback' | 'ambience'>('eq')

  useEffect(() => {
    if (isOpen) {
      setBands([...audioEngine.currentBands])
      setCurrentPreset(audioEngine.currentPreset)
      setBassBoost(audioEngine.bassBoostDb)
      setPan(audioEngine.pan)
      setSpatialEnabled(audioEngine.spatialEnabled)
      setSpatialIntensity(audioEngine.spatialIntensity)
    }
  }, [isOpen])

  if (!isOpen) return null

  const notifyChange = () => {
    if (onSettingsChanged) onSettingsChanged()
  }

  const handleBandChange = (index: number, val: number) => {
    const updated = [...bands] as [number, number, number, number, number]
    updated[index] = val
    setBands(updated)
    setCurrentPreset('custom')
    audioEngine.setBandGain(index, val)
    void audioEngine.resume()
    notifyChange()
  }

  const handlePresetSelect = (presetName: string) => {
    audioEngine.setPreset(presetName)
    setCurrentPreset(presetName)
    setBands([...audioEngine.currentBands])
    void audioEngine.resume()
    notifyChange()
  }

  const handleResetEq = () => {
    audioEngine.resetEq()
    setCurrentPreset('flat')
    setBands([0, 0, 0, 0, 0])
    notifyChange()
  }

  const handleBassBoostChange = (val: number) => {
    setBassBoost(val)
    audioEngine.setBassBoost(val)
    void audioEngine.resume()
    notifyChange()
  }

  const handlePanChange = (val: number) => {
    setPan(val)
    audioEngine.setPan(val)
    void audioEngine.resume()
    notifyChange()
  }

  const handleSpatialToggle = (checked: boolean) => {
    setSpatialEnabled(checked)
    audioEngine.setSpatial(checked, spatialIntensity)
    void audioEngine.resume()
    notifyChange()
  }

  const handleSpatialIntensityChange = (val: number) => {
    setSpatialIntensity(val)
    audioEngine.setSpatial(spatialEnabled, val)
    notifyChange()
  }

  const handleResetAll = () => {
    handleResetEq()
    handleBassBoostChange(0)
    handlePanChange(0)
    handleSpatialToggle(false)
    onPlaybackRateChange(1.0)
    onPreservesPitchChange(true)
    if (onChangeAmbientPreferences) {
      onChangeAmbientPreferences(DEFAULT_AMBIENT_PREFERENCES)
    }
    notifyChange()
  }

  const activeAmbientCount = Object.values(ambientPreferences.channels).filter(
    (c) => c.enabled
  ).length

  const toggleAmbientChannel = (id: AmbientChannelId) => {
    if (!onChangeAmbientPreferences) return
    const cur = ambientPreferences.channels[id]
    onChangeAmbientPreferences({
      ...ambientPreferences,
      channels: {
        ...ambientPreferences.channels,
        [id]: { ...cur, enabled: !cur.enabled }
      }
    })
  }

  const updateAmbientChannelVolume = (id: AmbientChannelId, volume: number) => {
    if (!onChangeAmbientPreferences) return
    const cur = ambientPreferences.channels[id]
    onChangeAmbientPreferences({
      ...ambientPreferences,
      channels: {
        ...ambientPreferences.channels,
        [id]: { ...cur, enabled: volume > 0 ? true : cur.enabled, volume }
      }
    })
  }

  const applyAmbientPreset = (preset: 'off' | 'rainStudy' | 'brownFocus' | 'cozyHearth') => {
    if (!onChangeAmbientPreferences) return
    const next = {
      ...DEFAULT_AMBIENT_PREFERENCES,
      masterVolume: ambientPreferences.masterVolume,
      channels: {
        brown: { ...DEFAULT_AMBIENT_PREFERENCES.channels.brown },
        pink: { ...DEFAULT_AMBIENT_PREFERENCES.channels.pink },
        rain: { ...DEFAULT_AMBIENT_PREFERENCES.channels.rain },
        fireplace: { ...DEFAULT_AMBIENT_PREFERENCES.channels.fireplace },
        binaural: { ...DEFAULT_AMBIENT_PREFERENCES.channels.binaural }
      }
    }
    if (preset === 'rainStudy') {
      next.channels.rain = { enabled: true, volume: 0.72 }
      next.channels.brown = { enabled: true, volume: 0.35 }
    } else if (preset === 'brownFocus') {
      next.channels.brown = { enabled: true, volume: 0.7 }
      next.channels.binaural = { enabled: true, volume: 0.3 }
    } else if (preset === 'cozyHearth') {
      next.channels.fireplace = { enabled: true, volume: 0.75 }
      next.channels.rain = { enabled: true, volume: 0.4 }
    }
    onChangeAmbientPreferences(next)
  }

  return (
    <div className="modal-backdrop sound-modal-backdrop" onClick={onClose}>
      <div
        className="modal-card sound-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Audio Settings"
      >
        <div className="modal-header sound-modal-header">
          <div className="modal-title-group">
            <div className="sound-modal-icon-badge">
              <EqualizerIcon size={18} color="var(--accent-primary)" />
            </div>
            <div>
              <h2 className="modal-title">Audio Settings</h2>
              <p className="modal-subtitle">
                {currentSong ? `${currentSong.title} — ${currentSong.artist}` : 'Equalizer, balance, and speed'}
              </p>
            </div>
          </div>
          <div className="sound-header-actions">
            {onTogglePlayPause && (
              <button
                type="button"
                className="sound-reset-all-btn"
                onClick={onTogglePlayPause}
                title={isPlaying ? 'Pause playback' : 'Start playback'}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                {isPlaying ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
            )}
            <button
              type="button"
              className="sound-reset-all-btn"
              onClick={handleResetAll}
              title="Reset all controls"
            >
              Reset
            </button>
            <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
              <CloseIcon size={16} />
            </button>
          </div>
        </div>

        <div className="sound-modal-tabs">
          <button
            type="button"
            className={`sound-tab-pill ${activeTab === 'eq' ? 'active' : ''}`}
            onClick={() => setActiveTab('eq')}
          >
            <span>Equalizer</span>
          </button>
          <button
            type="button"
            className={`sound-tab-pill ${activeTab === 'effects' ? 'active' : ''}`}
            onClick={() => setActiveTab('effects')}
          >
            <span>Stereo & Room</span>
          </button>
          <button
            type="button"
            className={`sound-tab-pill ${activeTab === 'playback' ? 'active' : ''}`}
            onClick={() => setActiveTab('playback')}
          >
            <span>Speed & Pitch</span>
          </button>
          <button
            type="button"
            className={`sound-tab-pill ${activeTab === 'ambience' ? 'active' : ''}`}
            onClick={() => setActiveTab('ambience')}
          >
            <span>
              Ambience{activeAmbientCount > 0 ? ` (${activeAmbientCount})` : ''}
            </span>
          </button>
        </div>

        <div className="sound-modal-content">
          {activeTab === 'eq' && (
            <div className="sound-tab-panel">
              <div className="eq-presets-cluster">
                <span className="sound-section-tag">Presets</span>
                <div className="eq-presets-scroll">
                  {EQ_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      className={`eq-preset-chip ${currentPreset === p.name ? 'active' : ''}`}
                      onClick={() => handlePresetSelect(p.name)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Horizontal Clean Band Sliders for reliable precision across Linux WebKit */}
              <div className="eq-studio-board eq-horizontal-board">
                {bands.map((gain, idx) => (
                  <div key={EQ_BAND_LABELS[idx]} className="eq-horiz-row">
                    <span className="eq-band-freq-label" style={{ minWidth: '54px' }}>
                      {EQ_BAND_LABELS[idx]}
                    </span>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={gain}
                      onChange={(e) => handleBandChange(idx, Number(e.target.value))}
                      className="sound-range-input"
                      aria-label={`Gain for ${EQ_BAND_LABELS[idx]}`}
                    />
                    <span
                      className={`eq-gain-readout ${gain !== 0 ? 'active' : ''}`}
                      style={{ minWidth: '52px', textAlign: 'right' }}
                    >
                      {gain > 0 ? `+${gain} dB` : `${gain} dB`}
                    </span>
                  </div>
                ))}
              </div>

              <div className="sound-control-card">
                <div className="sound-card-text">
                  <span className="sound-control-title">Sub-Bass Boost (90 Hz)</span>
                  <span className="sound-control-desc">Adds low-end weight</span>
                </div>
                <div className="sound-slider-group">
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={0.5}
                    value={bassBoost}
                    onChange={(e) => handleBassBoostChange(Number(e.target.value))}
                    className="sound-range-input"
                  />
                  <span className="sound-val-badge">+{bassBoost} dB</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'effects' && (
            <div className="sound-tab-panel">
              <div className="sound-control-card">
                <div className="sound-card-header-row">
                  <div>
                    <span className="sound-control-title">Stereo Balance</span>
                    <span className="sound-control-desc">Shift output between left and right channels</span>
                  </div>
                  <button
                    type="button"
                    className="sound-center-btn"
                    onClick={() => handlePanChange(0)}
                  >
                    Center
                  </button>
                </div>
                <div className="sound-pan-slider-wrap">
                  <span className="pan-channel-label">L</span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={pan}
                    onChange={(e) => handlePanChange(Number(e.target.value))}
                    className="sound-range-input"
                  />
                  <span className="pan-channel-label">R</span>
                  <span className="sound-val-badge pan-badge">
                    {pan === 0
                      ? 'Center'
                      : pan < 0
                        ? `L ${Math.round(Math.abs(pan) * 100)}%`
                        : `R ${Math.round(pan * 100)}%`}
                  </span>
                </div>
              </div>

              <div className="sound-control-card">
                <div className="sound-card-header-row">
                  <div>
                    <span className="sound-control-title">Room Reverb</span>
                    <span className="sound-control-desc">Short acoustic delay for a wider room feel</span>
                  </div>
                  <label className="sound-toggle-switch">
                    <input
                      type="checkbox"
                      checked={spatialEnabled}
                      onChange={(e) => handleSpatialToggle(e.target.checked)}
                    />
                    <span className="sound-toggle-knob" />
                  </label>
                </div>

                {spatialEnabled && (
                  <div className="sound-slider-group" style={{ marginTop: '14px' }}>
                    <span className="sound-control-desc" style={{ minWidth: '72px' }}>
                      Mix
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.8}
                      step={0.05}
                      value={spatialIntensity}
                      onChange={(e) => handleSpatialIntensityChange(Number(e.target.value))}
                      className="sound-range-input"
                    />
                    <span className="sound-val-badge">{Math.round(spatialIntensity * 100)}%</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'playback' && (
            <div className="sound-tab-panel">
              <div className="sound-control-card">
                <div className="sound-card-header-row">
                  <div>
                    <span className="sound-control-title">Playback Speed</span>
                    <span className="sound-control-desc">Adjust tempo from 0.5x to 2.5x</span>
                  </div>
                  <span className="sound-val-badge speed-badge">{playbackRate.toFixed(2)}x</span>
                </div>

                <div className="sound-speed-pills-row">
                  {[0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      className={`sound-speed-chip ${playbackRate === rate ? 'active' : ''}`}
                      onClick={() => {
                        onPlaybackRateChange(rate)
                        notifyChange()
                      }}
                    >
                      {rate === 1.0 ? '1.0x' : `${rate}x`}
                    </button>
                  ))}
                </div>

                <div className="sound-slider-group" style={{ marginTop: '14px' }}>
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.05}
                    value={playbackRate}
                    onChange={(e) => {
                      onPlaybackRateChange(Number(e.target.value))
                      notifyChange()
                    }}
                    className="sound-range-input"
                  />
                </div>
              </div>

              <div className="sound-control-card" style={{ marginTop: '12px' }}>
                <div className="sound-card-header-row">
                  <div>
                    <span className="sound-control-title">Preserve Pitch</span>
                    <span className="sound-control-desc">
                      Keep original key when changing playback speed
                    </span>
                  </div>
                  <label className="sound-toggle-switch">
                    <input
                      type="checkbox"
                      checked={preservesPitch}
                      onChange={(e) => {
                        onPreservesPitchChange(e.target.checked)
                        notifyChange()
                      }}
                    />
                    <span className="sound-toggle-knob" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ambience' && onChangeAmbientPreferences && (
            <div className="sound-tab-panel">
              <div className="eq-presets-cluster">
                <span className="sound-section-tag">Quick Mixes</span>
                <div className="eq-presets-scroll">
                  <button
                    type="button"
                    className={`eq-preset-chip ${activeAmbientCount === 0 ? 'active' : ''}`}
                    onClick={() => applyAmbientPreset('off')}
                  >
                    Mute All
                  </button>
                  <button
                    type="button"
                    className="eq-preset-chip"
                    onClick={() => applyAmbientPreset('rainStudy')}
                  >
                    Rainy Study
                  </button>
                  <button
                    type="button"
                    className="eq-preset-chip"
                    onClick={() => applyAmbientPreset('brownFocus')}
                  >
                    Deep Brown + 40Hz
                  </button>
                  <button
                    type="button"
                    className="eq-preset-chip"
                    onClick={() => applyAmbientPreset('cozyHearth')}
                  >
                    Cozy Hearth
                  </button>
                </div>
              </div>

              <div className="sound-control-card">
                <div className="sound-card-header-row">
                  <div>
                    <span className="sound-control-title">Ambience Master Level</span>
                    <span className="sound-control-desc">
                      Plays offline and layers cleanly underneath your music
                    </span>
                  </div>
                  <span className="sound-val-badge">
                    {Math.round(ambientPreferences.masterVolume * 100)}%
                  </span>
                </div>
                <div className="sound-slider-group" style={{ marginTop: '10px' }}>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={ambientPreferences.masterVolume}
                    onChange={(e) =>
                      onChangeAmbientPreferences({
                        ...ambientPreferences,
                        masterVolume: parseFloat(e.target.value)
                      })
                    }
                    className="sound-range-input"
                  />
                </div>
              </div>

              <div className="eq-studio-board eq-horizontal-board">
                {AMBIENT_CHANNELS.map((meta) => {
                  const ch = ambientPreferences.channels[meta.id]
                  return (
                    <div key={meta.id} className="eq-horiz-row" style={{ gap: '12px' }}>
                      <button
                        type="button"
                        className={`eq-preset-chip ${ch.enabled ? 'active' : ''}`}
                        style={{ minWidth: '120px', textAlign: 'left' }}
                        onClick={() => toggleAmbientChannel(meta.id)}
                        title={meta.description}
                      >
                        {ch.enabled ? '● ' : '○ '}
                        {meta.name}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={ch.volume}
                        onChange={(e) =>
                          updateAmbientChannelVolume(meta.id, parseFloat(e.target.value))
                        }
                        className="sound-range-input"
                        aria-label={`${meta.name} volume`}
                      />
                      <span
                        className={`eq-gain-readout ${ch.enabled ? 'active' : ''}`}
                        style={{ minWidth: '44px', textAlign: 'right' }}
                      >
                        {Math.round(ch.volume * 100)}%
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
