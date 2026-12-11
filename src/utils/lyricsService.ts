import { LyricsLine, SongLyrics, SongItem } from '../types'

// Parse LRC timestamped string into structured lines
export function parseLRC(lrcText: string): LyricsLine[] {
  if (!lrcText) return []

  const lines = lrcText.split(/\r?\n/)
  const result: LyricsLine[] = []
  const timeRegex = /\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\]/g

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue

    // Find all timestamp tags in the line
    const matches = Array.from(trimmed.matchAll(timeRegex))
    if (matches.length > 0) {
      // Extract text content after stripping all [mm:ss.xx] tags
      const text = trimmed.replace(timeRegex, '').trim()
      for (const match of matches) {
        const mins = parseInt(match[1], 10)
        const secs = parseInt(match[2], 10)
        const frac = match[3] ? parseFloat(`0.${match[3]}`) : 0
        const time = mins * 60 + secs + frac

        result.push({ time, text })
      }
    }
  }

  // Sort by time ascending
  result.sort((a, b) => a.time - b.time)
  return result
}

// Format plain text lyrics into lines with artificial spacing
export function formatPlainLyrics(plain: string): string[] {
  if (!plain) return []
  return plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
}

const CACHE_PREFIX = 'switch_lyrics_cache_'

export function getCachedLyrics(songId: string, title: string, artist: string): SongLyrics | null {
  try {
    const key = `${CACHE_PREFIX}${songId}`
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw)

    // Secondary fallback key by title+artist
    const altKey = `${CACHE_PREFIX}${title.toLowerCase().trim()}_${artist.toLowerCase().trim()}`
    const altRaw = localStorage.getItem(altKey)
    if (altRaw) return JSON.parse(altRaw)
  } catch {
    // Ignore storage issues
  }
  return null
}

export function saveCachedLyrics(lyrics: SongLyrics): void {
  try {
    const key = `${CACHE_PREFIX}${lyrics.songId}`
    localStorage.setItem(key, JSON.stringify(lyrics))

    const altKey = `${CACHE_PREFIX}${lyrics.title.toLowerCase().trim()}_${lyrics.artist.toLowerCase().trim()}`
    localStorage.setItem(altKey, JSON.stringify(lyrics))
  } catch {
    // Ignore storage issues
  }
}

