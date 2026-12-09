import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  MusicSearchProvider,
  MusicSearchSource,
  OnlineMusicTrack,
  SongItem,
  SongPlayRecord
} from '../types'
import {
  MUSIC_PROVIDERS,
  MUSIC_SOURCE_LABELS,
  downloadTrackToLibrary,
  mergeTracks,
  searchInternetMusic,
  type TrackDownloadChoice
} from '../utils/musicSearchService'
import { buildListeningRecommendations } from '../utils/recommendations'
import {
  PlayIcon,
  PauseIcon,
  SearchIcon,
  DownloadIcon,
  MusicIcon,
  RefreshIcon,
  CheckIcon,
  XIcon,
  VideoIcon
} from './Icons'

interface NamidaPlayerProps {
  currentSong?: SongItem | null
  isPlaying?: boolean
  onTogglePlay?: () => void
  onPlaySongItem?: (song: SongItem) => void
  onPlayOnlineTrack?: (track: OnlineMusicTrack) => void
  onOpenVideoPlay?: (track: OnlineMusicTrack) => void
  localSongs?: SongItem[]
  songPlayRecords?: SongPlayRecord[]
  onRefreshLocalSongs?: () => void
  currentFolder?: string
  isHollowMode?: boolean
}

const PRESET_SEARCHES = [
  'Lofi Hip Hop Study',
  'Anime OST Instrumental',
  'Ambient Piano',
  'Synthwave',
  'Acoustic Guitar',
  'Classical Focus'
]

const SEARCH_STATE_KEY = 'swiitch:discover-search-state:v1'

const SOURCE_OPTIONS: Array<{ id: MusicSearchSource; label: string; hint: string }> = [
  {
    id: 'all',
    label: 'All sources',
    hint: 'Search iTunes, Archive.org and YouTube together'
  },
  { id: 'itunes', label: 'iTunes', hint: 'Fast 30-second iTunes previews' },
  { id: 'archive', label: 'Archive.org', hint: 'Full-length open audio from the Internet Archive' },
  {
    id: 'youtube',
    label: 'YouTube',
    hint: 'Search YouTube videos by title (requires yt-dlp)'
  }
]

const VIDEO_QUALITIES: Array<{ height: number; label: string; hint: string }> = [
  { height: 360, label: '360p', hint: 'Smallest file' },
  { height: 480, label: '480p', hint: 'Balanced' },
  { height: 720, label: '720p', hint: 'HD' },
  { height: 1080, label: '1080p', hint: 'Full HD' }
]

type ProviderStatus = 'idle' | 'loading' | 'done' | 'error'

