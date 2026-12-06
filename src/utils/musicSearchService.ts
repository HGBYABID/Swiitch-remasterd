// Internet Music Search & Download Service
import type { MusicSearchProvider, MusicSearchSource, OnlineMusicTrack } from '../types'
import type { YoutubeVideo } from '../vite-env'

export const MUSIC_SOURCE_LABELS: Record<OnlineMusicTrack['source'], string> = {
  itunes: 'iTunes',
  archive: 'Archive.org',
  youtube: 'YouTube',
  open: 'Open Audio'
}

export const MUSIC_PROVIDERS: MusicSearchProvider[] = ['itunes', 'archive', 'youtube']

export interface MusicSearchPartial {
  source: MusicSearchProvider
  tracks: OnlineMusicTrack[]
  error?: string
  fromCache: boolean
}

export interface MusicSearchOptions {
  source?: MusicSearchSource
  signal?: AbortSignal
  onPartial?: (partial: MusicSearchPartial) => void
}

/* -------------------------------------------------------------------------- */
/*  Persistent cache                                                          */
/* -------------------------------------------------------------------------- */

const CACHE_STORAGE_KEY = 'swiitch:music-search-cache:v2'
const CACHE_TTL_MS = 12 * 60 * 60 * 1000 // 12 hours
const CACHE_MAX_ENTRIES = 80

interface CacheEntry {
  tracks: OnlineMusicTrack[]
  ts: number
}

const memoryCache = new Map<string, CacheEntry>()
let cacheHydrated = false

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ')
}

function cacheKey(source: MusicSearchProvider, query: string): string {
  return `${source}|${normalizeQuery(query)}`
}

const MAX_CACHED_STRING = 400
const CACHE_TRACK_SOURCES = new Set<OnlineMusicTrack['source']>(['itunes', 'archive', 'youtube'])

function readCachedString(value: unknown, maxLen = MAX_CACHED_STRING): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > maxLen) return null
  return trimmed
}

function readHttpsUrl(value: unknown): string | undefined {
  const raw = readCachedString(value, 2048)
  if (!raw) return undefined
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? raw : undefined
  } catch {
    return undefined
  }
}

/**
 * localStorage is user-writable and may have been poisoned by another origin in
 * a shared webview. Never trust cached objects: rebuild every track from
 * primitives and drop anything with an unexpected shape or non-HTTPS URL.
 */
function sanitizeCachedTrack(value: unknown): OnlineMusicTrack | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const id = readCachedString(record.id)
  const title = readCachedString(record.title)
  const artist = readCachedString(record.artist)
  const source = record.source as OnlineMusicTrack['source']
  const audioStreamUrl = readHttpsUrl(record.audioStreamUrl)
  if (!id || !title || !artist || !CACHE_TRACK_SOURCES.has(source) || !audioStreamUrl) {
    return null
  }

  const durationRaw = record.durationSec
  const durationSec =
    typeof durationRaw === 'number' && Number.isFinite(durationRaw)
      ? Math.min(Math.max(durationRaw, 0), 24 * 60 * 60)
      : 0

  const track: OnlineMusicTrack = {
    id,
    title,
    artist,
    durationSec,
    audioStreamUrl,
    source
  }

  const album = readCachedString(record.album)
  if (album) track.album = album
  const genre = readCachedString(record.genre)
  if (genre) track.genre = genre
  const channel = readCachedString(record.channel)
  if (channel) track.channel = channel
  const artworkUrl = readHttpsUrl(record.artworkUrl)
  if (artworkUrl) track.artworkUrl = artworkUrl
  const videoUrl = readHttpsUrl(record.videoUrl)
  if (videoUrl) track.videoUrl = videoUrl
  if (typeof record.isFullTrack === 'boolean') track.isFullTrack = record.isFullTrack
  if (typeof record.viewCount === 'number' && Number.isFinite(record.viewCount)) {
    track.viewCount = Math.max(0, record.viewCount)
  }

  return track
}

function hydrateCache() {
  if (cacheHydrated) return
  cacheHydrated = true
  if (typeof localStorage === 'undefined') return
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY)
    if (!raw) return
    const entries = JSON.parse(raw) as unknown
    if (!Array.isArray(entries)) return
    const now = Date.now()
    for (const item of entries) {
      if (!Array.isArray(item) || item.length !== 2) continue
      const [key, entry] = item
      if (typeof key !== 'string' || key.length > 512) continue
      if (!entry || typeof entry !== 'object') continue
      const record = entry as Record<string, unknown>
      if (!Array.isArray(record.tracks) || typeof record.ts !== 'number') continue
      if (!Number.isFinite(record.ts) || now - record.ts > CACHE_TTL_MS) continue
      const tracks = record.tracks
        .map(sanitizeCachedTrack)
        .filter((track): track is OnlineMusicTrack => track !== null)
        .slice(0, 100)
      if (!tracks.length) continue
      memoryCache.set(key, { tracks, ts: record.ts })
    }
  } catch {
    // Ignore corrupt cache
  }
}

