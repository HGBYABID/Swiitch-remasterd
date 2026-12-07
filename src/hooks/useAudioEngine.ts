import { useCallback, useEffect, useRef } from 'react'
import { audioEngine } from '../audioEngine'
import type { SongItem } from '../types'
import { useMusicStore } from '../store/useMusicStore'

interface AudioEngineCallbacks {
  /** Fired whenever a new song starts (used for play counts and activity logs). */
  onSongPlay?: (song: SongItem) => void
  /** Fired roughly every three seconds while a song is playing. */
  onListeningTick?: (song: SongItem, seconds: number) => void
}

export function applyRateAndPitch(
  el: HTMLAudioElement,
  rate: number,
  preserve: boolean
) {
  el.playbackRate = rate
  // @ts-ignore preservesPitch browser properties
  el.preservesPitch = preserve
  // @ts-ignore webkit prefix fallback
  if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = preserve
}

/**
 * Owns the hidden <audio> element and all playback side effects.
 *
 * State lives in useMusicStore so the hook can stay stable across renders
 * while the surrounding UI can subscribe to only the slices it needs.
 */
export function useAudioEngine(callbacks: AudioEngineCallbacks = {}) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const lastNonZeroVolumeRef = useRef(0.85)
  const lastTimeTickRef = useRef(0)
  const callbacksRef = useRef(callbacks)
  callbacksRef.current = callbacks

  const songs = useMusicStore((state) => state.songs)
  const currentFolder = useMusicStore((state) => state.currentFolder)
  const currentSongIndex = useMusicStore((state) => state.currentSongIndex)
  const volume = useMusicStore((state) => state.volume)
  const isMuted = useMusicStore((state) => state.isMuted)

  const currentSong =
    currentSongIndex >= 0 && currentSongIndex < songs.length
      ? songs[currentSongIndex]
      : null

  // Keep audio volume & mute synced with both the HTMLAudioElement fallback
  // and the WebAudio master gain (primary in WebKitGTK).
  useEffect(() => {
    const targetGain = isMuted ? 0 : volume
    audioEngine.setMasterVolume(targetGain)
    if (audioRef.current) {
      audioRef.current.muted = isMuted
      audioRef.current.volume = audioEngine.hasActiveGraph() ? 1 : targetGain
    }
  }, [volume, isMuted])

  const ensureAudioEngineInit = useCallback(async () => {
    const el = audioRef.current
    if (!el) return
    audioEngine.init(el)
    await audioEngine.resume()
    const state = useMusicStore.getState()
    const targetVol = state.isMuted ? 0 : state.volume
    audioEngine.setMasterVolume(targetVol)
    el.muted = state.isMuted
    el.volume = audioEngine.hasActiveGraph() ? 1 : targetVol
  }, [])

  const startAudioElementPlayback = useCallback(
    async (song: SongItem) => {
      useMusicStore.getState().setAudioError(null)
      await ensureAudioEngineInit()
      const el = audioRef.current
      if (!el) return

      let playUrl = song.url
      if (
        playUrl.startsWith('media://') &&
        song.path &&
        window.api?.resolveMediaUrl
      ) {
        playUrl = await window.api.resolveMediaUrl(song.path)
      } else if (
        (playUrl.startsWith('https://') || playUrl.startsWith('http://')) &&
        !playUrl.startsWith('http://127.0.0.1') &&
        window.api?.proxyMediaUrl
      ) {
        playUrl = await window.api.proxyMediaUrl(playUrl)
      }

      if (el.src !== playUrl) {
        el.src = playUrl
      }

      const state = useMusicStore.getState()
      const targetVol = state.isMuted ? 0 : state.volume
      audioEngine.setMasterVolume(targetVol)
      el.muted = state.isMuted
      el.volume = audioEngine.hasActiveGraph() ? 1 : targetVol
      applyRateAndPitch(el, state.playbackRate, state.preservesPitch)

      try {
        await el.play()
        useMusicStore.getState().setIsPlaying(true)
      } catch (err: any) {
        console.warn('Playback error:', err)
        const latest = useMusicStore.getState()
        latest.setIsPlaying(false)
        latest.setAudioError(
          `Could not play "${song.title}": ${
            err?.message || 'Unsupported format'
          }`
        )
      }
    },
    [ensureAudioEngineInit]
  )

  const playSongAtIndex = useCallback(
    async (index: number) => {
      const state = useMusicStore.getState()
      if (index < 0 || index >= state.songs.length) return
      const song = state.songs[index]
      state.setCurrentSongIndex(index)
      callbacksRef.current.onSongPlay?.(song)
      await startAudioElementPlayback(song)
    },
    [startAudioElementPlayback]
  )

  const playDirectSongItem = useCallback(
    async (song: SongItem) => {
      const state = useMusicStore.getState()
      const existingIdx = state.songs.findIndex((s) => s.id === song.id)
      if (existingIdx !== -1) {
        await playSongAtIndex(existingIdx)
        return
      }
      state.setSongs([song, ...state.songs.filter((s) => s.id !== song.id)])
      state.setCurrentSongIndex(0)
      callbacksRef.current.onSongPlay?.(song)
      await startAudioElementPlayback(song)
    },
    [playSongAtIndex, startAudioElementPlayback]
  )

  const togglePlayPause = useCallback(async () => {
    const state = useMusicStore.getState()
    const current =
      state.currentSongIndex >= 0 &&
      state.currentSongIndex < state.songs.length
        ? state.songs[state.currentSongIndex]
        : null

    if (!current) {
      if (state.songs.length > 0) {
        await playSongAtIndex(0)
      }
      return
    }

    await ensureAudioEngineInit()
    const el = audioRef.current
    if (!el) return

    if (state.isPlaying) {
      el.pause()
      useMusicStore.getState().setIsPlaying(false)
    } else if (!el.src) {
      await startAudioElementPlayback(current)
    } else {
      const latest = useMusicStore.getState()
      applyRateAndPitch(el, latest.playbackRate, latest.preservesPitch)
      try {
        await el.play()
        useMusicStore.getState().setIsPlaying(true)
      } catch (e: any) {
        console.warn('Play error:', e)
        const failed = useMusicStore.getState()
        failed.setIsPlaying(false)
        failed.setAudioError(`Playback failed: ${e?.message || 'Error'}`)
      }
    }
  }, [ensureAudioEngineInit, playSongAtIndex, startAudioElementPlayback])

  const playNextTrack = useCallback(() => {
    const state = useMusicStore.getState()
    if (state.songs.length === 0) return

    if (state.isShuffle) {
      const nextIdx = Math.floor(Math.random() * state.songs.length)
      void playSongAtIndex(nextIdx)
      return
    }

    if (state.currentSongIndex < state.songs.length - 1) {
      void playSongAtIndex(state.currentSongIndex + 1)
    } else if (state.loopMode === 'all') {
      void playSongAtIndex(0)
    } else {
      state.setIsPlaying(false)
    }
  }, [playSongAtIndex])

  const playPrevTrack = useCallback(() => {
    const state = useMusicStore.getState()
    if (state.songs.length === 0) return

    if (state.currentTime > 3 && audioRef.current) {
      audioRef.current.currentTime = 0
      return
    }

    if (state.currentSongIndex > 0) {
      void playSongAtIndex(state.currentSongIndex - 1)
    } else if (state.loopMode === 'all') {
      void playSongAtIndex(state.songs.length - 1)
    } else if (audioRef.current) {
      audioRef.current.currentTime = 0
    }
  }, [playSongAtIndex])

  const handleAudioEnded = useCallback(() => {
    const state = useMusicStore.getState()
    if (state.loopMode === 'one') {
      if (audioRef.current) {
        audioRef.current.currentTime = 0
        audioRef.current.play().catch(() => {})
      }
    } else {
      playNextTrack()
    }
  }, [playNextTrack])

  const handleVolumeChange = useCallback((newVol: number) => {
    const safeVol = Math.max(0, Math.min(1, newVol))
    if (safeVol > 0) lastNonZeroVolumeRef.current = safeVol

    const state = useMusicStore.getState()
    state.setVolume(safeVol)
    state.setIsMuted(safeVol === 0)
    audioEngine.setMasterVolume(safeVol)

    if (audioRef.current) {
      audioRef.current.muted = safeVol === 0
      audioRef.current.volume = audioEngine.hasActiveGraph() ? 1 : safeVol
    }
  }, [])

  const toggleMute = useCallback(() => {
    const audio = audioRef.current
    const state = useMusicStore.getState()

    if (state.isMuted || state.volume === 0) {
      const restoredVolume =
        state.volume > 0 ? state.volume : lastNonZeroVolumeRef.current
      state.setVolume(restoredVolume)
      state.setIsMuted(false)
      audioEngine.setMasterVolume(restoredVolume)
      if (audio) {
        audio.muted = false
        audio.volume = audioEngine.hasActiveGraph() ? 1 : restoredVolume
      }
    } else {
      if (state.volume > 0) lastNonZeroVolumeRef.current = state.volume
      state.setIsMuted(true)
      audioEngine.setMasterVolume(0)
      if (audio) {
        audio.muted = true
        audio.volume = audioEngine.hasActiveGraph() ? 1 : 0
      }
    }
  }, [])

  const cycleLoopMode = useCallback(() => {
    const state = useMusicStore.getState()
    if (state.loopMode === 'none') state.setLoopMode('all')
    else if (state.loopMode === 'all') state.setLoopMode('one')
    else state.setLoopMode('none')
  }, [])

  const handleSeek = useCallback((newTime: number) => {
    useMusicStore.getState().setCurrentTime(newTime)
    if (audioRef.current) {
      audioRef.current.currentTime = newTime
    }
  }, [])

  const handleSelectFolder = useCallback(async () => {
    if (window.api?.selectFolder) {
      const selected = await window.api.selectFolder()
      if (selected) {
        useMusicStore.getState().setCurrentFolder(selected)
        try {
          localStorage.setItem('study_music_folder', selected)
        } catch {
          // Ignore storage errors
        }
      }
    }
  }, [])

  const loadSongs = useCallback(async (folder?: string, keepSongId?: string) => {
    const state = useMusicStore.getState()
    state.setIsLoadingSongs(true)
    try {
      const target = folder || state.currentFolder
      if (window.api?.getSongs) {
        const list = await window.api.getSongs(target)
        const previous = useMusicStore.getState()
        previous.setSongs(list || [])
        const targetId =
          keepSongId || previous.songs[previous.currentSongIndex]?.id
        if (targetId && list) {
          const newIdx = list.findIndex((s) => s.id === targetId)
          if (newIdx !== -1) {
            useMusicStore.getState().setCurrentSongIndex(newIdx)
          }
        }
      } else {
        useMusicStore.getState().setSongs([])
      }
    } catch (e) {
      console.error('Failed to load songs:', e)
      useMusicStore.getState().setSongs([])
    } finally {
      useMusicStore.getState().setIsLoadingSongs(false)
    }
  }, [])

  useEffect(() => {
    if (currentFolder && currentFolder.trim()) {
      void loadSongs(currentFolder)
    }
  }, [currentFolder, loadSongs])

  const handleTimeUpdate = useCallback(() => {
    const el = audioRef.current
    if (!el) return

    const state = useMusicStore.getState()
    state.setCurrentTime(el.currentTime)

    if (
      el.duration &&
      isFinite(el.duration) &&
      Math.abs(el.duration - state.duration) > 0.5
    ) {
      state.setDuration(el.duration)
    }

    const now = Date.now()
    if (now - lastTimeTickRef.current > 3000) {
      const song =
        state.currentSongIndex >= 0 &&
        state.currentSongIndex < state.songs.length
          ? state.songs[state.currentSongIndex]
          : null
      if (song) {
        lastTimeTickRef.current = now
        callbacksRef.current.onListeningTick?.(song, 3)
      }
    }
  }, [])

  const audioProps = {
    crossOrigin: 'anonymous' as const,
    onPlay: () => {
      const state = useMusicStore.getState()
      state.setIsPlaying(true)
      state.setAudioError(null)
      if (audioRef.current) {
        applyRateAndPitch(
          audioRef.current,
          state.playbackRate,
          state.preservesPitch
        )
      }
    },
    onPause: () => {
      useMusicStore.getState().setIsPlaying(false)
    },
    onTimeUpdate: handleTimeUpdate,
    onLoadedMetadata: () => {
      if (audioRef.current) {
        if (isFinite(audioRef.current.duration)) {
          useMusicStore.getState().setDuration(audioRef.current.duration || 0)
        }
        const state = useMusicStore.getState()
        applyRateAndPitch(
          audioRef.current,
          state.playbackRate,
          state.preservesPitch
        )
      }
    },
    onDurationChange: () => {
      if (audioRef.current && isFinite(audioRef.current.duration)) {
        useMusicStore.getState().setDuration(audioRef.current.duration || 0)
      }
    },
    onError: () => {
      const state = useMusicStore.getState()
      state.setIsPlaying(false)
      const song =
        state.currentSongIndex >= 0 &&
        state.currentSongIndex < state.songs.length
          ? state.songs[state.currentSongIndex]
          : null
      if (song) {
        state.setAudioError(
          `Unable to decode "${song.title}". Check that the file exists and is supported.`
        )
      }
    },
    onEnded: handleAudioEnded
  }

  return {
    audioRef,
    currentSong,
    audioProps,
    loadSongs,
    playSongAtIndex,
    playDirectSongItem,
    togglePlayPause,
    playNextTrack,
    playPrevTrack,
    handleAudioEnded,
    handleVolumeChange,
    toggleMute,
    cycleLoopMode,
    handleSeek,
    handleSelectFolder
  }
}
