import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { OnlineMusicTrack, VideoPlayRequest } from '../types'
import {
  downloadTrackToLibrary,
  searchInternetMusic,
  type TrackDownloadChoice
} from '../utils/musicSearchService'
import {
  CheckIcon,
  DownloadIcon,
  MaximizeIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  SearchIcon,
  VideoIcon,
  VolumeIcon,
  XIcon
} from './Icons'

interface VideoPlayProps {
  initialRequest?: VideoPlayRequest | null
  folderPath?: string
  isHollowMode?: boolean
  onDownloadComplete?: () => void
}

const QUICK_SEARCHES = [
  'Lofi study music',
  'Classical music',
  'Synthwave mix',
  'Jazz cafe',
  'Nature sounds',
  'Deep focus'
]

const VIDEO_QUALITIES: Array<{ height: number; label: string; hint: string }> = [
  { height: 360, label: '360p', hint: 'Smallest file' },
  { height: 480, label: '480p', hint: 'Balanced' },
  { height: 720, label: '720p', hint: 'HD' },
  { height: 1080, label: '1080p', hint: 'Full HD' }
]

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

function formatViews(views?: number): string | null {
  if (!views || views <= 0) return null
  if (views >= 1_000_000_000) return `${(views / 1_000_000_000).toFixed(1)}B views`
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M views`
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K views`
  return `${views} views`
}

function isYouTubeTrack(track: OnlineMusicTrack): boolean {
  return track.source === 'youtube'
}