// Automatically detect or fetch lyrics for a song
export async function detectOrFetchLyrics(song: SongItem): Promise<SongLyrics | null> {
  // 1. Check local cache first
  const cached = getCachedLyrics(song.id, song.title, song.artist)
  if (cached) {
    return cached
  }

  const hasNativeMatcher =
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in window &&
    typeof window.api?.fetchLyrics === 'function'

  // 2. Native Rust matcher: reads tags/duration, checks sidecar + embedded
  // lyrics, then searches LRCLib and Lyrics.ovh.
  if (hasNativeMatcher && window.api?.fetchLyrics) {
    try {
      const native = await window.api.fetchLyrics({
        title: song.title,
        artist: song.artist,
        path: song.path
      })

      if (native && (native.plainLyrics || native.syncedLyrics)) {
        const synced = native.syncedLyrics ? parseLRC(native.syncedLyrics) : undefined
        const plain =
          native.plainLyrics ||
          (synced && synced.length > 0 ? synced.map((line) => line.text).join('\n') : '')

        if (plain || (synced && synced.length > 0)) {
          const songLyrics: SongLyrics = {
            songId: song.id,
            title: song.title,
            artist: song.artist,
            plainLyrics: plain,
            syncedLyrics: synced && synced.length > 0 ? synced : undefined,
            source: 'auto',
            lastUpdated: Date.now()
          }
          saveCachedLyrics(songLyrics)
          return songLyrics
        }
      }
    } catch (err) {
      console.warn('Native lyrics fetch failed, falling back:', err)
    }
  }

  // 3. Check local file on user's disk (.lrc or .txt in same folder)
  if (window.api && window.api.getLocalLyrics && song.path) {
    try {
      const localResult = await window.api.getLocalLyrics(song.path)
      if (localResult && localResult.text && localResult.text.trim()) {
        const synced = localResult.isLrc ? parseLRC(localResult.text) : undefined
        const songLyrics: SongLyrics = {
          songId: song.id,
          title: song.title,
          artist: song.artist,
          plainLyrics: localResult.text,
          syncedLyrics: synced && synced.length > 0 ? synced : undefined,
          source: 'auto',
          lastUpdated: Date.now()
        }
        saveCachedLyrics(songLyrics)
        return songLyrics
      }
    } catch (err) {
      console.warn('Failed local lyrics lookup:', err)
    }
  }

  // The native matcher already checked local, embedded, LRCLib, and
  // Lyrics.ovh sources. Avoid repeating the same requests in the webview.
  if (hasNativeMatcher) {
    return null
  }

  // 3. Online Fetch: Try LRCLib API (public, no api key required)
  try {
    const cleanArtist = song.artist === 'Unknown Artist' ? '' : song.artist
    const queryArtist = encodeURIComponent(cleanArtist)
    const queryTitle = encodeURIComponent(song.title)

    let lrclibUrl = `https://lrclib.net/api/get?track_name=${queryTitle}`
    if (cleanArtist) {
      lrclibUrl += `&artist_name=${queryArtist}`
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 6000)

    const res = await fetch(lrclibUrl, {
      signal: controller.signal
    })
    clearTimeout(timeout)

    if (res.ok) {
      const data = await res.json()
      const synced = data.syncedLyrics ? parseLRC(data.syncedLyrics) : undefined
      const plain = data.plainLyrics || (synced ? synced.map((s) => s.text).join('\n') : '')

      if (plain || (synced && synced.length > 0)) {
        const songLyrics: SongLyrics = {
          songId: song.id,
          title: song.title,
          artist: song.artist,
          plainLyrics: plain,
          syncedLyrics: synced && synced.length > 0 ? synced : undefined,
          source: 'auto',
          lastUpdated: Date.now()
        }
        saveCachedLyrics(songLyrics)
        return songLyrics
      }
    }
  } catch (err) {
    // Network or timeout error
    console.warn('LRCLib get fetch failed, trying search fallback:', err)
  }

  // 4. Online Search Fallback on LRCLib
  try {
    const searchQuery = encodeURIComponent(
      `${song.artist !== 'Unknown Artist' ? song.artist : ''} ${song.title}`.trim()
    )
    const searchRes = await fetch(`https://lrclib.net/api/search?q=${searchQuery}`)
    if (searchRes.ok) {
      const results = await searchRes.json()
      if (Array.isArray(results) && results.length > 0) {
        const match = results[0]
        const synced = match.syncedLyrics ? parseLRC(match.syncedLyrics) : undefined
        const plain = match.plainLyrics || (synced ? synced.map((s) => s.text).join('\n') : '')

        if (plain || (synced && synced.length > 0)) {
          const songLyrics: SongLyrics = {
            songId: song.id,
            title: song.title,
            artist: song.artist,
            plainLyrics: plain,
            syncedLyrics: synced && synced.length > 0 ? synced : undefined,
            source: 'auto',
            lastUpdated: Date.now()
          }
          saveCachedLyrics(songLyrics)
          return songLyrics
        }
      }
    }
  } catch (err) {
    console.warn('LRCLib search fallback error:', err)
  }

  // 5. Final fallback: lyrics.ovh
  if (song.artist && song.artist !== 'Unknown Artist' && song.title) {
    try {
      const ovhRes = await fetch(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(song.artist)}/${encodeURIComponent(song.title)}`
      )
      if (ovhRes.ok) {
        const data = await ovhRes.json()
        if (data.lyrics && data.lyrics.trim()) {
          const songLyrics: SongLyrics = {
            songId: song.id,
            title: song.title,
            artist: song.artist,
            plainLyrics: data.lyrics.trim(),
            source: 'auto',
            lastUpdated: Date.now()
          }
          saveCachedLyrics(songLyrics)
          return songLyrics
        }
      }
    } catch (err) {
      console.warn('Lyrics.ovh fetch failed:', err)
    }
  }

  return null
}

// Manual search on LRCLib for any query
export async function searchLyricsOnline(query: string): Promise<
  Array<{
    id: number
    trackName: string
    artistName: string
    plainLyrics?: string
    syncedLyrics?: string
  }>
> {
  if (!query.trim()) return []

  if (typeof window.api?.searchLyrics === 'function') {
    try {
      const native = await window.api.searchLyrics(query.trim())
      if (native.length > 0) {
        return native.map((result) => ({
          id: result.id,
          trackName: result.trackName,
          artistName: result.artistName,
          plainLyrics: result.plainLyrics ?? undefined,
          syncedLyrics: result.syncedLyrics ?? undefined
        }))
      }
    } catch (err) {
      console.warn('Native lyrics search failed, falling back:', err)
    }
  }

  try {
    const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query.trim())}`)
    if (res.ok) {
      const data = await res.json()
      return Array.isArray(data) ? data : []
    }
  } catch (err) {
    console.error('Failed manual search lyrics:', err)
  }
  return []
}

// Parse user uploaded or pasted lyrics
export function createCustomLyrics(
  song: SongItem,
  rawText: string,
  source: 'upload' | 'pasted' | 'manual-search'
): SongLyrics {
  const synced = parseLRC(rawText)
  const isLrc = synced.length > 0

  const songLyrics: SongLyrics = {
    songId: song.id,
    title: song.title,
    artist: song.artist,
    plainLyrics: rawText,
    syncedLyrics: isLrc ? synced : undefined,
    source,
    lastUpdated: Date.now()
  }

  saveCachedLyrics(songLyrics)
  return songLyrics
}
