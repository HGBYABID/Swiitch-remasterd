import type {
  MusicAPI,
  SongItem,
  VideoFileItem,
  YoutubeStream,
  YoutubeVideo
} from '../vite-env'
import type { OfflineMediaItem } from '../types'
import {
  idbGetStudyData,
  idbGetUserProfile,
  idbListOfflineMedia,
  idbSaveOfflineMedia,
  idbSaveStudyData,
  idbSaveUserProfile,
  readSyncConfigSync
} from './idbStore'

const blobUrlCache = new Map<string, string>()

function getCachedBlobUrl(item: OfflineMediaItem): string {
  const existing = blobUrlCache.get(item.id)
  if (existing) return existing
  const url = URL.createObjectURL(item.blob)
  blobUrlCache.set(item.id, url)
  return url
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function parseMediaMeta(filename: string): { title: string; artist: string; ext: string } {
  const dotIdx = filename.lastIndexOf('.')
  const ext = dotIdx > 0 ? filename.slice(dotIdx + 1).toUpperCase() : 'MP3'
  const base = dotIdx > 0 ? filename.slice(0, dotIdx) : filename
  const dashIdx = base.indexOf(' - ')
  if (dashIdx > 0) {
    return {
      artist: base.slice(0, dashIdx).trim() || 'Unknown Artist',
      title: base.slice(dashIdx + 3).trim() || base,
      ext
    }
  }
  return { artist: 'Phone Library', title: base, ext }
}

function pickFiles(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve([])
      return
    }
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.multiple = multiple
    input.style.display = 'none'
    let settled = false
    const finish = (files: File[]) => {
      if (settled) return
      settled = true
      window.removeEventListener('focus', onFocus)
      input.remove()
      resolve(files)
    }
    const onFocus = () => {
      window.setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finish([])
        }
      }, 450)
    }
    input.onchange = () => {
      finish(input.files ? Array.from(input.files) : [])
    }
    window.addEventListener('focus', onFocus, { once: true })
    document.body.appendChild(input)
    input.click()
  })
}

function getPairedServerBase(): { url: string; token: string } | null {
  const cfg = readSyncConfigSync()
  if (cfg.mode !== 'solo' && cfg.serverUrl && cfg.token) {
    return { url: cfg.serverUrl.replace(/\/+$/, ''), token: cfg.token }
  }
  return null
}

async function fetchRemoteMediaSongs(): Promise<SongItem[]> {
  const server = getPairedServerBase()
  if (!server) return []
  try {
    const resp = await fetch(`${server.url}/api/media/songs`, {
      headers: { Authorization: `Bearer ${server.token}` }
    })
    if (!resp.ok) return []
    const rows = (await resp.json()) as SongItem[]
    if (!Array.isArray(rows)) return []
    return rows.map((song) => ({
      ...song,
      url: song.url.startsWith('http')
        ? song.url
        : `${server.url}${song.url}${song.url.includes('?') ? '&' : '?'}token=${encodeURIComponent(server.token)}`
    }))
  } catch {
    return []
  }
}

async function fetchRemoteMediaVideos(): Promise<VideoFileItem[]> {
  const server = getPairedServerBase()
  if (!server) return []
  try {
    const resp = await fetch(`${server.url}/api/media/videos`, {
      headers: { Authorization: `Bearer ${server.token}` }
    })
    if (!resp.ok) return []
    const rows = (await resp.json()) as VideoFileItem[]
    if (!Array.isArray(rows)) return []
    return rows.map((video) => ({
      ...video,
      url: video.url.startsWith('http')
        ? video.url
        : `${server.url}${video.url}${video.url.includes('?') ? '&' : '?'}token=${encodeURIComponent(server.token)}`
    }))
  } catch {
    return []
  }
}