function emptyProviderStatus(): Record<MusicSearchProvider, ProviderStatus> {
  return { itunes: 'idle', archive: 'idle', youtube: 'idle' }
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60)
  const secs = total % 60
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    return `${hours}:${String(minutes % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

function readSavedSearch(): { query: string; source: MusicSearchSource } {
  try {
    const raw = localStorage.getItem(SEARCH_STATE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      const source: MusicSearchSource = SOURCE_OPTIONS.some((opt) => opt.id === parsed?.source)
        ? parsed.source
        : 'all'
      return {
        query:
          typeof parsed?.query === 'string' ? parsed.query.slice(0, 200) : '',
        source
      }
    }
  } catch {
    // Ignore malformed state
  }
  return { query: '', source: 'all' }
}

export function NamidaPlayer({
  currentSong,
  isPlaying,
  onTogglePlay,
  onPlaySongItem,
  onPlayOnlineTrack,
  onOpenVideoPlay,
  localSongs = [],
  songPlayRecords = [],
  onRefreshLocalSongs,
  currentFolder,
  isHollowMode
}: NamidaPlayerProps) {
  const [searchQuery, setSearchQuery] = useState(() => readSavedSearch().query)
  const [sourceMode, setSourceMode] = useState<MusicSearchSource>(() => readSavedSearch().source)
  const [results, setResults] = useState<OnlineMusicTrack[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [providerStatus, setProviderStatus] =
    useState<Record<MusicSearchProvider, ProviderStatus>>(emptyProviderStatus)
  const [providerErrors, setProviderErrors] = useState<
    Partial<Record<MusicSearchProvider, string>>
  >({})
  const [searchNotice, setSearchNotice] = useState<string | null>(null)
  const [downloadingIds, setDownloadingIds] = useState<Record<string, number>>({})
  const [downloadedIds, setDownloadedIds] = useState<Set<string>>(new Set())
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'search' | 'local'>('search')

  // Inline (non-YouTube) preview
  const [previewTrack, setPreviewTrack] = useState<OnlineMusicTrack | null>(null)

  // In-app YouTube audio fallback player
  const [playerTrack, setPlayerTrack] = useState<OnlineMusicTrack | null>(null)
  const [playerLoading, setPlayerLoading] = useState(false)
  const [playerError, setPlayerError] = useState<string | null>(null)
  const [isAudioPlaying, setIsAudioPlaying] = useState(false)

  // Download chooser
  const [downloadChooser, setDownloadChooser] = useState<OnlineMusicTrack | null>(null)

  const previewAudioRef = useRef<HTMLAudioElement | null>(null)
  const searchSeqRef = useRef(0)
  const playSeqRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const debounceRef = useRef<number | null>(null)

  const runSearch = useCallback(async (rawQuery: string, mode: MusicSearchSource) => {
    const query = rawQuery.trim()
    if (!query) {
      setResults([])
      setIsSearching(false)
      return
    }

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
      debounceRef.current = null
    }

    searchSeqRef.current += 1
    const seq = searchSeqRef.current
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const selected: MusicSearchProvider[] =
      mode === 'all' ? MUSIC_PROVIDERS : [mode]
    const nextStatus = emptyProviderStatus()
    for (const provider of MUSIC_PROVIDERS) {
      nextStatus[provider] = selected.includes(provider) ? 'loading' : 'idle'
    }

    setProviderStatus(nextStatus)
    setProviderErrors({})
    setSearchNotice(null)
    setResults([])
    setIsSearching(true)

    try {
      await searchInternetMusic(query, {
        source: mode,
        signal: controller.signal,
        onPartial: (partial) => {
          if (seq !== searchSeqRef.current) return

          if (partial.tracks.length) {
            setResults((previous) => mergeTracks(previous, partial.tracks))
          }
          setProviderStatus((previous) => ({
            ...previous,
            [partial.source]: partial.error ? 'error' : 'done'
          }))
          if (partial.error) {
            setProviderErrors((previous) => ({
              ...previous,
              [partial.source]: partial.error as string
            }))
          }
        }
      })
    } catch (err: any) {
      if (seq === searchSeqRef.current) {
        setSearchNotice(err?.message || 'Search failed')
      }
    } finally {
      if (seq === searchSeqRef.current) {
        setIsSearching(false)
      }
    }
  }, [])

  // Restore the last query and instantly re-run it (cache hits are synchronous).
  useEffect(() => {
    const saved = readSavedSearch()
    if (saved.query.trim()) {
      void runSearch(saved.query, saved.source)
    }
    return () => {
      abortRef.current?.abort()
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current)
      previewAudioRef.current?.pause()
    }
  }, [runSearch])

  useEffect(() => {
    try {
      localStorage.setItem(
        SEARCH_STATE_KEY,
        JSON.stringify({ query: searchQuery, source: sourceMode })
      )
    } catch {
      // Ignore storage errors
    }
  }, [searchQuery, sourceMode])

  const handleSearch = (queryToSearch?: string) => {
    const query = queryToSearch !== undefined ? queryToSearch : searchQuery
    if (!query.trim()) return
    void runSearch(query, sourceMode)
  }

  const handleQueryChange = (value: string) => {
    setSearchQuery(value)

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
      debounceRef.current = null
    }

    if (!value.trim()) {
      abortRef.current?.abort()
      setResults([])
      setIsSearching(false)
      setProviderStatus(emptyProviderStatus())
      setProviderErrors({})
      setSearchNotice(null)
      return
    }

    // Search-as-you-type only while the Online tab is visible. On the Local
    // tab, typing just filters the already-loaded library instantly.
    if (activeTab !== 'search' || value.trim().length < 2) return

    debounceRef.current = window.setTimeout(() => {
      void runSearch(value, sourceMode)
    }, 350)
  }

  const handleSubmit = () => {
    handleSearch()
  }

  const handleClearSearch = () => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
    abortRef.current?.abort()
    setSearchQuery('')
    setResults([])
    setIsSearching(false)
    setProviderStatus(emptyProviderStatus())
    setProviderErrors({})
    setSearchNotice(null)
  }

  const handleSourceChange = (nextSource: MusicSearchSource) => {
    if (nextSource === sourceMode) return
    setSourceMode(nextSource)
    if (activeTab === 'search' && searchQuery.trim()) {
      void runSearch(searchQuery, nextSource)
    }
  }

  const handleTabChange = (tab: 'search' | 'local') => {
    setActiveTab(tab)
    if (tab === 'search' && searchQuery.trim()) {
      void runSearch(searchQuery, sourceMode)
    }
  }

  const filteredLocalSongs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return localSongs
    return localSongs.filter((song) => {
      return (
        song.title.toLowerCase().includes(query) ||
        song.artist.toLowerCase().includes(query) ||
        song.filename.toLowerCase().includes(query)
      )
    })
  }, [localSongs, searchQuery])

  const recommendations = useMemo(
    () => buildListeningRecommendations(songPlayRecords, 4),
    [songPlayRecords]
  )

  const hasListeningData = songPlayRecords.some(
    (record) => (record.playCount || 0) > 0 || (record.totalListenSeconds || 0) > 0
  )

  /* ---------------------------------------------------------------------- */
  /*  Download                                                              */
  /* ---------------------------------------------------------------------- */

  const runDownload = async (track: OnlineMusicTrack, choice: TrackDownloadChoice) => {
    setDownloadError(null)
    setDownloadChooser(null)
    setDownloadingIds((prev) => ({ ...prev, [track.id]: choice.kind === 'video' ? 8 : 15 }))

    const res = await downloadTrackToLibrary(
      track,
      (progress) => setDownloadingIds((prev) => ({ ...prev, [track.id]: progress })),
      currentFolder,
      choice
    )

    if (res.success) {
      setDownloadedIds((prev) => new Set(prev).add(track.id))
      if (onRefreshLocalSongs) onRefreshLocalSongs()
    } else {
      setDownloadError(`Download failed for "${track.title}": ${res.error || 'Unknown error'}`)
    }

    setDownloadingIds((prev) => {
      const copy = { ...prev }
      delete copy[track.id]
      return copy
    })
  }

  const openDownload = (track: OnlineMusicTrack) => {
    if (track.source === 'youtube') {
      setDownloadChooser(track)
      return
    }
    void runDownload(track, { kind: 'audio' })
  }

  /* ---------------------------------------------------------------------- */
  /*  Playback                                                              */
  /* ---------------------------------------------------------------------- */

  const stopPlayback = () => {
    playSeqRef.current += 1
    const audio = previewAudioRef.current
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    setPlayerTrack(null)
    setPlayerLoading(false)
    setPlayerError(null)
    setIsAudioPlaying(false)
    setPreviewTrack(null)
  }

  const loadYouTubeAudio = async (track: OnlineMusicTrack) => {
    if (!window.api?.resolveYoutubeStream) {
      setPlayerError('In-app playback requires the desktop build')
      return
    }

    playSeqRef.current += 1
    const seq = playSeqRef.current

    setPlayerTrack(track)
    setPlayerError(null)
    setPlayerLoading(true)
    setPreviewTrack(null)

    try {
      const stream = await window.api.resolveYoutubeStream(
        track.videoUrl || track.audioStreamUrl,
        'audio'
      )
      if (seq !== playSeqRef.current) return
      const audio = previewAudioRef.current
      if (!audio) return
      audio.src = stream.url
      audio.load()
      try {
        await audio.play()
      } catch {
        // Autoplay can be blocked; the dock play button remains available.
      }
    } catch (err: any) {
      if (seq === playSeqRef.current) {
        setPlayerError(err?.message || 'Could not load YouTube audio')
      }
    } finally {
      if (seq === playSeqRef.current) {
        setPlayerLoading(false)
      }
    }
  }

  const toggleYouTubeAudio = () => {
    const audio = previewAudioRef.current
    if (!audio) return
    if (audio.paused) {
      void audio.play()
    } else {
      audio.pause()
    }
  }

  const handleDockPlay = () => {
    if (!playerTrack) return
    if (playerError) {
      void loadYouTubeAudio(playerTrack)
      return
    }
    toggleYouTubeAudio()
  }

  const handlePlayOnline = async (track: OnlineMusicTrack) => {
    if (track.source === 'youtube') {
      if (onOpenVideoPlay) {
        onOpenVideoPlay(track)
        return
      }
      if (playerTrack?.id === track.id) {
        toggleYouTubeAudio()
      } else {
        await loadYouTubeAudio(track)
      }
      return
    }

    if (onPlayOnlineTrack) {
      onPlayOnlineTrack(track)
      return
    }

    const audio = previewAudioRef.current
    if (!audio) return

    if (previewTrack?.id === track.id) {
      if (audio.paused) {
        void audio.play()
      } else {
        audio.pause()
      }
      return
    }

    setPlayerTrack(null)
    setPreviewTrack(track)
    const streamUrl = window.api?.proxyMediaUrl
      ? await window.api.proxyMediaUrl(track.audioStreamUrl)
      : track.audioStreamUrl
    audio.src = streamUrl
    audio.load()
    void audio.play()
  }

  const activeProviderCount = MUSIC_PROVIDERS.filter(
    (provider) => providerStatus[provider] !== 'idle'
  ).length

  const showAudioDock = Boolean(playerTrack) && playerTrack?.source === 'youtube'

  return (
    <div className={`namida-studio-container ${isHollowMode ? 'hollow-theme' : ''}`}>
      <audio
        ref={previewAudioRef}
        onPlay={() => setIsAudioPlaying(true)}
        onPause={() => setIsAudioPlaying(false)}
        onEnded={() => {
          setIsAudioPlaying(false)
          if (previewTrack) setPreviewTrack(null)
        }}
        onError={() => {
          setIsAudioPlaying(false)
          if (previewTrack && !playerTrack) setPreviewTrack(null)
        }}
      />

      {/* Search Header */}
      <div className="namida-hero-banner">
        <div className="namida-hero-content">
          <h2 className="namida-main-heading">Discover</h2>
          <p className="namida-sub-desc">
            Search iTunes previews, Archive.org full tracks, and YouTube. Play here or download
            to your library.
          </p>

          <div className="namida-preset-tags">
            {PRESET_SEARCHES.map((preset) => (
              <button
                key={preset}
                type="button"
                className="namida-preset-tag-btn"
                onClick={() => {
                  setActiveTab('search')
                  setSearchQuery(preset)
                  void runSearch(preset, sourceMode)
                }}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="namida-player-card">
          <div className="namida-current-info">
            <span className="namida-track-now-label">Now Playing</span>
            <h4 className="namida-track-title">{currentSong ? currentSong.title : 'Nothing playing'}</h4>
            <span className="namida-track-artist">
              {currentSong ? currentSong.artist : 'Select a track'}
            </span>
            {onTogglePlay && (
              <button
                type="button"
                className="namida-quick-play-btn"
                onClick={onTogglePlay}
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {recommendations.length > 0 && (
        <div className="discover-recommendations">
          <div className="discover-rec-head">
            <h3 className="discover-rec-title">
              {hasListeningData ? 'From your listening' : 'Explore'}
            </h3>
            <span className="discover-rec-note">
              {hasListeningData
                ? 'Play counts and listening time on this device'
                : 'No play history yet'}
            </span>
          </div>
          <div className="discover-rec-row">
            {recommendations.map((rec) => (
              <button
                key={rec.id}
                type="button"
                className={`discover-rec-card ${rec.kind}`}
                onClick={() => {
                  setActiveTab('search')
                  setSearchQuery(rec.query)
                  void runSearch(rec.query, sourceMode)
                }}
              >
                <span className="discover-rec-label">{rec.label}</span>
                <span className="discover-rec-reason">{rec.reason}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search Bar, Source Selector & Nav Tabs */}
      <div className="namida-controls-bar">
        <div className="namida-search-box">
          <SearchIcon size={16} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search by song title, artist, or genre..."
            value={searchQuery}
            maxLength={200}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleSubmit()
              }
            }}
          />
          {searchQuery && (
            <button
              type="button"
              className="namida-search-clear"
              onClick={handleClearSearch}
              title="Clear search"
            >
              <XIcon size={13} />
            </button>
          )}
          <button
            type="button"
            className="namida-search-submit-btn"
            onClick={handleSubmit}
            disabled={isSearching}
          >
            {isSearching ? <RefreshIcon size={15} className="spin-icon" /> : 'Search'}
          </button>
        </div>

        <div className="namida-source-row">
          <span className="namida-source-label">Search in</span>
          {SOURCE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`namida-source-chip ${sourceMode === option.id ? 'active' : ''}`}
              onClick={() => handleSourceChange(option.id)}
              title={option.hint}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="namida-tab-pills">
          <button
            type="button"
            className={`namida-tab-pill ${activeTab === 'search' ? 'active' : ''}`}
            onClick={() => handleTabChange('search')}
          >
            <span>Online ({results.length})</span>
          </button>
          <button
            type="button"
            className={`namida-tab-pill ${activeTab === 'local' ? 'active' : ''}`}
            onClick={() => handleTabChange('local')}
          >
            <span>Local ({localSongs.length})</span>
          </button>
        </div>
      </div>

      {(isSearching || activeProviderCount > 0) && (
        <div className="namida-source-status">
          {MUSIC_PROVIDERS.filter(
            (provider) => providerStatus[provider] !== 'idle'
          ).map((provider) => (
            <span
              key={provider}
              className={`namida-status-chip ${providerStatus[provider]}`}
            >
              {providerStatus[provider] === 'loading' && (
                <RefreshIcon size={11} className="spin-icon" />
              )}
              {providerStatus[provider] === 'done' && <CheckIcon size={11} />}
              {MUSIC_SOURCE_LABELS[provider]}
              {providerStatus[provider] === 'error' ? ' unavailable' : ''}
            </span>
          ))}
          {isSearching && (
            <span className="namida-status-hint">
              Results stream in as each source responds
            </span>
          )}
        </div>
      )}

      {MUSIC_PROVIDERS.filter((provider) => providerErrors[provider]).map((provider) => (
        <div key={provider} className="namida-search-notice">
          <strong>{MUSIC_SOURCE_LABELS[provider]}:</strong> {providerErrors[provider]}
        </div>
      ))}

      {searchNotice && <div className="namida-search-notice">{searchNotice}</div>}

      {downloadError && (
        <div className="namida-error-notice">{downloadError}</div>
      )}

      {playerError && (
        <div className="namida-error-notice">{playerError}</div>
      )}

      {/* In-app YouTube audio dock */}
      {showAudioDock && playerTrack && (
        <div className="namida-now-playing-dock">
          <div className="namida-dock-art">
            {playerTrack.artworkUrl ? (
              <img src={playerTrack.artworkUrl} alt="" />
            ) : (
              <MusicIcon size={18} />
            )}
          </div>
          <div className="namida-dock-info">
            <span className="namida-dock-label">Playing inside Switch</span>
            <span className="namida-dock-title" title={playerTrack.title}>
              {playerTrack.title}
            </span>
            <span className="namida-dock-artist">{playerTrack.artist}</span>
          </div>
          <div className="namida-dock-actions">
            <button
              type="button"
              className="namida-dock-play"
              onClick={playerLoading ? undefined : handleDockPlay}
              disabled={playerLoading}
              title={isAudioPlaying ? 'Pause' : 'Play'}
            >
              {playerLoading ? (
                <RefreshIcon size={15} className="spin-icon" />
              ) : isAudioPlaying ? (
                <PauseIcon size={15} />
              ) : (
                <PlayIcon size={15} />
              )}
            </button>
            <button
              type="button"
              className="namida-dock-secondary"
              onClick={() => {
                if (onOpenVideoPlay && playerTrack) {
                  onOpenVideoPlay(playerTrack)
                }
              }}
              title="Watch in Video Play"
            >
              <VideoIcon size={13} />
              <span>Video</span>
            </button>
            <button
              type="button"
              className="namida-dock-secondary"
              onClick={() => openDownload(playerTrack)}
              title="Download"
            >
              <DownloadIcon size={13} />
            </button>
            <button
              type="button"
              className="namida-dock-close"
              onClick={stopPlayback}
              title="Close player"
            >
              <XIcon size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="namida-results-section">
        {activeTab === 'search' && (
          <div className="namida-tracks-grid">
            {isSearching && results.length === 0 ? (
              <div className="namida-empty-state">
                <RefreshIcon size={28} className="spin-icon" color="var(--accent-primary)" />
                <p>Searching for &quot;{searchQuery}&quot;...</p>
              </div>
            ) : results.length === 0 ? (
              <div className="namida-empty-state">
                <MusicIcon size={32} color="var(--text-dim)" />
                <h3>{searchQuery ? 'No results found' : 'Search online audio'}</h3>
                <p>
                  {searchQuery
                    ? 'Try another title, artist, or switch the search source above.'
                    : 'Enter a track or artist above, pick a source, or click one of the tags to browse.'}
                </p>
              </div>
            ) : (
              results.map((track) => {
                const isDownloading = Boolean(downloadingIds[track.id])
                const isDownloaded = downloadedIds.has(track.id)
                const isYoutube = track.source === 'youtube'
                const isPlayingThis =
                  playerTrack?.id === track.id && isAudioPlaying

                return (
                  <div key={track.id} className="namida-track-card">
                    <div className="namida-card-art">
                      {track.artworkUrl ? (
                        <img src={track.artworkUrl} alt={track.title} loading="lazy" />
                      ) : (
                        <div className="namida-art-placeholder">
                          <MusicIcon size={22} />
                        </div>
                      )}
                      <button
                        type="button"
                        className="namida-play-overlay-btn"
                        onClick={() => void handlePlayOnline(track)}
                        title={isYoutube ? 'Watch in Video Play' : 'Play preview'}
                      >
                        {isPlayingThis ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
                      </button>
                    </div>

                    <div className="namida-card-details">
                      <span className="namida-card-title" title={track.title}>
                        {track.title}
                      </span>
                      <span className="namida-card-artist" title={track.artist}>
                        {track.artist}
                      </span>
                      <div className="namida-card-meta-row">
                        <span className="namida-meta-badge">
                          {MUSIC_SOURCE_LABELS[track.source]}
                        </span>
                        {isYoutube && track.durationSec > 0 && (
                          <span className="namida-meta-badge">
                            {formatDuration(track.durationSec)}
                          </span>
                        )}
                        {!isYoutube && track.genre && (
                          <span className="namida-meta-genre">{track.genre}</span>
                        )}
                      </div>
                    </div>

                    <div className="namida-card-actions">
                      {isYoutube && (
                        <button
                          type="button"
                          className="namida-icon-action"
                          onClick={() => {
                            if (onOpenVideoPlay) {
                              onOpenVideoPlay(track)
                            } else {
                              void loadYouTubeAudio(track)
                            }
                          }}
                          title="Play in Video Play tab"
                        >
                          <VideoIcon size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        className={`namida-download-btn ${isDownloaded ? 'downloaded' : ''}`}
                        onClick={() => openDownload(track)}
                        disabled={isDownloading || isDownloaded}
                        title={
                          isDownloaded
                            ? 'Saved to library'
                            : isYoutube
                              ? 'Choose audio or video quality'
                              : 'Save to folder'
                        }
                      >
                        {isDownloading ? (
                          <>
                            <RefreshIcon size={13} className="spin-icon" />
                            <span>Saving...</span>
                          </>
                        ) : isDownloaded ? (
                          <>
                            <CheckIcon size={13} color="#090b10" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <DownloadIcon size={13} />
                            <span>Download</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}

        {activeTab === 'local' && (
          <div className="namida-local-list">
            <div className="namida-local-header">
              <span>
                {searchQuery.trim()
                  ? `${filteredLocalSongs.length} of ${localSongs.length} local audio files`
                  : `${localSongs.length} local audio files`}
              </span>
              {onRefreshLocalSongs && (
                <button
                  type="button"
                  className="namida-refresh-btn"
                  onClick={onRefreshLocalSongs}
                  title="Rescan folder"
                >
                  <RefreshIcon size={14} />
                  <span>Refresh</span>
                </button>
              )}
            </div>
            <div className="namida-table-wrap">
              {filteredLocalSongs.length === 0 ? (
                <div className="namida-empty-state">
                  <MusicIcon size={28} color="var(--text-dim)" />
                  <p>
                    {searchQuery.trim()
                      ? `No local tracks match "${searchQuery}".`
                      : 'No local audio files found in this folder.'}
                  </p>
                </div>
              ) : (
                filteredLocalSongs.map((song, idx) => (
                  <div
                    key={song.id}
                    className={`namida-local-row ${currentSong?.id === song.id ? 'active-row' : ''}`}
                    onClick={() => onPlaySongItem && onPlaySongItem(song)}
                  >
                    <span className="namida-row-idx">{idx + 1}</span>
                    <div className="namida-row-info">
                      <span className="namida-row-title">{song.title}</span>
                      <span className="namida-row-artist">{song.artist}</span>
                    </div>
                    <span className="namida-row-size">{song.sizeFormatted}</span>
                    <button
                      type="button"
                      className="namida-row-play"
                      onClick={(e) => {
                        e.stopPropagation()
                        if (onPlaySongItem) onPlaySongItem(song)
                      }}
                    >
                      <PlayIcon size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Download chooser */}
      {downloadChooser && (
        <div className="namida-modal-backdrop" onClick={() => setDownloadChooser(null)}>
          <div className="namida-download-modal" onClick={(e) => e.stopPropagation()}>
            <div className="namida-modal-head">
              <div className="namida-modal-heading">
                <span className="namida-dock-label">Download</span>
                <span className="namida-modal-title">{downloadChooser.title}</span>
                <span className="namida-dock-artist">{downloadChooser.artist}</span>
              </div>
              <button
                type="button"
                className="namida-dock-close"
                onClick={() => setDownloadChooser(null)}
              >
                <XIcon size={16} />
              </button>
            </div>

            <div className="namida-download-section">
              <span className="namida-download-section-label">Audio</span>
              <button
                type="button"
                className="namida-download-choice primary"
                onClick={() => void runDownload(downloadChooser, { kind: 'audio' })}
              >
                <MusicIcon size={16} />
                <span className="namida-choice-main">Audio only (MP3)</span>
                <span className="namida-choice-hint">Smallest file</span>
              </button>
            </div>

            <div className="namida-download-section">
              <span className="namida-download-section-label">Video (MP4)</span>
              <div className="namida-download-quality-grid">
                {VIDEO_QUALITIES.map((quality) => (
                  <button
                    key={quality.height}
                    type="button"
                    className="namida-download-choice"
                    onClick={() =>
                      void runDownload(downloadChooser, {
                        kind: 'video',
                        maxHeight: quality.height
                      })
                    }
                  >
                    <span className="namida-choice-main">{quality.label}</span>
                    <span className="namida-choice-hint">{quality.hint}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="namida-download-choice wide"
                onClick={() => void runDownload(downloadChooser, { kind: 'video' })}
              >
                <span className="namida-choice-main">Best available</span>
                <span className="namida-choice-hint">Highest resolution YouTube offers</span>
              </button>
            </div>

            <div className="namida-modal-foot">
              <span className="namida-sync-hint">Saved to your music folder.</span>
              <button
                type="button"
                className="namida-dock-secondary"
                onClick={() => setDownloadChooser(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
