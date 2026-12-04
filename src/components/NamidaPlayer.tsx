import { useState, useRef } from 'react'
import { OnlineMusicTrack, SongItem } from '../types'
import { searchInternetMusic, downloadTrackToLibrary } from '../utils/musicSearchService'
import {
  PlayIcon,
  PauseIcon,
  SearchIcon,
  DownloadIcon,
  MusicIcon,
  RefreshIcon,
  CheckIcon
} from './Icons'

interface NamidaPlayerProps {
  currentSong?: SongItem | null
  isPlaying?: boolean
  onTogglePlay?: () => void
  onPlaySongItem?: (song: SongItem) => void
  onPlayOnlineTrack?: (track: OnlineMusicTrack) => void
  localSongs?: SongItem[]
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

export function NamidaPlayer({
  currentSong,
  isPlaying,
  onTogglePlay,
  onPlaySongItem,
  onPlayOnlineTrack,
  localSongs = [],
  onRefreshLocalSongs,
  currentFolder,
  isHollowMode
}: NamidaPlayerProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [onlineResults, setOnlineResults] = useState<OnlineMusicTrack[]>([])
  const [downloadingIds, setDownloadingIds] = useState<Record<string, number>>({})
  const [downloadedIds, setDownloadedIds] = useState<Set<string>>(new Set())
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'search' | 'local'>('search')
  const [previewTrack, setPreviewTrack] = useState<OnlineMusicTrack | null>(null)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)

  const handleSearch = async (queryToSearch?: string) => {
    const q = queryToSearch !== undefined ? queryToSearch : searchQuery
    if (!q || !q.trim()) return

    setIsSearching(true)
    setDownloadError(null)
    try {
      const results = await searchInternetMusic(q)
      setOnlineResults(results)
    } catch (err) {
      console.error('Search failed:', err)
    } finally {
      setIsSearching(false)
    }
  }

  const handleDownload = async (track: OnlineMusicTrack) => {
    setDownloadError(null)
    setDownloadingIds((prev) => ({ ...prev, [track.id]: 15 }))

    const res = await downloadTrackToLibrary(
      track,
      (progress) => setDownloadingIds((prev) => ({ ...prev, [track.id]: progress })),
      currentFolder
    )

    if (res.success) {
      setDownloadedIds((prev) => new Set(prev).add(track.id))
      setDownloadingIds((prev) => {
        const copy = { ...prev }
        delete copy[track.id]
        return copy
      })
      if (onRefreshLocalSongs) onRefreshLocalSongs()
    } else {
      setDownloadError(`Download failed for "${track.title}": ${res.error || 'Unknown error'}`)
      setDownloadingIds((prev) => {
        const copy = { ...prev }
        delete copy[track.id]
        return copy
      })
    }
  }

  const handlePlayOnline = async (track: OnlineMusicTrack) => {
    if (onPlayOnlineTrack) {
      onPlayOnlineTrack(track)
      return
    }

    if (previewAudioRef.current) {
      if (previewTrack?.id === track.id) {
        if (previewAudioRef.current.paused) {
          void previewAudioRef.current.play()
        } else {
          previewAudioRef.current.pause()
        }
      } else {
        setPreviewTrack(track)
        const streamUrl = window.api?.proxyMediaUrl
          ? await window.api.proxyMediaUrl(track.audioStreamUrl)
          : track.audioStreamUrl
        previewAudioRef.current.src = streamUrl
        void previewAudioRef.current.play()
      }
    }
  }