function persistCache() {
  if (typeof localStorage === 'undefined') return
  try {
    const entries = [...memoryCache.entries()]
      .sort((a, b) => b[1].ts - a[1].ts)
      .slice(0, CACHE_MAX_ENTRIES)
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // Quota exceeded / private mode: memory cache still works
  }
}

function readCache(source: MusicSearchProvider, query: string): OnlineMusicTrack[] | null {
  hydrateCache()
  const key = cacheKey(source, query)
  const entry = memoryCache.get(key)
  if (!entry) return null
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    memoryCache.delete(key)
    return null
  }
  return entry.tracks
}

function writeCache(source: MusicSearchProvider, query: string, tracks: OnlineMusicTrack[]) {
  if (!tracks.length) return
  hydrateCache()
  memoryCache.set(cacheKey(source, query), { tracks, ts: Date.now() })
  persistCache()
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
  signal: AbortSignal | undefined,
  label: string
): Promise<Response> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')

  const controller = new AbortController()
  let timedOut = false
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    return await fetch(url, { signal: controller.signal })
  } catch (err) {
    if (timedOut) {
      throw new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`)
    }
    throw err
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      }
    )
  })
}

async function resolveArchiveAudioFile(
  identifier: string,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(
      `https://archive.org/metadata/${encodeURIComponent(identifier)}/files`,
      3000,
      signal,
      'Archive.org metadata'
    )
    if (!res.ok) return null
    const data = await res.json()
    if (!Array.isArray(data?.result)) return null
    const mp3 = data.result.find(
      (f: any) =>
        typeof f?.name === 'string' &&
        /\.(mp3|m4a|ogg|flac)$/i.test(f.name) &&
        !f.name.endsWith('_64kb.mp3')
    )
    if (mp3?.name) {
      return `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(mp3.name)}`
    }
  } catch {
    // Ignore metadata lookup error; other results can still render.
  }
  return null
}

/* -------------------------------------------------------------------------- */
/*  Providers                                                                 */
/* -------------------------------------------------------------------------- */

async function searchItunes(query: string, signal?: AbortSignal): Promise<OnlineMusicTrack[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=18`
  const res = await fetchWithTimeout(url, 3500, signal, 'iTunes')
  if (!res.ok) throw new Error(`iTunes returned HTTP ${res.status}`)

  const data = await res.json()
  const items = Array.isArray(data?.results) ? data.results : []
  const tracks: OnlineMusicTrack[] = []

  for (const item of items) {
    if (!item?.previewUrl) continue
    tracks.push({
      id: `itunes_${item.trackId}`,
      title: item.trackName || 'Unknown Title',
      artist: item.artistName || 'Unknown Artist',
      album: item.collectionName || 'Single',
      durationSec: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 30,
      artworkUrl: item.artworkUrl100
        ? item.artworkUrl100.replace('100x100bb', '600x600bb')
        : undefined,
      audioStreamUrl: item.previewUrl,
      source: 'itunes',
      genre: item.primaryGenreName,
      isFullTrack: false
    })
  }

  return tracks
}

async function searchArchive(query: string, signal?: AbortSignal): Promise<OnlineMusicTrack[]> {
  const url = `https://archive.org/advancedsearch.php?q=mediatype%3Aaudio+AND+title%3A(${encodeURIComponent(query)})&fl[]=identifier,title,creator&rows=6&output=json`
  const res = await fetchWithTimeout(url, 4500, signal, 'Archive.org')
  if (!res.ok) throw new Error(`Archive.org returned HTTP ${res.status}`)

  const data = await res.json()
  const docs = Array.isArray(data.response?.docs) ? data.response.docs.slice(0, 6) : []
  if (!docs.length) return []

  const settled = await Promise.allSettled(
    docs.map(async (item: any) => {
      if (!item?.identifier) return null
      const streamUrl = await resolveArchiveAudioFile(item.identifier, signal)
      if (!streamUrl) return null
      return {
        id: `archive_${item.identifier}`,
        title: item.title || item.identifier,
        artist: item.creator || 'Internet Archive',
        durationSec: 210,
        audioStreamUrl: streamUrl,
        source: 'archive' as const,
        genre: 'Open Audio',
        isFullTrack: true
      } satisfies OnlineMusicTrack
    })
  )

  return settled
    .filter(
      (r): r is PromiseFulfilledResult<OnlineMusicTrack | null> => r.status === 'fulfilled'
    )
    .map((r) => r.value)
    .filter((t): t is OnlineMusicTrack => Boolean(t))
}