export function VideoPlay({
  initialRequest,
  folderPath,
  isHollowMode,
  onDownloadComplete
}: VideoPlayProps) {
  const [query, setQuery] = useState(initialRequest?.track.title ?? '')
  const [results, setResults] = useState<OnlineMusicTrack[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [activeTrack, setActiveTrack] = useState<OnlineMusicTrack | null>(
    initialRequest?.track ?? null
  )
  const [streamUrl, setStreamUrl] = useState<string | null>(null)
  const [audioStreamUrl, setAudioStreamUrl] = useState<string | null>(null)
  const [playerLoading, setPlayerLoading] = useState(false)
  const [playerError, setPlayerError] = useState<string | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [isMuted, setIsMuted] = useState(false)
  const [soundBlocked, setSoundBlocked] = useState(false)

  const [downloadOpen, setDownloadOpen] = useState(false)
  const [downloadChoice, setDownloadChoice] = useState<string | null>(null)
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const syncAudioRef = useRef<HTMLAudioElement | null>(null)
  const playerShellRef = useRef<HTMLDivElement | null>(null)
  const requestSeqRef = useRef(0)
  const searchSeqRef = useRef(0)

  const playTrack = useCallback(async (track: OnlineMusicTrack) => {
    if (!isYouTubeTrack(track)) return
    if (!window.api?.resolveYoutubeStream) {
      setPlayerError('In-app video playback requires the desktop build.')
      return
    }

    requestSeqRef.current += 1
    const seq = requestSeqRef.current

    videoRef.current?.pause()
    syncAudioRef.current?.pause()

    setActiveTrack(track)
    setPlayerError(null)
    setPlayerLoading(true)
    setStreamUrl(null)
    setAudioStreamUrl(null)
    setCurrentTime(0)
    setDuration(track.durationSec || 0)
    setIsPlaying(false)
    setSoundBlocked(false)
    setDownloadOpen(false)
    setDownloadStatus(null)
    setDownloadError(null)

    try {
      const stream = await window.api.resolveYoutubeStream(
        track.videoUrl || track.audioStreamUrl,
        'video'
      )
      if (seq !== requestSeqRef.current) return
      setStreamUrl(stream.url)
      setAudioStreamUrl(stream.audioUrl ?? null)
    } catch (err: any) {
      if (seq === requestSeqRef.current) {
        setPlayerError(err?.message || 'Could not load this YouTube video.')
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setPlayerLoading(false)
      }
    }
  }, [])

  // Play a video handed over from Discover.
  useEffect(() => {
    if (!initialRequest) return
    setQuery(initialRequest.track.title)
    void playTrack(initialRequest.track)
  }, [initialRequest?.key, initialRequest?.track, playTrack])

  // Debounced YouTube search.
  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed) {
      setResults([])
      setIsSearching(false)
      setSearchError(null)
      return
    }

    searchSeqRef.current += 1
    const seq = searchSeqRef.current
    const controller = new AbortController()

    setIsSearching(true)
    setSearchError(null)

    const timer = window.setTimeout(async () => {
      try {
        const tracks = await searchInternetMusic(trimmed, {
          source: 'youtube',
          signal: controller.signal,
          onPartial: (partial) => {
            if (seq !== searchSeqRef.current || controller.signal.aborted) return
            if (partial.error) {
              setSearchError(partial.error)
              return
            }
            if (partial.tracks.length) {
              setResults(partial.tracks)
            }
          }
        })
        if (seq !== searchSeqRef.current || controller.signal.aborted) return
        setResults(tracks)
      } catch (err: any) {
        if (seq !== searchSeqRef.current || controller.signal.aborted) return
        if (err?.name === 'AbortError') return
        setSearchError(err?.message || 'YouTube search failed.')
      } finally {
        if (seq === searchSeqRef.current && !controller.signal.aborted) {
          setIsSearching(false)
        }
      }
    }, 450)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  useEffect(() => {
    return () => {
      requestSeqRef.current += 1
      videoRef.current?.pause()
      syncAudioRef.current?.pause()
    }
  }, [])

  const syncAudioToVideo = () => {
    const audio = syncAudioRef.current
    const video = videoRef.current
    if (!audio || !video) return
    if (Math.abs(audio.currentTime - video.currentTime) > 0.3) {
      audio.currentTime = video.currentTime
    }
  }

  const handleVideoPlay = () => {
    setIsPlaying(true)
    const audio = syncAudioRef.current
    const video = videoRef.current
    if (!audio || !video) return
    syncAudioToVideo()
    audio.volume = video.volume
    audio.muted = video.muted
    void audio
      .play()
      .then(() => setSoundBlocked(false))
      .catch(() => setSoundBlocked(true))
  }

  const handleVideoPause = () => {
    setIsPlaying(false)
    syncAudioRef.current?.pause()
  }

  const handleTimeUpdate = () => {
    const video = videoRef.current
    if (!video) return
    setCurrentTime(video.currentTime)
    if (!Number.isFinite(duration) || duration <= 0) {
      setDuration(video.duration || 0)
    }
    syncAudioToVideo()
  }

  const handleLoadedMetadata = () => {
    const video = videoRef.current
    if (!video) return
    setDuration(video.duration || 0)
    video.volume = volume
    video.muted = isMuted
  }

  const handleSeek = (value: number) => {
    const video = videoRef.current
    if (!video) return
    video.currentTime = value
    if (syncAudioRef.current) syncAudioRef.current.currentTime = value
    setCurrentTime(value)
  }

  const handleVolume = useCallback((value: number) => {
    const video = videoRef.current
    if (!video) return
    video.volume = value
    video.muted = value === 0
    setVolume(value)
    setIsMuted(value === 0)
    if (syncAudioRef.current) {
      syncAudioRef.current.volume = value
      syncAudioRef.current.muted = value === 0
    }
  }, [])

  const toggleMute = () => {
    const video = videoRef.current
    if (!video) return
    const next = !isMuted
    video.muted = next
    setIsMuted(next)
    if (syncAudioRef.current) syncAudioRef.current.muted = next
  }

  const togglePlay = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      // Keep the audio track starting inside the same user gesture so webview
      // autoplay policies do not leave the video silently muted.
      void video
        .play()
        .then(() => syncAudioRef.current?.play().catch(() => {}))
        .catch(() => {})
    } else {
      video.pause()
    }
  }, [])

  // Media keys while a video is loaded. Capture phase makes these win over
  // the global music shortcuts in App; when no video is loaded the event
  // falls through so Space still controls the music player.
  useEffect(() => {
    const handleMediaKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      ) {
        return
      }

      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      const video = videoRef.current
      if (!video) return

      if (event.code === 'Space') {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) togglePlay()
        return
      }

      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        event.stopPropagation()
        const step = event.key === 'ArrowUp' ? 0.05 : -0.05
        handleVolume(Math.min(1, Math.max(0, video.volume + step)))
      }
    }

    window.addEventListener('keydown', handleMediaKeyDown, true)
    return () => window.removeEventListener('keydown', handleMediaKeyDown, true)
  }, [togglePlay, handleVolume])

  const toggleFullscreen = () => {
    const shell = playerShellRef.current
    if (!shell) return
    if (document.fullscreenElement) {
      void document.exitFullscreen()
    } else {
      void shell.requestFullscreen?.()
    }
  }

  const activeVideoUrl = activeTrack?.videoUrl || activeTrack?.audioStreamUrl || ''

  const runDownload = async (choice: TrackDownloadChoice, label: string) => {
    if (!activeTrack || downloadChoice) return
    setDownloadChoice(label)
    setDownloadError(null)
    setDownloadStatus(`Saving ${label}...`)
    try {
      const result = await downloadTrackToLibrary(
        activeTrack,
        undefined,
        folderPath,
        choice
      )
      if (result.success) {
        setDownloadStatus(`${label} saved to your music folder.`)
        onDownloadComplete?.()
      } else {
        setDownloadStatus(null)
        setDownloadError(result.error || 'Download failed.')
      }
    } catch (err: any) {
      setDownloadStatus(null)
      setDownloadError(err?.message || 'Download failed.')
    } finally {
      setDownloadChoice(null)
    }
  }

  const related = useMemo(
    () => results.filter((track) => track.id !== activeTrack?.id).slice(0, 15),
    [results, activeTrack?.id]
  )

  const viewsLabel = formatViews(activeTrack?.viewCount)

  return (
    <div className={`videoplay-root ${isHollowMode ? 'hollow-theme' : ''}`}>
      <div className="videoplay-searchbar-wrap">
        <form
          className="videoplay-searchbar"
          onSubmit={(event) => {
            event.preventDefault()
            const trimmed = query.trim()
            if (trimmed) setQuery(trimmed)
          }}
        >
          <SearchIcon size={17} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search YouTube videos"
            aria-label="Search YouTube videos"
            spellCheck={false}
            maxLength={200}
          />
          {query && (
            <button
              type="button"
              className="videoplay-search-clear"
              onClick={() => setQuery('')}
              title="Clear search"
            >
              <XIcon size={14} />
            </button>
          )}
          <button type="submit" className="videoplay-search-submit">
            Search
          </button>
        </form>
        <div className="videoplay-quick-row">
          {QUICK_SEARCHES.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`videoplay-chip ${query === tag ? 'active' : ''}`}
              onClick={() => setQuery(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {activeTrack ? (
        <div className="videoplay-watch-layout">
          <div className="videoplay-main-column">
            <div className="videoplay-player-shell" ref={playerShellRef}>
              {playerLoading ? (
                <div className="videoplay-player-placeholder">
                  <RefreshIcon size={30} className="spin-icon" />
                  <span>Preparing YouTube stream...</span>
                </div>
              ) : playerError ? (
                <div className="videoplay-player-placeholder error">
                  <VideoIcon size={30} />
                  <span>{playerError}</span>
                  <button
                    type="button"
                    className="videoplay-retry-btn"
                    onClick={() => void playTrack(activeTrack)}
                  >
                    <RefreshIcon size={14} />
                    Retry
                  </button>
                </div>
              ) : streamUrl ? (
                <>
                  <video
                    key={streamUrl}
                    ref={videoRef}
                    src={streamUrl}
                    className="videoplay-video"
                    playsInline
                    autoPlay
                    poster={activeTrack.artworkUrl}
                    onClick={togglePlay}
                    onPlay={handleVideoPlay}
                    onPause={handleVideoPause}
                    onTimeUpdate={handleTimeUpdate}
                    onLoadedMetadata={handleLoadedMetadata}
                    onSeeked={syncAudioToVideo}
                    onEnded={() => {
                      setIsPlaying(false)
                      syncAudioRef.current?.pause()
                    }}
                    onError={() =>
                      setPlayerError(
                        'The video stream could not be loaded. Retry to request a fresh stream.'
                      )
                    }
                    onVolumeChange={() => {
                      const video = videoRef.current
                      if (!video) return
                      setVolume(video.volume)
                      setIsMuted(video.muted)
                    }}
                  />
                  {audioStreamUrl && (
                    <audio ref={syncAudioRef} src={audioStreamUrl} preload="auto" />
                  )}

                  {!isPlaying && !playerLoading && (
                    <button
                      type="button"
                      className="videoplay-center-play"
                      onClick={togglePlay}
                      aria-label="Play"
                    >
                      <PlayIcon size={34} />
                    </button>
                  )}

                  {soundBlocked && isPlaying && audioStreamUrl && (
                    <button
                      type="button"
                      className="videoplay-sound-unlock"
                      onClick={() => {
                        const audio = syncAudioRef.current
                        if (!audio) return
                        syncAudioToVideo()
                        void audio
                          .play()
                          .then(() => setSoundBlocked(false))
                          .catch(() => {})
                      }}
                    >
                      <VolumeIcon size={15} />
                      <span>Click to enable sound</span>
                    </button>
                  )}

                  <div className="videoplay-controls">
                    <button
                      type="button"
                      className="videoplay-control-btn"
                      onClick={togglePlay}
                      title={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
                    </button>
                    <span className="videoplay-time">{formatTime(currentTime)}</span>
                    <input
                      className="videoplay-seek"
                      type="range"
                      min={0}
                      max={duration || 0}
                      step={0.1}
                      value={Math.min(currentTime, duration || 0)}
                      onChange={(event) => handleSeek(Number(event.target.value))}
                      aria-label="Seek"
                    />
                    <span className="videoplay-time">{formatTime(duration)}</span>
                    <button
                      type="button"
                      className="videoplay-control-btn"
                      onClick={toggleMute}
                      title={isMuted ? 'Unmute' : 'Mute'}
                    >
                      <VolumeIcon size={17} />
                    </button>
                    <input
                      className="videoplay-volume"
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={isMuted ? 0 : volume}
                      onChange={(event) => handleVolume(Number(event.target.value))}
                      aria-label="Volume"
                    />
                    <button
                      type="button"
                      className="videoplay-control-btn"
                      onClick={toggleFullscreen}
                      title="Fullscreen"
                    >
                      <MaximizeIcon size={17} />
                    </button>
                  </div>
                </>
              ) : (
                <div className="videoplay-player-placeholder">
                  <VideoIcon size={30} />
                  <span>Choose a video to start watching.</span>
                </div>
              )}
            </div>

            <div className="videoplay-details">
              <h1 className="videoplay-title">{activeTrack.title}</h1>
              <div className="videoplay-meta-row">
                <div className="videoplay-channel-avatar">
                  {activeTrack.artworkUrl ? (
                    <img src={activeTrack.artworkUrl} alt="" />
                  ) : (
                    <VideoIcon size={18} />
                  )}
                </div>
                <div className="videoplay-channel-info">
                  <span className="videoplay-channel-name">
                    {activeTrack.channel || activeTrack.artist || 'YouTube'}
                  </span>
                  <span className="videoplay-channel-sub">
                    {[viewsLabel, activeTrack.durationSec > 0 ? formatTime(activeTrack.durationSec) : null]
                      .filter(Boolean)
                      .join(' · ') || 'YouTube video'}
                  </span>
                </div>
                <div className="videoplay-actions">
                  <button
                    type="button"
                    className={`videoplay-action-btn ${downloadOpen ? 'active' : ''}`}
                    onClick={() => setDownloadOpen((open) => !open)}
                  >
                    <DownloadIcon size={16} />
                    <span>Download</span>
                  </button>
                  <button
                    type="button"
                    className="videoplay-action-btn"
                    onClick={() => {
                      void navigator.clipboard?.writeText(activeVideoUrl)
                      setDownloadStatus('Video link copied.')
                      setDownloadError(null)
                    }}
                    title="Copy YouTube link"
                  >
                    <VideoIcon size={16} />
                    <span>Copy link</span>
                  </button>
                </div>
              </div>

              {downloadOpen && (
                <div className="videoplay-download-panel">
                  <div className="videoplay-download-head">
                    <span>Download to your music folder</span>
                    <button
                      type="button"
                      className="videoplay-panel-close"
                      onClick={() => setDownloadOpen(false)}
                      title="Close download options"
                    >
                      <XIcon size={14} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="videoplay-quality-btn wide"
                    disabled={Boolean(downloadChoice)}
                    onClick={() => void runDownload({ kind: 'audio' }, 'Audio (MP3)')}
                  >
                    <MusicIcon size={15} />
                    <span className="videoplay-quality-main">Audio only (MP3)</span>
                    <span className="videoplay-quality-hint">Smallest file</span>
                  </button>
                  <div className="videoplay-quality-grid">
                    {VIDEO_QUALITIES.map((quality) => (
                      <button
                        key={quality.height}
                        type="button"
                        className="videoplay-quality-btn"
                        disabled={Boolean(downloadChoice)}
                        onClick={() =>
                          void runDownload(
                            { kind: 'video', maxHeight: quality.height },
                            quality.label
                          )
                        }
                      >
                        <span className="videoplay-quality-main">{quality.label}</span>
                        <span className="videoplay-quality-hint">{quality.hint}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="videoplay-quality-btn"
                      disabled={Boolean(downloadChoice)}
                      onClick={() => void runDownload({ kind: 'video' }, 'Best available')}
                    >
                      <span className="videoplay-quality-main">Best</span>
                      <span className="videoplay-quality-hint">Highest quality</span>
                    </button>
                  </div>
                  {(downloadStatus || downloadError) && (
                    <div
                      className={`videoplay-download-status ${
                        downloadError ? 'error' : 'success'
                      }`}
                    >
                      {downloadError ? (
                        downloadError
                      ) : (
                        <>
                          {downloadChoice ? (
                            <RefreshIcon size={13} className="spin-icon" />
                          ) : (
                            <CheckIcon size={13} />
                          )}
                          <span>{downloadStatus}</span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="videoplay-description">
                <span className="videoplay-description-strong">
                  {formatViews(activeTrack.viewCount) || 'YouTube'}
                </span>
                <p>
                  Streamed inside Switch with yt-dlp. Video is transcoded by YouTube and
                  played in the app; downloads are saved to your selected music folder.
                </p>
              </div>
            </div>
          </div>

          <aside className="videoplay-upnext">
            <div className="videoplay-upnext-head">
              <span>Up next</span>
              {isSearching && <RefreshIcon size={13} className="spin-icon" />}
            </div>
            {searchError && <div className="videoplay-aside-notice">{searchError}</div>}
            {related.length === 0 ? (
              <div className="videoplay-aside-empty">
                <SearchIcon size={18} />
                <span>
                  {isSearching
                    ? 'Finding related videos...'
                    : 'Search above to load related videos.'}
                </span>
              </div>
            ) : (
              <div className="videoplay-related-list">
                {related.map((track) => (
                  <button
                    key={track.id}
                    type="button"
                    className="videoplay-related-card"
                    onClick={() => void playTrack(track)}
                  >
                    <div className="videoplay-related-thumb">
                      {track.artworkUrl ? (
                        <img src={track.artworkUrl} alt="" loading="lazy" />
                      ) : (
                        <VideoIcon size={18} />
                      )}
                      {track.durationSec > 0 && (
                        <span className="videoplay-thumb-time">
                          {formatTime(track.durationSec)}
                        </span>
                      )}
                    </div>
                    <div className="videoplay-related-info">
                      <span className="videoplay-related-title" title={track.title}>
                        {track.title}
                      </span>
                      <span className="videoplay-related-channel">
                        {track.channel || track.artist || 'YouTube'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      ) : (
        <div className="videoplay-browse">
          <div className="videoplay-browse-hero">
            <div className="videoplay-browse-icon">
              <VideoIcon size={30} />
            </div>
            <div>
              <h2>Video Play</h2>
              <p>
                Search YouTube and watch right here. Pick a result below to start the
                player.
              </p>
            </div>
          </div>

          {searchError && <div className="videoplay-aside-notice">{searchError}</div>}

          {isSearching && results.length === 0 ? (
            <div className="videoplay-empty">
              <RefreshIcon size={26} className="spin-icon" />
              <span>Searching YouTube for "{query}"...</span>
            </div>
          ) : results.length === 0 ? (
            <div className="videoplay-empty">
              <SearchIcon size={26} />
              <span>
                {query
                  ? 'No videos found. Try another search.'
                  : 'Search for a video or pick a category above.'}
              </span>
            </div>
          ) : (
            <div className="videoplay-grid">
              {results.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  className="videoplay-grid-card"
                  onClick={() => void playTrack(track)}
                >
                  <div className="videoplay-grid-thumb">
                    {track.artworkUrl ? (
                      <img src={track.artworkUrl} alt="" loading="lazy" />
                    ) : (
                      <VideoIcon size={22} />
                    )}
                    {track.durationSec > 0 && (
                      <span className="videoplay-thumb-time">
                        {formatTime(track.durationSec)}
                      </span>
                    )}
                  </div>
                  <div className="videoplay-grid-info">
                    <span className="videoplay-grid-title" title={track.title}>
                      {track.title}
                    </span>
                    <span className="videoplay-grid-channel">
                      {track.channel || track.artist || 'YouTube'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
