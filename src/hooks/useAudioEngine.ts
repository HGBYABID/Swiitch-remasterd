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

const READY_TIMEOUT_MS = 8000
const SWITCH_FADE_SECONDS = 0.05
const START_FADE_SECONDS = 0.12

interface ActivePlayback {
  token: number
  song: SongItem
  url: string
}

interface PlayAttempt {
  status: 'started' | 'stale' | 'failed'
  code?: number
  playError?: unknown
  detail?: string
}

type FallbackAttempt = PlayAttempt | { status: 'not-attempted' }

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const errorName = (error: unknown) =>
  (error as { name?: string } | null | undefined)?.name

const errorMessage = (error: unknown) => {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  return 'Unknown error'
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

  // Every playback request gets a token. Only the newest request may change
  // isPlaying/audioError or start audio; events from superseded sources are
  // ignored instead of surfacing stale "Unable to decode" errors.
  const playTokenRef = useRef(0)
  const activePlaybackRef = useRef<ActivePlayback | null>(null)
  const startInFlightRef = useRef(false)
  const transcodeAttemptedRef = useRef<number | null>(null)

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

  /** Push the store's volume, mute and rate values onto the element. */
  const syncElementSettings = useCallback((el: HTMLAudioElement) => {
    const state = useMusicStore.getState()
    const targetVol = state.isMuted ? 0 : state.volume
    audioEngine.setMasterVolume(targetVol)
    el.muted = state.isMuted
    el.volume = audioEngine.hasActiveGraph() ? 1 : targetVol
    applyRateAndPitch(el, state.playbackRate, state.preservesPitch)
  }, [])

  const resolveSongUrl = useCallback(async (song: SongItem) => {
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
    return playUrl
  }, [])

  /**
   * Resolve once the element can play the current source. Waiting for
   * `canplay` (instead of calling play() straight after setting src) avoids
   * WebKit's AbortError when tracks are switched quickly.
   */
  const waitUntilPlayable = useCallback(
    (el: HTMLAudioElement, token: number, timeoutMs: number) =>
      new Promise<'ready' | 'error' | 'timeout' | 'stale'>((resolve) => {
        if (token !== playTokenRef.current) {
          resolve('stale')
          return
        }
        if (el.error) {
          resolve('error')
          return
        }
        if (el.readyState >= 3) {
          resolve('ready')
          return
        }

        let settled = false
        let timer = 0
        const finish = (result: 'ready' | 'error' | 'timeout' | 'stale') => {
          if (settled) return
          settled = true
          window.clearTimeout(timer)
          el.removeEventListener('canplay', onCanPlay)
          el.removeEventListener('error', onError)
          resolve(result)
        }
        const onCanPlay = () => {
          finish(token === playTokenRef.current ? 'ready' : 'stale')
        }
        const onError = () => finish('error')
        timer = window.setTimeout(
          () =>
            finish(token === playTokenRef.current ? 'timeout' : 'stale'),
          timeoutMs
        )

        el.addEventListener('canplay', onCanPlay)
        el.addEventListener('error', onError)
      }),
    []
  )

  /**
   * Load one URL and start playback. Returns whether this request is still the
   * newest one, so callers never let a superseded load touch playback state.
   */
  const loadAndPlay = useCallback(
    async (
      token: number,
      song: SongItem,
      playUrl: string
    ): Promise<PlayAttempt> => {
      const el = audioRef.current
      if (!el || token !== playTokenRef.current) return { status: 'stale' }

      activePlaybackRef.current = { token, song, url: playUrl }

      // Fade out the previous track before the source swap, not after.
      if (!el.paused) {
        await audioEngine.fadeOut(SWITCH_FADE_SECONDS)
        if (token !== playTokenRef.current) return { status: 'stale' }
        el.pause()
      } else {
        audioEngine.holdSilent()
      }

      syncElementSettings(el)

      if (el.src !== playUrl || el.error) {
        el.src = playUrl
        el.load()
        const store = useMusicStore.getState()
        store.setCurrentTime(0)
        store.setDuration(0)
      } else if (el.ended) {
        // Replaying the track that just finished must start at the beginning.
        el.currentTime = 0
        useMusicStore.getState().setCurrentTime(0)
      }

      syncElementSettings(el)

      const readiness = await waitUntilPlayable(el, token, READY_TIMEOUT_MS)
      if (readiness === 'stale' || token !== playTokenRef.current) {
        return { status: 'stale' }
      }
      if (readiness === 'error') {
        return { status: 'failed', code: el.error?.code ?? 0 }
      }

      let playError: unknown = null
      try {
        await el.play()
      } catch (error) {
        playError = error
        // A rapid switch can still abort the first play() call. If this
        // request is still current, wait briefly and retry exactly once.
        if (
          errorName(error) === 'AbortError' &&
          token === playTokenRef.current
        ) {
          await delay(120)
          if (token !== playTokenRef.current) return { status: 'stale' }

          const retryReadiness = await waitUntilPlayable(el, token, 2500)
          if (retryReadiness === 'stale' || token !== playTokenRef.current) {
            return { status: 'stale' }
          }
          if (retryReadiness === 'error') {
            return { status: 'failed', code: el.error?.code ?? 0 }
          }

          try {
            await el.play()
            playError = null
          } catch (retryError) {
            playError = retryError
          }
        }
      }

      if (token !== playTokenRef.current) return { status: 'stale' }
      if (!playError) return { status: 'started' }

      return {
        status: 'failed',
        code: el.error?.code ?? 0,
        playError
      }
    },
    [syncElementSettings, waitUntilPlayable]
  )

  const reportPlaybackFailure = useCallback(
    (song: SongItem, attempt: PlayAttempt) => {
      if (attempt.status !== 'failed') return

      const code = attempt.code ?? 0
      // MEDIA_ERR_ABORTED only means a newer source replaced this one.
      if (code === 1) return

      const state = useMusicStore.getState()
      state.setIsPlaying(false)
      audioEngine.holdSilent()

      let message: string
      if (code === 2) {
        message = `Could not load "${song.title}". The file may have moved, or the local media server stopped responding.`
      } else if (code === 4) {
        message = `Unable to decode "${song.title}". The file format is not supported by the built-in player.`
      } else {
        message = `Unable to decode "${song.title}". Check that the file exists and is supported.`
      }
      if (attempt.detail) message = `${message} ${attempt.detail}`
      state.setAudioError(message)
    },
    []
  )

  /**
   * Last-resort recovery for files WebKit genuinely cannot decode: convert
   * them once with the bundled ffmpeg and play the cached MP3/WAV instead.
   */
  const attemptTranscodeFallback = useCallback(
    async (
      token: number,
      song: SongItem,
      code: number | undefined,
      playError?: unknown
    ): Promise<FallbackAttempt> => {
      const prepare = window.api?.prepareAudioForPlayback
      const canConvert =
        (code === 3 || code === 4 || errorName(playError) === 'NotSupportedError') &&
        Boolean(song.path) &&
        !/^https?:/i.test(song.path) &&
        Boolean(prepare) &&
        transcodeAttemptedRef.current !== token

      if (!canConvert || !prepare) return { status: 'not-attempted' }
      transcodeAttemptedRef.current = token

      try {
        const preparedUrl = await prepare(song.path)
        if (token !== playTokenRef.current) return { status: 'stale' }
        if (!preparedUrl) {
          return {
            status: 'failed',
            code,
            playError,
            detail: 'The converted file could not be created.'
          }
        }
        return await loadAndPlay(token, song, preparedUrl)
      } catch (error) {
        if (token !== playTokenRef.current) return { status: 'stale' }
        return {
          status: 'failed',
          code,
          playError,
          detail: `Converting the file failed: ${errorMessage(error)}`
        }
      }
    },
    [loadAndPlay]
  )

  const startAudioElementPlayback = useCallback(
    async (song: SongItem) => {
      const token = ++playTokenRef.current
      startInFlightRef.current = true
      transcodeAttemptedRef.current = null
      useMusicStore.getState().setAudioError(null)

      try {
        await ensureAudioEngineInit()
        if (token !== playTokenRef.current) return

        const playUrl = await resolveSongUrl(song)
        if (token !== playTokenRef.current) return

        let attempt = await loadAndPlay(token, song, playUrl)
        if (attempt.status === 'stale') return

        if (attempt.status === 'failed') {
          const fallback = await attemptTranscodeFallback(
            token,
            song,
            attempt.code,
            attempt.playError
          )
          if (fallback.status === 'stale') return
          if (fallback.status !== 'not-attempted') attempt = fallback
        }

        if (token !== playTokenRef.current) return

        if (attempt.status === 'started') {
          const state = useMusicStore.getState()
          state.setIsPlaying(true)
          state.setAudioError(null)
          callbacksRef.current.onSongPlay?.(song)
          audioEngine.fadeIn(START_FADE_SECONDS)
          return
        }

        reportPlaybackFailure(song, attempt)
      } catch (error) {
        if (token === playTokenRef.current) {
          console.warn('Playback setup failed:', error)
          reportPlaybackFailure(song, {
            status: 'failed',
            code: 0,
            detail: errorMessage(error)
          })
        }
      } finally {
        if (token === playTokenRef.current) startInFlightRef.current = false
      }
    },
    [
      attemptTranscodeFallback,
      ensureAudioEngineInit,
      loadAndPlay,
      reportPlaybackFailure,
      resolveSongUrl
    ]
  )

  const playSongAtIndex = useCallback(
    async (index: number) => {
      const state = useMusicStore.getState()
      if (index < 0 || index >= state.songs.length) return
      const song = state.songs[index]
      state.setCurrentSongIndex(index)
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

    const latest = useMusicStore.getState()
    if (latest.isPlaying) {
      // Cancel any load still in flight, then pause without a click.
      const pauseToken = ++playTokenRef.current
      startInFlightRef.current = false
      useMusicStore.getState().setIsPlaying(false)
      await audioEngine.fadeOut(SWITCH_FADE_SECONDS)
      if (pauseToken !== playTokenRef.current) return
      el.pause()
      return
    }

    if (!el.src || el.readyState === 0) {
      await startAudioElementPlayback(current)
      return
    }

    // Invalidate a pause that is still fading out, then attach failure
    // detection to the source the element actually holds.
    const resumeToken = ++playTokenRef.current
    activePlaybackRef.current = {
      token: resumeToken,
      song: current,
      url: el.currentSrc || el.src
    }

    syncElementSettings(el)
    try {
      await el.play()
      const playing = useMusicStore.getState()
      playing.setIsPlaying(true)
      playing.setAudioError(null)
      audioEngine.fadeIn(0.06)
    } catch (e: any) {
      console.warn('Play error:', e)
      const failed = useMusicStore.getState()
      failed.setIsPlaying(false)
      failed.setAudioError(`Playback failed: ${e?.message || 'Error'}`)
      audioEngine.holdSilent()
    }
  }, [
    ensureAudioEngineInit,
    playSongAtIndex,
    startAudioElementPlayback,
    syncElementSettings
  ])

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
    preload: 'auto' as const,
    onPlay: () => {
      const el = audioRef.current
      if (!el || el.paused) return
      const state = useMusicStore.getState()
      state.setIsPlaying(true)
      state.setAudioError(null)
      applyRateAndPitch(el, state.playbackRate, state.preservesPitch)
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
      const el = audioRef.current
      const active = activePlaybackRef.current
      if (!el || !active) return
      // Ignore errors emitted by a source that has already been replaced.
      if (active.token !== playTokenRef.current) return
      if (startInFlightRef.current) return
      if (el.currentSrc && active.url && el.currentSrc !== active.url) {
        return
      }

      const code = el.error?.code ?? 0
      if (code === 1) return

      void (async () => {
        startInFlightRef.current = true
        try {
          const fallback = await attemptTranscodeFallback(
            active.token,
            active.song,
            code
          )
          if (fallback.status === 'stale') return
          if (fallback.status === 'started') {
            if (active.token !== playTokenRef.current) return
            const playing = useMusicStore.getState()
            playing.setIsPlaying(true)
            playing.setAudioError(null)
            audioEngine.fadeIn(START_FADE_SECONDS)
            return
          }
          reportPlaybackFailure(
            active.song,
            fallback.status === 'failed' ? fallback : { status: 'failed', code }
          )
        } finally {
          if (active.token === playTokenRef.current) {
            startInFlightRef.current = false
          }
        }
      })()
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
