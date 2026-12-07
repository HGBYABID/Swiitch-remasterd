import { create } from 'zustand'
import type { SongItem } from '../types'

export type MusicFormatFilter = 'all' | 'MP3' | 'M4A' | 'favorites'
export type MusicSortBy = 'title' | 'artist' | 'size'
export type LoopMode = 'none' | 'all' | 'one'
export type VisualizerMode = 'bars' | 'wave'

function readFolder(): string {
  try {
    return localStorage.getItem('study_music_folder') || ''
  } catch {
    return ''
  }
}

function readFavorites(): Set<string> {
  try {
    const saved = localStorage.getItem('study_music_favorites')
    const parsed = saved ? JSON.parse(saved) : []
    return Array.isArray(parsed) ? new Set(parsed) : new Set()
  } catch {
    return new Set()
  }
}

interface MusicState {
  // Library
  songs: SongItem[]
  currentFolder: string
  isLoadingSongs: boolean
  favorites: Set<string>
  musicSearchQuery: string
  musicFormatFilter: MusicFormatFilter
  musicSortBy: MusicSortBy

  // Playback
  currentSongIndex: number
  isPlaying: boolean
  currentTime: number
  duration: number
  volume: number
  isMuted: boolean
  loopMode: LoopMode
  isShuffle: boolean
  playbackRate: number
  preservesPitch: boolean
  visualizerMode: VisualizerMode
  audioSettingsRev: number
  audioError: string | null

  setSongs: (songs: SongItem[]) => void
  setCurrentFolder: (folder: string) => void
  setIsLoadingSongs: (loading: boolean) => void
  setFavorites: (favorites: Set<string>) => void
  toggleFavorite: (id: string) => void
  setMusicSearchQuery: (query: string) => void
  setMusicFormatFilter: (filter: MusicFormatFilter) => void
  setMusicSortBy: (sort: MusicSortBy) => void

  setCurrentSongIndex: (index: number) => void
  setIsPlaying: (playing: boolean) => void
  setCurrentTime: (time: number) => void
  setDuration: (duration: number) => void
  setVolume: (volume: number) => void
  setIsMuted: (muted: boolean) => void
  setLoopMode: (mode: LoopMode) => void
  setIsShuffle: (shuffle: boolean) => void
  setPlaybackRate: (rate: number) => void
  setPreservesPitch: (preserve: boolean) => void
  setVisualizerMode: (mode: VisualizerMode) => void
  bumpAudioSettingsRev: () => void
  setAudioError: (error: string | null) => void
  resetPlayback: () => void
}

export const useMusicStore = create<MusicState>((set) => ({
  songs: [],
  currentFolder: readFolder(),
  isLoadingSongs: true,
  favorites: readFavorites(),
  musicSearchQuery: '',
  musicFormatFilter: 'all',
  musicSortBy: 'title',

  currentSongIndex: -1,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 0.85,
  isMuted: false,
  loopMode: 'all',
  isShuffle: false,
  playbackRate: 1.0,
  preservesPitch: true,
  visualizerMode: 'bars',
  audioSettingsRev: 0,
  audioError: null,

  setSongs: (songs) => set({ songs }),
  setCurrentFolder: (currentFolder) => set({ currentFolder }),
  setIsLoadingSongs: (isLoadingSongs) => set({ isLoadingSongs }),
  setFavorites: (favorites) => set({ favorites }),
  toggleFavorite: (id) =>
    set((state) => {
      const next = new Set(state.favorites)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return { favorites: next }
    }),
  setMusicSearchQuery: (musicSearchQuery) => set({ musicSearchQuery }),
  setMusicFormatFilter: (musicFormatFilter) => set({ musicFormatFilter }),
  setMusicSortBy: (musicSortBy) => set({ musicSortBy }),

  setCurrentSongIndex: (currentSongIndex) => set({ currentSongIndex }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setCurrentTime: (currentTime) => set({ currentTime }),
  setDuration: (duration) => set({ duration }),
  setVolume: (volume) => set({ volume }),
  setIsMuted: (isMuted) => set({ isMuted }),
  setLoopMode: (loopMode) => set({ loopMode }),
  setIsShuffle: (isShuffle) => set({ isShuffle }),
  setPlaybackRate: (playbackRate) => set({ playbackRate }),
  setPreservesPitch: (preservesPitch) => set({ preservesPitch }),
  setVisualizerMode: (visualizerMode) => set({ visualizerMode }),
  bumpAudioSettingsRev: () =>
    set((state) => ({ audioSettingsRev: state.audioSettingsRev + 1 })),
  setAudioError: (audioError) => set({ audioError }),
  resetPlayback: () =>
    set({
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      audioError: null
    })
}))