async function searchYoutube(query: string, signal?: AbortSignal): Promise<OnlineMusicTrack[]> {
  if (!window.api?.searchYoutube) {
    throw new Error('YouTube search is not available in this build')
  }

  const videos: YoutubeVideo[] = await withTimeout(
    window.api.searchYoutube(query, 12),
    12000,
    'YouTube search timed out (try updating yt-dlp)'
  )
  if (signal?.aborted) return []

  return videos.map((video) => ({
    id: `youtube_${video.id}`,
    title: video.title || 'Untitled video',
    artist: video.channel || 'YouTube',
    durationSec: video.durationSec || 0,
    artworkUrl: video.thumbnailUrl,
    audioStreamUrl: video.url,
    videoUrl: video.url,
    source: 'youtube' as const,
    genre: 'YouTube',
    isFullTrack: true,
    channel: video.channel,
    viewCount: video.viewCount
  }))
}

/* -------------------------------------------------------------------------- */
/*  Orchestrator                                                              */
/* -------------------------------------------------------------------------- */

function dedupeTracks(tracks: OnlineMusicTrack[]): OnlineMusicTrack[] {
  const seen = new Set<string>()
  const out: OnlineMusicTrack[] = []
  for (const track of tracks) {
    const key = `${track.source}|${track.id}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(track)
  }
  return out
}

export function mergeTracks(
  current: OnlineMusicTrack[],
  incoming: OnlineMusicTrack[]
): OnlineMusicTrack[] {
  return dedupeTracks([...current, ...incoming])
}

async function runProvider(
  provider: MusicSearchProvider,
  query: string,
  signal?: AbortSignal
): Promise<OnlineMusicTrack[]> {
  if (provider === 'itunes') return searchItunes(query, signal)
  if (provider === 'archive') return searchArchive(query, signal)
  return searchYoutube(query, signal)
}

/**
 * Searches the selected providers in parallel and reports each provider's
 * results as soon as they are ready. A slow or broken provider can never block
 * the rest of the results from rendering.
 */
export async function searchInternetMusic(
  query: string,
  options: MusicSearchOptions = {}
): Promise<OnlineMusicTrack[]> {
  if (!query || !query.trim()) return []

  const mode = options.source ?? 'all'
  const providers: MusicSearchProvider[] = mode === 'all' ? MUSIC_PROVIDERS : [mode]
  const collected: Partial<Record<MusicSearchProvider, OnlineMusicTrack[]>> = {}

  const jobs = providers.map(async (provider) => {
    const cached = readCache(provider, query)
    if (cached) {
      collected[provider] = cached
      options.onPartial?.({ source: provider, tracks: cached, fromCache: true })
      return
    }

    try {
      const tracks = await runProvider(provider, query, options.signal)
      if (options.signal?.aborted) return
      collected[provider] = tracks
      writeCache(provider, query, tracks)
      options.onPartial?.({ source: provider, tracks, fromCache: false })
    } catch (err: any) {
      if (options.signal?.aborted) return
      options.onPartial?.({
        source: provider,
        tracks: [],
        error: err?.message || String(err),
        fromCache: false
      })
    }
  })

  await Promise.all(jobs)

  const merged: OnlineMusicTrack[] = []
  for (const provider of providers) {
    merged.push(...dedupeTracks(collected[provider] ?? []))
  }
  return merged
}

/* -------------------------------------------------------------------------- */
/*  Download                                                                  */
/* -------------------------------------------------------------------------- */

export type TrackDownloadChoice =
  | { kind: 'audio' }
  | { kind: 'video'; maxHeight?: number }

export async function downloadTrackToLibrary(
  track: OnlineMusicTrack,
  onProgress?: (progress: number) => void,
  folderPath?: string,
  choice: TrackDownloadChoice = { kind: 'audio' }
): Promise<{ success: boolean; error?: string }> {
  try {
    if (track.source === 'youtube') {
      const url = track.videoUrl || track.audioStreamUrl

      if (choice.kind === 'video') {
        if (!window.api?.downloadYoutubeVideo) {
          return {
            success: false,
            error: 'Video downloads require the desktop build'
          }
        }
        if (onProgress) onProgress(10)
        const res = await window.api.downloadYoutubeVideo({
          url,
          title: track.title,
          artist: track.artist,
          folderPath,
          maxHeight: choice.maxHeight
        })
        if (res.success && onProgress) onProgress(100)
        return { success: res.success, error: res.error }
      }

      if (!window.api?.downloadYoutubeAudio) {
        return {
          success: false,
          error: 'YouTube downloads require yt-dlp and a desktop build'
        }
      }
      if (onProgress) onProgress(20)
      const res = await window.api.downloadYoutubeAudio({
        url,
        title: track.title,
        artist: track.artist,
        folderPath
      })
      if (res.success && onProgress) onProgress(100)
      return { success: res.success, error: res.error }
    }

    if (onProgress) onProgress(25)

    if (window.api?.downloadInternetSong) {
      const res = await window.api.downloadInternetSong({
        url: track.audioStreamUrl,
        title: track.title,
        artist: track.artist,
        folderPath
      })
      if (onProgress) onProgress(100)
      return { success: res.success, error: res.error }
    }

    return { success: false, error: 'Desktop downloader not available' }
  } catch (err: any) {
    console.error('Download track failed:', err)
    return { success: false, error: err.message || 'Download failed' }
  }
}