  return (
    <div className={`namida-studio-container ${isHollowMode ? 'hollow-theme' : ''}`}>
      <audio
        ref={previewAudioRef}
        onEnded={() => setPreviewTrack(null)}
        onError={() => setPreviewTrack(null)}
      />

      {/* Clean Search Header */}
      <div className="namida-hero-banner">
        <div className="namida-hero-content">
          <h2 className="namida-main-heading">Discover & Download</h2>
          <p className="namida-sub-desc">
            Search tracks online, preview audio, and save directly to your local folder.
          </p>

          <div className="namida-preset-tags">
            {PRESET_SEARCHES.map((preset) => (
              <button
                key={preset}
                type="button"
                className="namida-preset-tag-btn"
                onClick={() => {
                  setSearchQuery(preset)
                  void handleSearch(preset)
                }}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="namida-player-card">
          <div className={`namida-vinyl-disc ${isPlaying ? 'spinning' : ''}`}>
            <div className="namida-vinyl-center">
              <MusicIcon size={20} color="var(--accent-primary)" />
            </div>
          </div>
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

      {/* Search Bar & Nav Tabs */}
      <div className="namida-controls-bar">
        <div className="namida-search-box">
          <SearchIcon size={16} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search by song title, artist, or genre..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
          />
          <button
            type="button"
            className="namida-search-submit-btn"
            onClick={() => void handleSearch()}
            disabled={isSearching}
          >
            {isSearching ? <RefreshIcon size={15} className="spin-icon" /> : 'Search'}
          </button>
        </div>

        <div className="namida-tab-pills">
          <button
            type="button"
            className={`namida-tab-pill ${activeTab === 'search' ? 'active' : ''}`}
            onClick={() => setActiveTab('search')}
          >
            <span>Online ({onlineResults.length})</span>
          </button>
          <button
            type="button"
            className={`namida-tab-pill ${activeTab === 'local' ? 'active' : ''}`}
            onClick={() => setActiveTab('local')}
          >
            <span>Local ({localSongs.length})</span>
          </button>
        </div>
      </div>

      {downloadError && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#fca5a5',
            fontSize: '12px'
          }}
        >
          {downloadError}
        </div>
      )}

      <div className="namida-results-section">
        {activeTab === 'search' && (
          <div className="namida-tracks-grid">
            {isSearching ? (
              <div className="namida-empty-state">
                <RefreshIcon size={28} className="spin-icon" color="var(--accent-primary)" />
                <p>Searching for &quot;{searchQuery}&quot;...</p>
              </div>
            ) : onlineResults.length === 0 ? (
              <div className="namida-empty-state">
                <MusicIcon size={32} color="var(--text-dim)" />
                <h3>Search Online Audio</h3>
                <p>Enter a track or artist above, or pick one of the tags to browse.</p>
              </div>
            ) : (
              onlineResults.map((track) => {
                const isDownloading = Boolean(downloadingIds[track.id])
                const downloadProgress = downloadingIds[track.id] || 0
                const isDownloaded = downloadedIds.has(track.id)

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
                        title="Play preview"
                      >
                        <PlayIcon size={16} />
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
                          {track.source === 'itunes' ? 'Preview' : 'Archive.org'}
                        </span>
                        {track.genre && <span className="namida-meta-genre">{track.genre}</span>}
                      </div>
                    </div>

                    <div className="namida-card-actions">
                      <button
                        type="button"
                        className={`namida-download-btn ${isDownloaded ? 'downloaded' : ''}`}
                        onClick={() => void handleDownload(track)}
                        disabled={isDownloading || isDownloaded}
                        title={isDownloaded ? 'Saved to library' : 'Save to folder'}
                      >
                        {isDownloading ? (
                          <>
                            <RefreshIcon size={13} className="spin-icon" />
                            <span>{downloadProgress}%</span>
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
              <span>{localSongs.length} local audio files</span>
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
              {localSongs.map((s, idx) => (
                <div
                  key={s.id}
                  className={`namida-local-row ${currentSong?.id === s.id ? 'active-row' : ''}`}
                  onClick={() => onPlaySongItem && onPlaySongItem(s)}
                >
                  <span className="namida-row-idx">{idx + 1}</span>
                  <div className="namida-row-info">
                    <span className="namida-row-title">{s.title}</span>
                    <span className="namida-row-artist">{s.artist}</span>
                  </div>
                  <span className="namida-row-size">{s.sizeFormatted}</span>
                  <button
                    type="button"
                    className="namida-row-play"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (onPlaySongItem) onPlaySongItem(s)
                    }}
                  >
                    <PlayIcon size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
