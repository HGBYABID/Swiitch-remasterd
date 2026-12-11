/// <reference types="vite/client" />

export interface SongItem {
  id: string
  title: string
  artist: string
  filename: string
  path: string
  url: string
  size: number
  sizeFormatted: string
  extension: string
  mtime: number
}

export interface VideoFileItem {
  path: string
  url: string
  name: string
  sizeFormatted?: string
}

export interface VideoStreamProbe {
  isFragmentedMp4: boolean
  mimeCodec: string
  fileSize: number
}

export interface YoutubeVideo {
  id: string
  title: string
  channel: string
  durationSec: number
  thumbnailUrl?: string
  url: string
  viewCount?: number
}

export interface YoutubeStream {
  url: string
  audioUrl?: string
  formatId: string
  kind: string
}

export interface FetchedLyrics {
  plainLyrics: string
  syncedLyrics: string
  source: string
  trackName: string
  artistName: string
  albumName?: string | null
  duration?: number | null
  score: number
}

export interface LyricsSearchResult {
  id: number
  trackName: string
  artistName: string
  albumName?: string | null
  duration?: number | null
  plainLyrics?: string | null
  syncedLyrics?: string | null
  instrumental?: boolean
}

export interface MusicAPI {
  getMediaServerPort: () => Promise<number>
  resolveMediaUrl: (path: string) => Promise<string>
  proxyMediaUrl: (remoteUrl: string) => Promise<string>
  /** Convert a local file to a WebKit-friendly format and return its URL. */
  prepareAudioForPlayback?: (path: string) => Promise<string>
  probeVideoStream?: (path: string) => Promise<VideoStreamProbe | null>
  getSongs: (folderPath?: string) => Promise<SongItem[]>
  selectFolder: () => Promise<string | null>
  openInFolder: (filePath: string) => Promise<void>
  getDefaultFolder: () => Promise<string>
  getUserProfile: () => Promise<{ humanName: string; hollowName: string } | null>
  saveUserProfile: (profile: { humanName: string; hollowName: string }) => Promise<boolean>
  getStudyData: () => Promise<any>
  saveStudyData: (data: any) => Promise<boolean>
  saveRemixFile: (payload: {
    filename: string
    buffer: Uint8Array | ArrayBuffer
    folderPath?: string
  }) => Promise<{ success: boolean; filePath?: string; filename?: string; error?: string }>
  selectVideo: () => Promise<VideoFileItem | null>
  listLocalVideos: () => Promise<VideoFileItem[]>
  getLocalLyrics: (
    audioPath: string
  ) => Promise<{ text: string; filename: string; path: string; isLrc: boolean } | null>
  fetchLyrics?: (payload: {
    title: string
    artist: string
    path?: string
  }) => Promise<FetchedLyrics | null>
  searchLyrics?: (query: string) => Promise<LyricsSearchResult[]>
  selectLyricsFile: () => Promise<{
    path: string
    filename: string
    text: string
    isLrc: boolean
  } | null>
  saveTextFile: (defaultName: string, content: string) => Promise<string | null>
  exportNotesFolder?: (
    notes: Array<{ filename: string; content: string }>
  ) => Promise<string | null>
  importNotesFolder?: () => Promise<Array<{ name: string; content: string; modified: number }> | null>
  setWindowTitle?: (title: string) => Promise<void>
  sendDesktopNotification?: (title: string, body: string) => Promise<boolean>
  downloadInternetSong?: (payload: {
    url: string
    title: string
    artist: string
    folderPath?: string
  }) => Promise<{ success: boolean; filename?: string; path?: string; error?: string }>
  searchYoutube?: (query: string, limit?: number) => Promise<YoutubeVideo[]>
  resolveYoutubeStream?: (url: string, mode?: 'audio' | 'video') => Promise<YoutubeStream>
  downloadYoutubeAudio?: (payload: {
    url: string
    title: string
    artist: string
    folderPath?: string
  }) => Promise<{ success: boolean; filename?: string; path?: string; error?: string }>
  downloadYoutubeVideo?: (payload: {
    url: string
    title: string
    artist: string
    folderPath?: string
    maxHeight?: number
  }) => Promise<{ success: boolean; filename?: string; path?: string; error?: string }>
  getSyncServerStatus?: () => Promise<import('./types').SyncServerStatus | null>
  configureSyncServer?: (options: {
    enabled: boolean
    dataDir?: string | null
    port?: number | null
  }) => Promise<import('./types').SyncServerStatus | null>
  regeneratePairCode?: () => Promise<import('./types').SyncServerStatus | null>
  selectSyncDataDir?: () => Promise<string | null>
}

declare global {
  interface Window {
    electron?: any
    api: MusicAPI
  }
}
