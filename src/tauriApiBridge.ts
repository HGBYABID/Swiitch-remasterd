import { invoke } from '@tauri-apps/api/core'
import { createWebMusicApi } from './storage/webApiAdapter'
import type { SyncServerStatus } from './types'
import type {
  FetchedLyrics,
  LyricsSearchResult,
  MusicAPI,
  SongItem,
  VideoFileItem,
  YoutubeStream,
  YoutubeVideo
} from './vite-env'

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export function isAndroidRuntime(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
}

let cachedMediaPort: number | null = null
let portPromise: Promise<number> | null = null

async function fetchMediaPort(): Promise<number> {
  if (cachedMediaPort && cachedMediaPort > 0) return cachedMediaPort
  if (!portPromise) {
    portPromise = invoke<number>('get_media_server_port')
      .then((port) => {
        cachedMediaPort = port
        return port
      })
      .catch((err) => {
        console.error('Failed to get media server port:', err)
        portPromise = null
        return 0
      })
  }
  return portPromise
}

export function setupTauriBridge() {
  if (!isTauriRuntime() || isAndroidRuntime()) {
    const webApi = createWebMusicApi()
    window.api = webApi
    window.electron = {
      ipcRenderer: {
        invoke: async () => null
      }
    }
    return
  }

  // Eagerly resolve local HTTP streaming server port at startup
  void fetchMediaPort()

  const api: MusicAPI = {
    getMediaServerPort: fetchMediaPort,

    resolveMediaUrl: async (filePath: string): Promise<string> => {
      if (!filePath) return ''
      if (filePath.startsWith('http://') || filePath.startsWith('https://') || filePath.startsWith('blob:')) {
        return filePath
      }
      // Convert any stale legacy media:// URI back to file path first
      let normalized = filePath
      if (normalized.startsWith('media://')) {
        normalized = normalized.replace(/^media:\/\/(localhost)?/, '')
        try {
          normalized = decodeURIComponent(normalized)
        } catch {
          // Keep as is
        }
        if (!normalized.startsWith('/')) normalized = '/' + normalized
      }
      const port = await fetchMediaPort()
      if (port > 0) {
        return `http://127.0.0.1:${port}/media?path=${encodeURIComponent(normalized)}`
      }
      try {
        return await invoke<string>('resolve_media_url', { path: normalized })
      } catch (err) {
        console.error('Failed to resolve media url:', err)
        return normalized
      }
    },

    proxyMediaUrl: async (remoteUrl: string): Promise<string> => {
      if (!remoteUrl) return ''
      const port = await fetchMediaPort()
      if (port > 0 && (remoteUrl.startsWith('http://') || remoteUrl.startsWith('https://'))) {
        return `http://127.0.0.1:${port}/proxy?url=${encodeURIComponent(remoteUrl)}`
      }
      return remoteUrl
    },

    prepareAudioForPlayback: async (filePath: string): Promise<string> => {
      if (!filePath) return ''
      return await invoke<string>('prepare_audio_for_playback', { path: filePath })
    },

    getSongs: async (folderPath?: string): Promise<SongItem[]> => {
      try {
        return await invoke<SongItem[]>('get_songs', { folderPath: folderPath || null })
      } catch (err) {
        console.error('Failed to get songs:', err)
        return []
      }
    },

    selectFolder: async (): Promise<string | null> => {
      try {
        return await invoke<string | null>('select_folder')
      } catch (err) {
        console.error('Failed to select folder:', err)
        return null
      }
    },

    openInFolder: async (filePath: string): Promise<void> => {
      try {
        await invoke('open_in_folder', { filePath })
      } catch (err) {
        console.error('Failed to open in folder:', err)
      }
    },

    getDefaultFolder: async (): Promise<string> => {
      try {
        return await invoke<string>('get_default_folder')
      } catch (err) {
        console.error('Failed to get default folder:', err)
        return ''
      }
    },

    getUserProfile: async (): Promise<{ humanName: string; hollowName: string } | null> => {
      try {
        return await invoke<{ humanName: string; hollowName: string } | null>('get_user_profile')
      } catch (err) {
        console.error('Failed to get user profile:', err)
        return null
      }
    },

    saveUserProfile: async (profile: { humanName: string; hollowName: string }): Promise<boolean> => {
      try {
        return await invoke<boolean>('save_user_profile', { profile })
      } catch (err) {
        console.error('Failed to save user profile:', err)
        return false
      }
    },

    getStudyData: async (): Promise<any> => {
      try {
        return await invoke<any>('get_study_data')
      } catch (err) {
        console.error('Failed to get study data:', err)
        return null
      }
    },

    saveStudyData: async (data: any): Promise<boolean> => {
      try {
        return await invoke<boolean>('save_study_data', { data })
      } catch (err) {
        console.error('Failed to save study data:', err)
        return false
      }
    },

    saveRemixFile: async (payload: {
      filename: string
      buffer: Uint8Array | ArrayBuffer
      folderPath?: string
    }): Promise<{ success: boolean; filePath?: string; filename?: string; error?: string }> => {
      try {
        const u8 = payload.buffer instanceof Uint8Array ? payload.buffer : new Uint8Array(payload.buffer)
        const port = await fetchMediaPort()

        // Fast zero-JSON binary upload straight to our Rust localhost HTTP endpoint
        if (port > 0) {
          const params = new URLSearchParams({ filename: payload.filename })
          if (payload.folderPath) {
            params.set('folder', payload.folderPath)
          }
          const resp = await fetch(`http://127.0.0.1:${port}/save-remix?${params.toString()}`, {
            method: 'POST',
            body: u8 as unknown as BodyInit
          })
          if (resp.ok) {
            return await resp.json()
          }
        }

        // Fallback via Tauri IPC
        const bytes = Array.from(u8)
        return await invoke<{ success: boolean; filePath?: string; filename?: string; error?: string }>(
          'save_remix_file',
          {
            filename: payload.filename,
            buffer: bytes,
            folderPath: payload.folderPath || null
          }
        )
      } catch (err: any) {
        console.error('Failed to save remix file:', err)
        return { success: false, error: err?.message || String(err) }
      }
    },

    selectVideo: async (): Promise<VideoFileItem | null> => {
      try {
        return await invoke<VideoFileItem | null>('select_video')
      } catch (err) {
        console.error('Failed to select video:', err)
        return null
      }
    },

    listLocalVideos: async (): Promise<VideoFileItem[]> => {
      try {
        return await invoke<VideoFileItem[]>('list_local_videos')
      } catch (err) {
        console.error('Failed to list local videos:', err)
        return []
      }
    },

    probeVideoStream: async (path: string) => {
      try {
        return await invoke<{ isFragmentedMp4: boolean; mimeCodec: string; fileSize: number } | null>(
          'probe_video_stream',
          { path }
        )
      } catch (err) {
        console.warn('probeVideoStream failed:', err)
        return null
      }
    },

    getLocalLyrics: async (
      audioPath: string
    ): Promise<{ text: string; filename: string; path: string; isLrc: boolean } | null> => {
      try {
        return await invoke<{ text: string; filename: string; path: string; isLrc: boolean } | null>(
          'get_local_lyrics',
          { audioPath }
        )
      } catch (err) {
        console.error('Failed to get local lyrics:', err)
        return null
      }
    },

    fetchLyrics: async (payload: {
      title: string
      artist: string
      path?: string
    }): Promise<FetchedLyrics | null> => {
      try {
        return await invoke<FetchedLyrics | null>('fetch_lyrics', {
          title: payload.title,
          artist: payload.artist,
          path: payload.path ?? null
        })
      } catch (err) {
        console.error('Failed to fetch lyrics:', err)
        return null
      }
    },

    searchLyrics: async (query: string): Promise<LyricsSearchResult[]> => {
      try {
        return await invoke<LyricsSearchResult[]>('search_lyrics', { query })
      } catch (err) {
        console.error('Failed to search lyrics:', err)
        return []
      }
    },

    selectLyricsFile: async (): Promise<{
      path: string
      filename: string
      text: string
      isLrc: boolean
    } | null> => {
      try {
        return await invoke<{ path: string; filename: string; text: string; isLrc: boolean } | null>(
          'select_lyrics_file'
        )
      } catch (err) {
        console.error('Failed to select lyrics file:', err)
        return null
      }
    },

    saveTextFile: async (defaultName: string, content: string): Promise<string | null> => {
      try {
        return await invoke<string | null>('save_text_file', { defaultName, content })
      } catch (err) {
        console.error('Failed to save text file:', err)
        return null
      }
    },

    exportNotesFolder: async (
      notes: Array<{ filename: string; content: string }>
    ): Promise<string | null> => {
      try {
        return await invoke<string | null>('export_notes_folder', { notes })
      } catch (err) {
        console.error('Failed to export notes:', err)
        return null
      }
    },

    importNotesFolder: async (): Promise<
      Array<{ name: string; content: string; modified: number }> | null
    > => {
      try {
        return await invoke<Array<{ name: string; content: string; modified: number }> | null>(
          'import_notes_folder'
        )
      } catch (err) {
        console.error('Failed to import notes:', err)
        return null
      }
    },

    setWindowTitle: async (title: string): Promise<void> => {
      try {
        await invoke('set_window_title', { title })
      } catch {
        // Ignore if unsupported
      }
    },

    sendDesktopNotification: async (title: string, body: string): Promise<boolean> => {
      try {
        return await invoke<boolean>('send_desktop_notification', { title, body })
      } catch {
        return false
      }
    },

    downloadInternetSong: async (payload: {
      url: string
      title: string
      artist: string
      folderPath?: string
    }): Promise<{ success: boolean; filename?: string; path?: string; error?: string }> => {
      try {
        return await invoke<{ success: boolean; filename?: string; path?: string; error?: string }>(
          'download_internet_song',
          {
            url: payload.url,
            title: payload.title,
            artist: payload.artist,
            folderPath: payload.folderPath || null
          }
        )
      } catch (err: any) {
        console.error('Failed to download internet song:', err)
        return { success: false, error: err?.message || String(err) }
      }
    },

    searchYoutube: async (query: string, limit = 12): Promise<YoutubeVideo[]> => {
      try {
        return await invoke<YoutubeVideo[]>('search_youtube', { query, limit })
      } catch (err: any) {
        console.error('Failed to search YouTube:', err)
        throw new Error(
          typeof err === 'string' ? err : err?.message || 'YouTube search failed'
        )
      }
    },

    downloadYoutubeAudio: async (payload: {
      url: string
      title: string
      artist: string
      folderPath?: string
    }): Promise<{ success: boolean; filename?: string; path?: string; error?: string }> => {
      try {
        return await invoke<{ success: boolean; filename?: string; path?: string; error?: string }>(
          'download_youtube_audio',
          {
            url: payload.url,
            title: payload.title,
            artist: payload.artist,
            folderPath: payload.folderPath || null
          }
        )
      } catch (err: any) {
        console.error('Failed to download YouTube audio:', err)
        return { success: false, error: err?.message || String(err) }
      }
    },

    resolveYoutubeStream: async (
      url: string,
      mode: 'audio' | 'video' = 'audio'
    ): Promise<YoutubeStream> => {
      try {
        return await invoke<YoutubeStream>('resolve_youtube_stream', { url, mode })
      } catch (err: any) {
        console.error('Failed to resolve YouTube stream:', err)
        throw new Error(
          typeof err === 'string' ? err : err?.message || 'Could not load YouTube stream'
        )
      }
    },

    downloadYoutubeVideo: async (payload: {
      url: string
      title: string
      artist: string
      folderPath?: string
      maxHeight?: number
    }): Promise<{ success: boolean; filename?: string; path?: string; error?: string }> => {
      try {
        return await invoke<{ success: boolean; filename?: string; path?: string; error?: string }>(
          'download_youtube_video',
          {
            url: payload.url,
            title: payload.title,
            artist: payload.artist,
            folderPath: payload.folderPath || null,
            maxHeight: payload.maxHeight ?? null
          }
        )
      } catch (err: any) {
        console.error('Failed to download YouTube video:', err)
        return { success: false, error: err?.message || String(err) }
      }
    },

    getSyncServerStatus: async (): Promise<SyncServerStatus | null> => {
      try {
        return await invoke<SyncServerStatus>('get_sync_server_status')
      } catch (err) {
        console.warn('get_sync_server_status failed:', err)
        return null
      }
    },

    configureSyncServer: async (options: {
      enabled: boolean
      dataDir?: string | null
      port?: number | null
    }): Promise<SyncServerStatus | null> => {
      try {
        return await invoke<SyncServerStatus>('configure_sync_server', {
          enabled: options.enabled,
          dataDir: options.dataDir ?? null,
          port: options.port ?? null
        })
      } catch (err) {
        console.error('configure_sync_server failed:', err)
        return null
      }
    },

    regeneratePairCode: async (): Promise<SyncServerStatus | null> => {
      try {
        return await invoke<SyncServerStatus>('regenerate_pair_code')
      } catch (err) {
        console.error('regenerate_pair_code failed:', err)
        return null
      }
    },

    selectSyncDataDir: async (): Promise<string | null> => {
      try {
        return await invoke<string | null>('select_sync_data_dir')
      } catch (err) {
        console.error('select_sync_data_dir failed:', err)
        return null
      }
    }
  }

  window.api = api
  window.electron = {
    ipcRenderer: {
      invoke: async (channel: string, ...args: any[]) => {
        switch (channel) {
          case 'get-songs':
            return api.getSongs(args[0])
          case 'select-folder':
            return api.selectFolder()
          case 'open-in-folder':
            return api.openInFolder(args[0])
          case 'get-default-folder':
            return api.getDefaultFolder()
          case 'get-user-profile':
            return api.getUserProfile()
          case 'save-user-profile':
            return api.saveUserProfile(args[0])
          case 'get-study-data':
            return api.getStudyData()
          case 'save-study-data':
            return api.saveStudyData(args[0])
          case 'save-remix-file':
            return api.saveRemixFile(args[0])
          case 'select-video':
            return api.selectVideo()
          case 'get-local-lyrics':
            return api.getLocalLyrics(args[0])
          case 'fetch-lyrics':
            return api.fetchLyrics ? api.fetchLyrics(args[0]) : null
          case 'search-lyrics':
            return api.searchLyrics ? api.searchLyrics(args[0]) : []
          case 'select-lyrics-file':
            return api.selectLyricsFile()
          case 'download-internet-song':
            return api.downloadInternetSong ? api.downloadInternetSong(args[0]) : { success: false }
          default:
            console.warn(`Unhandled IPC invoke: ${channel}`)
            return null
        }
      }
    }
  }
}
