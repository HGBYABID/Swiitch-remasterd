import { useState, useEffect, useRef, useMemo, type FormEvent, type ChangeEvent } from 'react'
import { SongItem, SongLyrics } from '../types'
import { detectOrFetchLyrics, searchLyricsOnline, createCustomLyrics } from '../utils/lyricsService'
import { SearchIcon, UploadIcon, RefreshIcon, XIcon, LyricsIcon, CheckIcon } from './Icons'

interface LyricsPanelProps {
  currentSong: SongItem | null
  currentTime: number
  onSeek: (seconds: number) => void
  onClose: () => void
}

export function LyricsPanel({ currentSong, currentTime, onSeek, onClose }: LyricsPanelProps) {
  const [lyrics, setLyrics] = useState<SongLyrics | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [activeTab, setActiveTab] = useState<'view' | 'search' | 'paste'>('view')

  // Search state
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [searchResults, setSearchResults] = useState<
    Array<{
      id: number
      trackName: string
      artistName: string
      plainLyrics?: string
      syncedLyrics?: string
    }>
  >([])
  const [isSearching, setIsSearching] = useState<boolean>(false)

  // Paste / Edit state
  const [pasteContent, setPasteContent] = useState<string>('')

  // Scroll ref for lyrics auto-scroll
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null)
  const activeLineRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Fetch or detect lyrics whenever currentSong changes
  useEffect(() => {
    let isCancelled = false
    if (!currentSong) {
      setLyrics(null)
      return
    }

    const loadLyrics = async () => {
      setIsLoading(true)
      try {
        const result = await detectOrFetchLyrics(currentSong)
        if (!isCancelled) {
          setLyrics(result)
        }
      } catch (err) {
        console.error('Error fetching lyrics:', err)
      } finally {
        if (!isCancelled) setIsLoading(false)
      }
    }

    loadLyrics()
    return () => {
      isCancelled = true
    }
  }, [currentSong?.id])

  // Current active synced line index
  const activeLineIndex = useMemo(() => {
    if (!lyrics?.syncedLyrics || lyrics.syncedLyrics.length === 0) return -1
    const synced = lyrics.syncedLyrics

    // Find the last line where time <= currentTime
    for (let i = synced.length - 1; i >= 0; i--) {
      if (currentTime >= synced[i].time - 0.2) {
        return i
      }
    }
    return 0
  }, [lyrics?.syncedLyrics, currentTime])

  // Auto scroll to active line
  useEffect(() => {
    if (activeLineRef.current && lyricsContainerRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      })
    }
  }, [activeLineIndex])

  // Trigger manual online search
  const handlePerformSearch = async (e?: FormEvent) => {
    if (e) e.preventDefault()
    const query =
      searchQuery.trim() || (currentSong ? `${currentSong.artist} ${currentSong.title}` : '')
    if (!query) return

    setIsSearching(true)
    try {
      const results = await searchLyricsOnline(query)
      setSearchResults(results)
    } finally {
      setIsSearching(false)
    }
  }

  // Pick a search result
  const handleSelectSearchResult = (res: {
    trackName: string
    artistName: string
    plainLyrics?: string
    syncedLyrics?: string
  }) => {
    if (!currentSong) return
    const raw = res.syncedLyrics || res.plainLyrics || ''
    if (!raw.trim()) return

    const custom = createCustomLyrics(currentSong, raw, 'manual-search')
    setLyrics(custom)
    setActiveTab('view')
  }

  // Handle local file upload
  const handleUploadFile = async (e?: ChangeEvent<HTMLInputElement>) => {
    if (!currentSong) return

    // Try Electron IPC first
    if (typeof window.api?.selectLyricsFile === 'function') {
      try {
        const fileRes = await window.api.selectLyricsFile()
        if (fileRes && fileRes.text) {
          const custom = createCustomLyrics(currentSong, fileRes.text, 'upload')
          setLyrics(custom)
          setActiveTab('view')
          return
        }
      } catch (err) {
        console.warn('Native lyrics file picker failed, falling back to input:', err)
      }
    }

    // Web input fallback
    const file = e?.target?.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (event) => {
        const text = event.target?.result as string
        if (text) {
          const custom = createCustomLyrics(currentSong, text, 'upload')
          setLyrics(custom)
          setActiveTab('view')
        }
      }
      reader.readAsText(file)
    }
  }

  // Handle saving pasted lyrics
  const handleSavePasted = () => {
    if (!currentSong || !pasteContent.trim()) return
    const custom = createCustomLyrics(currentSong, pasteContent.trim(), 'pasted')
    setLyrics(custom)
    setActiveTab('view')
  }

  return (
    <div className="lyrics-panel-overlay">
      <div className="lyrics-panel-card">
        {/* Panel Header */}
        <div className="lyrics-header">
          <div className="lyrics-title-group">
            <div className="lyrics-icon-badge">
              <LyricsIcon size={16} color="var(--accent-primary)" />
            </div>
            <div>
              <h3 className="lyrics-track-title">
                {currentSong ? currentSong.title : 'No Track Playing'}
              </h3>
              <p className="lyrics-track-artist">
                {currentSong ? currentSong.artist : 'Select a song to display lyrics'}
              </p>
            </div>
          </div>

          <div className="lyrics-header-actions">
            {lyrics && (
              <span className="lyrics-type-badge">
                {lyrics.syncedLyrics ? 'SYNCED LRC' : 'PLAIN LYRICS'}
              </span>
            )}

            <button
              type="button"
              className={`lyrics-tab-btn ${activeTab === 'view' ? 'active' : ''}`}
              onClick={() => setActiveTab('view')}
              title="View lyrics"
            >
              Lyrics
            </button>

            <button
              type="button"
              className={`lyrics-tab-btn ${activeTab === 'search' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('search')
                if (!searchQuery && currentSong) {
                  setSearchQuery(`${currentSong.artist} ${currentSong.title}`)
                }
              }}
              title="Manual Search online"
            >
              <SearchIcon size={14} />
              <span>Search</span>
            </button>

            <button
              type="button"
              className={`lyrics-tab-btn ${activeTab === 'paste' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('paste')
                setPasteContent(lyrics?.plainLyrics || '')
              }}
              title="Paste or edit lyrics"
            >
              Paste / Edit
            </button>

            <button
              type="button"
              className="lyrics-close-btn"
              onClick={onClose}
              title="Close Lyrics Panel"
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>

        {/* Panel Body */}
        <div className="lyrics-body">
          {/* TAB 1: VIEW LYRICS */}
          {activeTab === 'view' && (
            <>
              {isLoading ? (
                <div className="lyrics-status-container">
                  <RefreshIcon size={28} className="spinning-icon" />
                  <p>Searching & retrieving lyrics...</p>
                </div>
              ) : !currentSong ? (
                <div className="lyrics-status-container">
                  <LyricsIcon size={36} color="var(--text-muted)" />
                  <p>Play a song to view lyrics</p>
                </div>
              ) : !lyrics ? (
                <div className="lyrics-status-container">
                  <LyricsIcon size={40} color="var(--text-muted)" />
                  <h4>No Lyrics Found</h4>
                  <p>We could not find lyrics automatically for this track.</p>
                  <div className="lyrics-fallback-actions">
                    <button
                      type="button"
                      className="cinema-pill-btn primary"
                      onClick={() => {
                        setActiveTab('search')
                        setSearchQuery(`${currentSong.artist} ${currentSong.title}`)
                        handlePerformSearch()
                      }}
                    >
                      <SearchIcon size={14} />
                      <span>Search Online</span>
                    </button>

                    <button
                      type="button"
                      className="cinema-pill-btn secondary"
                      onClick={() => {
                        if (typeof window.api?.selectLyricsFile === 'function') {
                          handleUploadFile()
                        } else {
                          fileInputRef.current?.click()
                        }
                      }}
                    >
                      <UploadIcon size={14} />
                      <span>Upload .LRC / .TXT</span>
                    </button>
                    <input
                      type="file"
                      ref={fileInputRef}
                      style={{ display: 'none' }}
                      accept=".lrc,.txt"
                      onChange={handleUploadFile}
                    />

                    <button
                      type="button"
                      className="cinema-pill-btn secondary"
                      onClick={() => setActiveTab('paste')}
                    >
                      Paste Lyrics
                    </button>
                  </div>
                </div>
              ) : lyrics.syncedLyrics && lyrics.syncedLyrics.length > 0 ? (
                /* SYNCED LRC VIEW */
                <div className="lyrics-scroll-content synced-mode" ref={lyricsContainerRef}>
                  <div className="lyrics-spacer-top" />
                  {lyrics.syncedLyrics.map((line, idx) => {
                    const isActive = idx === activeLineIndex
                    return (
                      <div
                        key={`${line.time}_${idx}`}
                        ref={isActive ? activeLineRef : null}
                        className={`lyrics-line-synced ${isActive ? 'active' : ''}`}
                        onClick={() => onSeek(line.time)}
                        title="Click to jump to line"
                      >
                        <span className="line-text">{line.text || '♪'}</span>
                      </div>
                    )
                  })}
                  <div className="lyrics-spacer-bottom" />
                </div>
              ) : (
                /* PLAIN TEXT LYRICS VIEW */
                <div className="lyrics-scroll-content plain-mode">
                  {lyrics.plainLyrics ? (
                    lyrics.plainLyrics.split(/\r?\n/).map((line, idx) => (
                      <p key={idx} className="lyrics-line-plain">
                        {line.trim() || '\u00A0'}
                      </p>
                    ))
                  ) : (
                    <p className="lyrics-line-plain">Empty lyrics content.</p>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 2: MANUAL SEARCH */}
          {activeTab === 'search' && (
            <div className="lyrics-search-panel">
              <form onSubmit={handlePerformSearch} className="lyrics-search-form">
                <input
                  type="text"
                  placeholder="Song title and artist (e.g. Buckshot Fever)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="lyrics-search-input"
                  autoFocus
                />
                <button type="submit" disabled={isSearching} className="cinema-pill-btn primary">
                  {isSearching ? (
                    <RefreshIcon size={14} className="spinning-icon" />
                  ) : (
                    <SearchIcon size={14} />
                  )}
                  <span>{isSearching ? 'Searching...' : 'Search'}</span>
                </button>
              </form>

              <div className="lyrics-results-list">
                {searchResults.length === 0 && !isSearching ? (
                  <div className="lyrics-empty-results">
                    <p>Enter title or artist and search LRCLib public database.</p>
                  </div>
                ) : (
                  searchResults.map((res) => (
                    <div
                      key={res.id}
                      className="lyrics-result-item"
                      onClick={() => handleSelectSearchResult(res)}
                    >
                      <div className="res-meta">
                        <span className="res-title">{res.trackName}</span>
                        <span className="res-artist">{res.artistName}</span>
                      </div>
                      <span className="res-badge">
                        {res.syncedLyrics ? 'Synchronized' : 'Plain text'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PASTE OR EDIT */}
          {activeTab === 'paste' && (
            <div className="lyrics-paste-panel">
              <p className="paste-help-text">
                Paste your lyrics below. Standard text or timestamped LRC format (
                <code>[01:23.45] lyric</code>) are supported.
              </p>
              <textarea
                value={pasteContent}
                onChange={(e) => setPasteContent(e.target.value)}
                placeholder="Paste lyrics or [00:15.00] timestamped LRC lines here..."
                className="lyrics-textarea"
                rows={12}
              />
              <div className="lyrics-paste-actions">
                <button
                  type="button"
                  className="cinema-pill-btn primary"
                  onClick={handleSavePasted}
                  disabled={!pasteContent.trim()}
                >
                  <CheckIcon size={14} />
                  <span>Save & Apply Lyrics</span>
                </button>
                <button
                  type="button"
                  className="cinema-pill-btn secondary"
                  onClick={() => setActiveTab('view')}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
