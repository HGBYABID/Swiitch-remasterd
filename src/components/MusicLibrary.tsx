import { useMemo } from 'react'
import { useMusicStore } from '../store/useMusicStore'
import { useUIStore } from '../store/useUIStore'
import { getTrackVisualTheme } from '../utils/artUtils'
import {
  FolderIcon,
  HeartIcon,
  LyricsIcon,
  MusicIcon,
  RefreshIcon,
  SearchIcon
} from './Icons'
import { VinylDisc } from './VinylDisc'
import { Visualizer } from './Visualizer'

interface MusicLibraryProps {
  onSelectFolder: () => void
  onReload: () => void
  onPlaySongAtIndex: (index: number) => void
}

const FORMAT_FILTERS = ['all', 'MP3', 'M4A', 'favorites'] as const

export function MusicLibrary({
  onSelectFolder,
  onReload,
  onPlaySongAtIndex
}: MusicLibraryProps) {
  const songs = useMusicStore((state) => state.songs)
  const currentSongIndex = useMusicStore((state) => state.currentSongIndex)
  const isPlaying = useMusicStore((state) => state.isPlaying)
  const isLoadingSongs = useMusicStore((state) => state.isLoadingSongs)
  const favorites = useMusicStore((state) => state.favorites)
  const musicSearchQuery = useMusicStore((state) => state.musicSearchQuery)
  const setMusicSearchQuery = useMusicStore(
    (state) => state.setMusicSearchQuery
  )
  const musicFormatFilter = useMusicStore((state) => state.musicFormatFilter)
  const setMusicFormatFilter = useMusicStore(
    (state) => state.setMusicFormatFilter
  )
  const musicSortBy = useMusicStore((state) => state.musicSortBy)
  const setMusicSortBy = useMusicStore((state) => state.setMusicSortBy)
  const visualizerMode = useMusicStore((state) => state.visualizerMode)
  const setVisualizerMode = useMusicStore((state) => state.setVisualizerMode)
  const toggleFavorite = useMusicStore((state) => state.toggleFavorite)
  const currentFolder = useMusicStore((state) => state.currentFolder)

  const isLyricsOpen = useUIStore((state) => state.isLyricsOpen)
  const setIsLyricsOpen = useUIStore((state) => state.setIsLyricsOpen)

  const currentSong =
    currentSongIndex >= 0 && currentSongIndex < songs.length
      ? songs[currentSongIndex]
      : null

  const filteredSongs = useMemo(() => {
    return songs
      .filter((song) => {
        if (musicSearchQuery) {
          const q = musicSearchQuery.toLowerCase()
          const matches =
            song.title.toLowerCase().includes(q) ||
            song.artist.toLowerCase().includes(q) ||
            song.filename.toLowerCase().includes(q)
          if (!matches) return false
        }

        if (musicFormatFilter === 'MP3') return song.extension === 'MP3'
        if (musicFormatFilter === 'M4A') return song.extension === 'M4A'
        if (musicFormatFilter === 'favorites') return favorites.has(song.id)

        return true
      })
      .sort((a, b) => {
        if (musicSortBy === 'title') return a.title.localeCompare(b.title)
        if (musicSortBy === 'artist') return a.artist.localeCompare(b.artist)
        if (musicSortBy === 'size') return b.size - a.size
        return 0
      })
  }, [songs, musicSearchQuery, musicFormatFilter, musicSortBy, favorites])

  const currentArtTheme = useMemo(
    () =>
      currentSong
        ? getTrackVisualTheme(currentSong.title || currentSong.filename)
        : null,
    [currentSong]
  )

  return (
    <div className="music-tab-view">
      <div className="music-toolbar">
        <div className="music-search-wrap">
          <SearchIcon size={16} className="search-icon-inside" />
          <input
            type="text"
            placeholder="Search tracks, artists..."
            value={musicSearchQuery}
            onChange={(e) => setMusicSearchQuery(e.target.value)}
            className="music-search-input"
          />
        </div>

        <div className="music-filter-chips">
          {FORMAT_FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              className={`filter-chip ${musicFormatFilter === filter ? 'active' : ''}`}
              onClick={() => setMusicFormatFilter(filter)}
            >
              {filter === 'all'
                ? 'All'
                : filter === 'favorites'
                  ? 'Favorites'
                  : filter}
            </button>
          ))}
        </div>

        <div className="music-folder-controls">
          <button
            type="button"
            className={`secondary-pill-btn ${isLyricsOpen ? 'active' : ''}`}
            onClick={() => setIsLyricsOpen(!isLyricsOpen)}
            title={isLyricsOpen ? 'Hide lyrics panel' : 'Show lyrics panel'}
          >
            <LyricsIcon size={15} />
            <span>{isLyricsOpen ? 'Hide Lyrics' : 'Show Lyrics'}</span>
          </button>

          <button
            type="button"
            className="secondary-pill-btn"
            onClick={onSelectFolder}
            title={currentFolder}
          >
            <FolderIcon size={15} />
            <span>Browse Folder</span>
          </button>

          <button
            type="button"
            className="secondary-pill-btn icon-only"
            onClick={onReload}
            title="Reload folder"
          >
            <RefreshIcon size={15} />
          </button>
        </div>
      </div>

      <div className="music-split-layout">
        <div className="music-nowplaying-card">
          <div className="card-artwork-banner">
            <VinylDisc
              isPlaying={isPlaying}
              artBg={currentArtTheme?.bg}
              title={currentSong?.title}
              artist={currentSong?.artist}
              size={172}
            />
          </div>

          <div className="nowplaying-details">
            <h3 className="nowplaying-title">
              {currentSong ? currentSong.title : 'No track selected'}
            </h3>
            <p className="nowplaying-artist">
              {currentSong
                ? currentSong.artist
                : 'Select a track from the library'}
            </p>
          </div>

          <div className="embedded-visualizer-container">
            <div className="visualizer-header-row">
              <span className="visualizer-label">Realtime Spectrum</span>
              <button
                type="button"
                className="visualizer-mode-toggle"
                onClick={() =>
                  setVisualizerMode(visualizerMode === 'bars' ? 'wave' : 'bars')
                }
              >
                {visualizerMode === 'bars' ? 'Waveform' : 'Bars'}
              </button>
            </div>
            <Visualizer isPlaying={isPlaying} mode={visualizerMode} />
          </div>
        </div>

        <div className="music-tracks-container">
          <div className="tracks-header-row">
            <span className="th-col col-idx">#</span>
            <span
              className="th-col col-title"
              style={{ cursor: 'pointer' }}
              onClick={() => setMusicSortBy('title')}
              title="Sort by Title"
            >
              Title {musicSortBy === 'title' ? '•' : ''}
            </span>
            <span
              className="th-col col-artist"
              style={{ cursor: 'pointer' }}
              onClick={() => setMusicSortBy('artist')}
              title="Sort by Artist"
            >
              Artist {musicSortBy === 'artist' ? '•' : ''}
            </span>
            <span
              className="th-col col-size"
              style={{ cursor: 'pointer' }}
              onClick={() => setMusicSortBy('size')}
              title="Sort by Size"
            >
              Size {musicSortBy === 'size' ? '•' : ''}
            </span>
            <span className="th-col col-fav">Fav</span>
          </div>

          {isLoadingSongs ? (
            <div className="tracks-loading-state">
              <RefreshIcon size={24} className="spinning-icon" />
              <p>Loading tracks from library...</p>
            </div>
          ) : filteredSongs.length === 0 ? (
            <div className="tracks-empty-state">
              <MusicIcon size={36} color="var(--text-muted)" />
              <p>No audio files found matching criteria.</p>
              <button
                type="button"
                className="secondary-pill-btn"
                onClick={onSelectFolder}
              >
                Select another folder
              </button>
            </div>
          ) : (
            <div className="tracks-scroll-list">
              {filteredSongs.map((song, idx) => {
                const isCurrent = currentSong?.id === song.id
                const isFav = favorites.has(song.id)

                return (
                  <div
                    key={song.id}
                    className={`track-item-row ${isCurrent ? 'active-playing' : ''}`}
                    onClick={() => {
                      const originalIdx = songs.findIndex(
                        (s) => s.id === song.id
                      )
                      if (originalIdx !== -1) onPlaySongAtIndex(originalIdx)
                    }}
                  >
                    <span className="col-idx">
                      {isCurrent && isPlaying ? (
                        <span className="track-equalizer-bar" />
                      ) : (
                        idx + 1
                      )}
                    </span>

                    <div className="col-title track-title-group">
                      <span className="track-title-text">{song.title}</span>
                      <span className="track-badge-ext">{song.extension}</span>
                    </div>

                    <span className="col-artist">{song.artist}</span>

                    <span className="col-size">{song.sizeFormatted}</span>

                    <div className="col-fav">
                      <button
                        type="button"
                        className={`fav-button ${isFav ? 'favorited' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleFavorite(song.id)
                        }}
                        title={
                          isFav ? 'Remove from favorites' : 'Add to favorites'
                        }
                      >
                        <HeartIcon
                          size={15}
                          filled={isFav}
                          color={isFav ? '#f43f5e' : 'var(--text-muted)'}
                        />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