export function createWebMusicApi(): MusicAPI {
  return {
    getMediaServerPort: async () => 0,

    resolveMediaUrl: async (filePath: string) => {
      if (!filePath) return ''
      if (
        filePath.startsWith('http://') ||
        filePath.startsWith('https://') ||
        filePath.startsWith('blob:')
      ) {
        return filePath
      }
      const existing = blobUrlCache.get(filePath)
      if (existing) return existing
      const items = await idbListOfflineMedia()
      const found = items.find((item) => item.id === filePath)
      return found ? getCachedBlobUrl(found) : filePath
    },

    proxyMediaUrl: async (remoteUrl: string) => {
      if (!remoteUrl) return ''
      const server = getPairedServerBase()
      if (server && (remoteUrl.startsWith('http://') || remoteUrl.startsWith('https://'))) {
        return `${server.url}/api/media/proxy?url=${encodeURIComponent(remoteUrl)}&token=${encodeURIComponent(server.token)}`
      }
      return remoteUrl
    },

    getSongs: async (): Promise<SongItem[]> => {
      const [localItems, remoteSongs] = await Promise.all([
        idbListOfflineMedia('song'),
        fetchRemoteMediaSongs()
      ])
      const localSongs: SongItem[] = localItems.map((item) => {
        const parsed = parseMediaMeta(item.name)
        return {
          id: item.id,
          title: item.title || parsed.title,
          artist: item.artist || parsed.artist,
          filename: item.name,
          path: item.id,
          url: getCachedBlobUrl(item),
          size: item.size,
          sizeFormatted: item.sizeFormatted,
          extension: parsed.ext,
          mtime: item.addedAt
        }
      })

      const seen = new Set(localSongs.map((s) => `${s.artist.toLowerCase()}::${s.title.toLowerCase()}`))
      const merged = [...localSongs]
      for (const remote of remoteSongs) {
        const key = `${remote.artist.toLowerCase()}::${remote.title.toLowerCase()}`
        if (!seen.has(key)) {
          merged.push(remote)
        }
      }
      return merged
    },

    selectFolder: async (): Promise<string | null> => {
      const files = await pickFiles('audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac,.opus', true)
      if (files.length === 0) return null
      for (const file of files) {
        const meta = parseMediaMeta(file.name)
        const item: OfflineMediaItem = {
          id: `offline_song_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          type: 'song',
          blob: file,
          size: file.size,
          sizeFormatted: formatBytes(file.size),
          addedAt: Date.now(),
          artist: meta.artist,
          title: meta.title
        }
        await idbSaveOfflineMedia(item)
      }
      return 'Device Offline Library'
    },

    openInFolder: async () => {},

    getDefaultFolder: async () => 'Device Offline Library',

    getUserProfile: idbGetUserProfile,

    saveUserProfile: idbSaveUserProfile,

    getStudyData: idbGetStudyData,

    saveStudyData: async (data: any) => {
      return idbSaveStudyData(data)
    },

    saveRemixFile: async ({ filename, buffer }) => {
      const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
      const safeBytes = new Uint8Array(u8.byteLength)
      safeBytes.set(u8)
      const blob = new Blob([safeBytes.buffer], { type: 'audio/wav' })
      const meta = parseMediaMeta(filename)
      const item: OfflineMediaItem = {
        id: `offline_remix_${Date.now()}`,
        name: filename,
        type: 'song',
        blob,
        size: blob.size,
        sizeFormatted: formatBytes(blob.size),
        addedAt: Date.now(),
        artist: 'Switch Remix Lab',
        title: meta.title
      }
      await idbSaveOfflineMedia(item)
      return { success: true, filePath: item.id, filename }
    },

    selectVideo: async (): Promise<VideoFileItem | null> => {
      const files = await pickFiles('video/*,.mp4,.webm,.mkv,.mov', false)
      const file = files[0]
      if (!file) return null
      const item: OfflineMediaItem = {
        id: `offline_video_${Date.now()}`,
        name: file.name,
        type: 'video',
        blob: file,
        size: file.size,
        sizeFormatted: formatBytes(file.size),
        addedAt: Date.now(),
        title: file.name
      }
      await idbSaveOfflineMedia(item)
      return {
        path: item.id,
        url: getCachedBlobUrl(item),
        name: file.name,
        sizeFormatted: item.sizeFormatted
      }
    },

    listLocalVideos: async (): Promise<VideoFileItem[]> => {
      const [localItems, remoteVideos] = await Promise.all([
        idbListOfflineMedia('video'),
        fetchRemoteMediaVideos()
      ])
      const localVideos: VideoFileItem[] = localItems.map((item) => ({
        path: item.id,
        url: getCachedBlobUrl(item),
        name: item.name,
        sizeFormatted: item.sizeFormatted
      }))
      return [...localVideos, ...remoteVideos]
    },

    getLocalLyrics: async () => null,

    fetchLyrics: async () => null,

    searchLyrics: async () => [],

    selectLyricsFile: async () => {
      const files = await pickFiles('.lrc,.txt,text/plain', false)
      const file = files[0]
      if (!file) return null
      const text = await file.text()
      return {
        path: file.name,
        filename: file.name,
        text,
        isLrc: file.name.toLowerCase().endsWith('.lrc')
      }
    },

    saveTextFile: async (defaultName: string, content: string) => {
      const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = defaultName
      anchor.click()
      URL.revokeObjectURL(url)
      return defaultName
    },

    exportNotesFolder: async (notes: Array<{ filename: string; content: string }>) => {
      if (notes.length === 0 || notes.length > 50) return null
      for (const note of notes) {
        const blob = new Blob([note.content], { type: 'text/markdown;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = note.filename
        anchor.click()
        URL.revokeObjectURL(url)
        await new Promise((resolve) => window.setTimeout(resolve, 120))
      }
      return 'your downloads folder'
    },

    importNotesFolder: async () => {
      const files = await pickFiles('.md,.markdown,.txt,text/markdown,text/plain', true)
      const out: Array<{ name: string; content: string; modified: number }> = []
      for (const file of files.slice(0, 200)) {
        if (file.size > 1_000_000) continue
        out.push({
          name: file.name,
          content: await file.text(),
          modified: file.lastModified || Date.now()
        })
      }
      return out.length > 0 ? out : null
    },

    setWindowTitle: async (title: string) => {
      if (typeof document !== 'undefined') {
        document.title = title
      }
    },

    sendDesktopNotification: async (title: string, body: string) => {
      if (typeof Notification === 'undefined') return false
      try {
        let perm = Notification.permission
        if (perm === 'default') {
          perm = await Notification.requestPermission()
        }
        if (perm !== 'granted') return false
        new Notification(title, { body, icon: '/icon-192.png' })
        return true
      } catch {
        return false
      }
    },

    downloadInternetSong: async ({ url, title, artist }) => {
      const server = getPairedServerBase()
      const targetUrl = server
        ? `${server.url}/api/media/proxy?url=${encodeURIComponent(url)}&token=${encodeURIComponent(server.token)}`
        : url
      try {
        const resp = await fetch(targetUrl)
        if (!resp.ok) {
          return { success: false, error: `Download failed (${resp.status})` }
        }
        const blob = await resp.blob()
        const safeName = `${artist} - ${title}.mp3`.replace(/[/\\:*?"<>|]/g, '_')
        const item: OfflineMediaItem = {
          id: `offline_dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: safeName,
          type: 'song',
          blob,
          size: blob.size,
          sizeFormatted: formatBytes(blob.size),
          addedAt: Date.now(),
          artist,
          title
        }
        await idbSaveOfflineMedia(item)
        return { success: true, filename: safeName, path: item.id }
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || 'Could not download audio in browser mode.'
        }
      }
    },

    searchYoutube: async (query: string, limit = 12): Promise<YoutubeVideo[]> => {
      const server = getPairedServerBase()
      if (!server) {
        throw new Error(
          'Connect to your PC Sync Vault on Wi-Fi to search YouTube from your phone.'
        )
      }
      const resp = await fetch(
        `${server.url}/api/youtube/search?q=${encodeURIComponent(query)}&limit=${limit}`,
        { headers: { Authorization: `Bearer ${server.token}` } }
      )
      if (!resp.ok) {
        throw new Error(`PC YouTube search failed (${resp.status})`)
      }
      return (await resp.json()) as YoutubeVideo[]
    },

    resolveYoutubeStream: async (
      url: string,
      mode: 'audio' | 'video' = 'audio'
    ): Promise<YoutubeStream> => {
      const server = getPairedServerBase()
      if (!server) {
        throw new Error(
          'Connect to your PC Sync Vault on Wi-Fi to stream YouTube from your phone.'
        )
      }
      const resp = await fetch(
        `${server.url}/api/youtube/stream?url=${encodeURIComponent(url)}&mode=${mode}`,
        { headers: { Authorization: `Bearer ${server.token}` } }
      )
      if (!resp.ok) {
        throw new Error(`PC stream resolve failed (${resp.status})`)
      }
      return (await resp.json()) as YoutubeStream
    },

    downloadYoutubeAudio: async (payload) => {
      const server = getPairedServerBase()
      if (!server) {
        return {
          success: false,
          error: 'Connect to your PC Sync Vault on Wi-Fi to download YouTube audio.'
        }
      }
      try {
        const resp = await fetch(`${server.url}/api/youtube/download-audio`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${server.token}`
          },
          body: JSON.stringify(payload)
        })
        return await resp.json()
      } catch (err: any) {
        return { success: false, error: err?.message || 'PC download failed' }
      }
    },

    downloadYoutubeVideo: async (payload) => {
      const server = getPairedServerBase()
      if (!server) {
        return {
          success: false,
          error: 'Connect to your PC Sync Vault on Wi-Fi to download YouTube video.'
        }
      }
      try {
        const resp = await fetch(`${server.url}/api/youtube/download-video`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${server.token}`
          },
          body: JSON.stringify(payload)
        })
        return await resp.json()
      } catch (err: any) {
        return { success: false, error: err?.message || 'PC download failed' }
      }
    }
  }
}
