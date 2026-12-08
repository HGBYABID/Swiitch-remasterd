import { useMusicStore } from '../store/useMusicStore'
import { useStudyStore } from '../store/useStudyStore'
import { useUIStore } from '../store/useUIStore'
import { formatTime, getTrackVisualTheme } from '../utils/artUtils'
import {
  ChevronDownIcon,
  CloseIcon,
  EqualizerIcon,
  LoopIcon,
  LyricsIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  ShuffleIcon,
  SkipBackIcon,
  SkipForwardIcon,
  VolumeIcon
} from './Icons'

interface BottomPlayerProps {
  onTogglePlay: () => void
  onNext: () => void
  onPrev: () => void
  onSeek: (seconds: number) => void
  onVolumeChange: (volume: number) => void
  onToggleMute: () => void
  onCycleLoop: () => void
}

export function BottomPlayer({
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onCycleLoop
}: BottomPlayerProps) {
  const activeTab = useUIStore((state) => state.activeTab)
  const setActiveTab = useUIStore((state) => state.setActiveTab)
  const isLyricsOpen = useUIStore((state) => state.isLyricsOpen)
  const setIsLyricsOpen = useUIStore((state) => state.setIsLyricsOpen)
  const isMobilePlayerOpen = useUIStore((state) => state.isMobilePlayerOpen)
  const setIsMobilePlayerOpen = useUIStore(
    (state) => state.setIsMobilePlayerOpen
  )
  const setIsSoundSettingsOpen = useUIStore(
    (state) => state.setIsSoundSettingsOpen
  )
  const showBottomPlayer = useStudyStore(
    (state) => state.layoutSettings.showBottomPlayer
  )
  const layoutSettings = useStudyStore((state) => state.layoutSettings)
  const setLayoutSettings = useStudyStore((state) => state.setLayoutSettings)

  const songs = useMusicStore((state) => state.songs)
  const currentSongIndex = useMusicStore((state) => state.currentSongIndex)
  const isPlaying = useMusicStore((state) => state.isPlaying)
  const currentTime = useMusicStore((state) => state.currentTime)
  const duration = useMusicStore((state) => state.duration)
  const volume = useMusicStore((state) => state.volume)
  const isMuted = useMusicStore((state) => state.isMuted)
  const loopMode = useMusicStore((state) => state.loopMode)
  const isShuffle = useMusicStore((state) => state.isShuffle)
  const setIsShuffle = useMusicStore((state) => state.setIsShuffle)

  if (activeTab === 'cinematic' || !showBottomPlayer) return null

  const currentSong =
    currentSongIndex >= 0 && currentSongIndex < songs.length
      ? songs[currentSongIndex]
      : null
  const currentArtTheme = currentSong
    ? getTrackVisualTheme(currentSong.title || currentSong.filename)
    : null

  return (
    <>
      <footer className="docked-floating-player">
        <div
          className="docked-track-meta"
          onClick={() => {
            if (typeof window !== 'undefined' && window.innerWidth <= 768) {
              setIsMobilePlayerOpen(true)
            } else {
              setActiveTab('music')
            }
          }}
        >
        <div
          className={`docked-thumb ${isPlaying ? 'docked-thumb-spin' : ''}`}
          style={{
            background: currentArtTheme
              ? currentArtTheme.bg
              : 'linear-gradient(135deg, var(--accent-primary) 0%, #1e1b4b 100%)'
          }}
        >
          <MusicIcon size={18} color="#ffffff" />
        </div>
        <div className="docked-text">
          <span className="docked-title">
            {currentSong ? currentSong.title : 'No track selected'}
          </span>
          <span className="docked-artist">
            {currentSong ? currentSong.artist : 'Select a song from library'}
          </span>
        </div>
      </div>

      <div className="docked-center-controls">
        <div className="docked-buttons-row">
          <button
            type="button"
            className={`player-sub-btn ${isShuffle ? 'active' : ''}`}
            onClick={() => setIsShuffle(!isShuffle)}
            title={isShuffle ? 'Shuffle enabled' : 'Shuffle disabled'}
          >
            <ShuffleIcon
              size={15}
              color={isShuffle ? 'var(--accent-primary)' : 'currentColor'}
            />
          </button>

          <button
            type="button"
            className="player-main-btn"
            onClick={onPrev}
            title="Previous Track"
          >
            <SkipBackIcon size={17} />
          </button>

          <button
            type="button"
            className="player-play-btn"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
          </button>

          <button
            type="button"
            className="player-main-btn"
            onClick={onNext}
            title="Next Track"
          >
            <SkipForwardIcon size={17} />
          </button>

          <button
            type="button"
            className={`player-sub-btn ${loopMode !== 'none' ? 'active' : ''}`}
            onClick={onCycleLoop}
            title={`Loop: ${loopMode}`}
          >
            <LoopIcon
              size={15}
              mode={loopMode}
              color={
                loopMode !== 'none' ? 'var(--accent-primary)' : 'currentColor'
              }
            />
          </button>
        </div>

        <div className="docked-progress-row">
          <span className="time-label">{formatTime(currentTime)}</span>

          <div
            className="progress-bar-track"
            onClick={(e) => {
              if (!duration) return
              const rect = e.currentTarget.getBoundingClientRect()
              const clickX = e.clientX - rect.left
              const ratio = Math.max(0, Math.min(1, clickX / rect.width))
              onSeek(ratio * duration)
            }}
          >
            <div
              className="progress-fill"
              style={{
                width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%`
              }}
            />
          </div>

          <span className="time-label">{formatTime(duration)}</span>
        </div>
      </div>

      <div className="docked-right-tools">
        <button
          type="button"
          className="player-sub-btn"
          onClick={onToggleMute}
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          <VolumeIcon size={16} volume={volume} muted={isMuted} />
        </button>

        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={isMuted ? 0 : volume}
          onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
          onInput={(e) =>
            onVolumeChange(parseFloat((e.target as HTMLInputElement).value))
          }
          className="docked-volume-slider"
          title={`Volume: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
          aria-label="Volume"
        />

        <button
          type="button"
          className={`player-sub-btn ${isLyricsOpen ? 'active' : ''}`}
          onClick={() => setIsLyricsOpen(!isLyricsOpen)}
          title={isLyricsOpen ? 'Hide Lyrics Panel' : 'Show Lyrics Panel'}
        >
          <LyricsIcon
            size={16}
            color={isLyricsOpen ? 'var(--accent-primary)' : 'currentColor'}
          />
        </button>

        <button
          type="button"
          className="player-sub-btn"
          onClick={() => setIsSoundSettingsOpen(true)}
          title="Sound Settings & Equalizer"
        >
          <EqualizerIcon size={16} />
        </button>

        <button
          type="button"
          className="player-sub-btn"
          onClick={() =>
            setLayoutSettings({ ...layoutSettings, showBottomPlayer: false })
          }
          title="Hide player"
          aria-label="Hide player"
        >
          <ChevronDownIcon size={16} />
        </button>
      </div>
    </footer>

      {isMobilePlayerOpen && (
        <div
          className="mobile-now-playing-backdrop"
          onClick={() => setIsMobilePlayerOpen(false)}
        >
          <div
            className="mobile-now-playing-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mobile-sheet-handle" />
            <div className="mobile-now-playing-header">
              <span>Now Playing</span>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setIsMobilePlayerOpen(false)}
                aria-label="Close"
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <div
              className="mobile-now-playing-art"
              style={{
                background: currentArtTheme
                  ? currentArtTheme.bg
                  : 'linear-gradient(135deg, var(--accent-primary) 0%, #1e1b4b 100%)'
              }}
            >
              <MusicIcon size={46} color="#ffffff" />
            </div>

            <div className="mobile-now-playing-meta">
              <strong>{currentSong ? currentSong.title : 'No track selected'}</strong>
              <span>{currentSong ? currentSong.artist : 'Open Audio Library to pick a track'}</span>
            </div>

            <div className="mobile-now-playing-scrubber">
              <div
                className="progress-bar-track"
                onClick={(e) => {
                  if (!duration) return
                  const rect = e.currentTarget.getBoundingClientRect()
                  const clickX = e.clientX - rect.left
                  const ratio = Math.max(0, Math.min(1, clickX / rect.width))
                  onSeek(ratio * duration)
                }}
              >
                <div
                  className="progress-fill"
                  style={{
                    width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%`
                  }}
                />
              </div>
              <div className="mobile-now-playing-times">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            <div className="mobile-now-playing-controls">
              <button
                type="button"
                className={`player-sub-btn ${isShuffle ? 'active' : ''}`}
                onClick={() => setIsShuffle(!isShuffle)}
              >
                <ShuffleIcon
                  size={18}
                  color={isShuffle ? 'var(--accent-primary)' : 'currentColor'}
                />
              </button>
              <button type="button" className="player-main-btn" onClick={onPrev}>
                <SkipBackIcon size={24} />
              </button>
              <button
                type="button"
                className="player-play-btn mobile-play-lg"
                onClick={onTogglePlay}
              >
                {isPlaying ? <PauseIcon size={24} /> : <PlayIcon size={24} />}
              </button>
              <button type="button" className="player-main-btn" onClick={onNext}>
                <SkipForwardIcon size={24} />
              </button>
              <button
                type="button"
                className={`player-sub-btn ${loopMode !== 'none' ? 'active' : ''}`}
                onClick={onCycleLoop}
              >
                <LoopIcon
                  size={18}
                  mode={loopMode}
                  color={loopMode !== 'none' ? 'var(--accent-primary)' : 'currentColor'}
                />
              </button>
            </div>

            <div className="mobile-now-playing-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setIsMobilePlayerOpen(false)
                  setIsLyricsOpen(!isLyricsOpen)
                }}
              >
                <LyricsIcon size={15} />
                <span>Lyrics</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setIsMobilePlayerOpen(false)
                  setIsSoundSettingsOpen(true)
                }}
              >
                <EqualizerIcon size={15} />
                <span>Sound & EQ</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setIsMobilePlayerOpen(false)
                  setActiveTab('music')
                }}
              >
                <MusicIcon size={15} />
                <span>Library</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
