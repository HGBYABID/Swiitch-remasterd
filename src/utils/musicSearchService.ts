// Internet Music Search & Download Service
import { OnlineMusicTrack } from '../types'

async function resolveArchiveAudioFile(identifier: string): Promise<string | null> {
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}/files`)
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
    // Ignore metadata lookup error
  }
  return null
}

export async function searchInternetMusic(query: string): Promise<OnlineMusicTrack[]> {
  if (!query || !query.trim()) return []

  const trimmed = query.trim()
  const results: OnlineMusicTrack[] = []

  // 1. iTunes Search API (fast 30s previews + high-res artwork)
  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&entity=song&limit=18`
    const res = await fetch(itunesUrl)
    if (res.ok) {
      const data = await res.json()
      if (data.results && Array.isArray(data.results)) {
        for (const item of data.results) {
          if (item.previewUrl) {
            results.push({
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
        }
      }
    }
  } catch (err) {
    console.warn('iTunes search failed:', err)
  }

  // 2. Archive.org Open Audio (resolve actual audio file names via metadata)
  try {
    const archiveUrl = `https://archive.org/advancedsearch.php?q=mediatype%3Aaudio+AND+title%3A(${encodeURIComponent(trimmed)})&fl[]=identifier,title,creator&rows=8&output=json`
    const res = await fetch(archiveUrl)
    if (res.ok) {
      const data = await res.json()
      const docs = Array.isArray(data.response?.docs) ? data.response.docs : []
      const resolved = await Promise.all(
        docs.map(async (item: any) => {
          if (!item.identifier) return null
          const streamUrl = await resolveArchiveAudioFile(item.identifier)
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
          }
        })
      )
      for (const track of resolved) {
        if (track) results.push(track)
      }
    }
  } catch (err) {
    console.warn('Archive.org search failed:', err)
  }

  return results
}

export async function downloadTrackToLibrary(
  track: OnlineMusicTrack,
  onProgress?: (progress: number) => void,
  folderPath?: string
): Promise<{ success: boolean; error?: string }> {
  try {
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
