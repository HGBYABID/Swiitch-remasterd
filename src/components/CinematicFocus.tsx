import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { attachMseStream } from '../utils/mseVideoStreamer'
import {
  AmbientChannelId,
  AmbientSoundPreferences,
  PlantedTree,
  VideoItem
} from '../types'
import { useMusicStore } from '../store/useMusicStore'
import { useStudyStore } from '../store/useStudyStore'
import { useTimerStore } from '../store/useTimerStore'
import { useUIStore } from '../store/useUIStore'
import { AMBIENT_CHANNELS } from '../utils/ambientSoundscapes'
import { TREE_CATALOG, isTreeUnlocked } from '../utils/forestMilestones'
import { FocusTargetSelector } from './FocusTargetSelector'
import { formatTime } from '../utils/artUtils'
import {
  PlayIcon,
  PauseIcon,
  RefreshIcon,
  SkipForwardIcon,
  SkipBackIcon,
  ShuffleIcon,
  LoopIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  FolderIcon,
  VolumeIcon,
  MusicIcon,
  EqualizerIcon,
  LyricsIcon,
  SearchIcon,
  AspectRatioIcon,
  VideoIcon,
  CloseIcon
} from './Icons'

interface CinematicFocusProps {
  // Timer actions (owned by useTimers in App)
  onToggleSw: () => void
  onResetSw: () => void
  onLapSw: () => void
  onSaveSw: () => void
  onTogglePomo: () => void
  onResetPomo: () => void
  onSkipPomo: () => void
  onSetPomoMode: (mode: 'focus' | 'shortBreak' | 'longBreak') => void
  onSetPomoFocusMinutes: (mins: number) => void
  onSetPomoTree: (species: PlantedTree['species']) => void
  onToggleCd: () => void
  onResetCd: () => void
  onSetCdMinutes: (mins: number) => void

  // Music transport (owned by useAudioEngine in App)
  onTogglePlaySong?: () => void
  onPlayNextSong?: () => void
  onPlayPrevSong?: () => void
  onSeekSong?: (seconds: number) => void
  onSongVolumeChange?: (vol: number) => void
  onToggleSongMute?: () => void
  onCycleSongLoop?: () => void
  onSelectSongIndex?: (index: number) => void

  // Study actions
  onChangeAmbientPreferences?: (prefs: AmbientSoundPreferences) => void
  onAbandonStrictSession?: (
    elapsedMinutes: number,
    treeSpecies: PlantedTree['species']
  ) => void
}

type ActiveTimerView = 'pomodoro' | 'stopwatch' | 'countdown'

interface VideoPreset {
  id: string
  name: string
  accentColor: string
  description: string
}

const PRESET_LOOPS: VideoPreset[] = [
  { id: 'rainy-window', name: 'Rain', accentColor: '#38bdf8', description: 'Steady blue rain backdrop' },
  { id: 'matrix-rain', name: 'Matrix', accentColor: '#00ff66', description: 'Falling monochrome code glyphs' },
  { id: 'cozy-fireplace', name: 'Embers', accentColor: '#f97316', description: 'Rising warm hearth embers' },
  { id: 'deep-nebula', name: 'Night Sky', accentColor: '#a855f7', description: 'Slow drifting starfield' },
  { id: 'cyberpunk-neon', name: 'Neon Horizon', accentColor: '#ec4899', description: 'Soft magenta and cyan glow' },
  { id: 'zen-bamboo', name: 'Forest Mist', accentColor: '#10b981', description: 'Calm emerald particles' }
]

export function CinematicFocus({
  onToggleSw,
  onResetSw,
  onLapSw,
  onSaveSw,
  onTogglePomo,
  onResetPomo,
  onSkipPomo,
  onSetPomoMode,
  onSetPomoFocusMinutes,
  onSetPomoTree,
  onToggleCd,
  onResetCd,
  onSetCdMinutes,
  onTogglePlaySong,
  onPlayNextSong,
  onPlayPrevSong,
  onSeekSong,
  onSongVolumeChange,
  onToggleSongMute,
  onCycleSongLoop,
  onSelectSongIndex,
  onChangeAmbientPreferences,
  onAbandonStrictSession
}: CinematicFocusProps) {
  // ---- Store subscriptions (replace former prop drilling) ----
  const subjects = useStudyStore((state) => state.subjects)
  const selectedSubjectId = useStudyStore((state) => state.selectedSubjectId)
  const onSelectSubject = useStudyStore((state) => state.setSelectedSubjectId)
  const sessions = useStudyStore((state) => state.sessions)
  const tasks = useStudyStore((state) => state.tasks)
  const goals = useStudyStore((state) => state.goals)
  const activeTaskId = useStudyStore((state) => state.activeTaskId)
  const activeGoalId = useStudyStore((state) => state.activeGoalId)
  const onSelectTask = useStudyStore((state) => state.setActiveTaskId)
  const onSelectGoal = useStudyStore((state) => state.setActiveGoalId)
  const ambientPreferences = useStudyStore(
    (state) => state.ambientPreferences
  )
  const timerPreferences = useStudyStore((state) => state.timerPreferences)
  const setTimerPreferences = useStudyStore(
    (state) => state.setTimerPreferences
  )

  const setIsSubjectModalOpen = useUIStore(
    (state) => state.setIsSubjectModalOpen
  )
  const setIsSoundSettingsOpen = useUIStore(
    (state) => state.setIsSoundSettingsOpen
  )
  const isLyricsOpen = useUIStore((state) => state.isLyricsOpen)
  const setIsLyricsOpen = useUIStore((state) => state.setIsLyricsOpen)

  const swElapsedMs = useTimerStore((state) => state.swElapsedMs)
  const swIsRunning = useTimerStore((state) => state.swIsRunning)
  const swLaps = useTimerStore((state) => state.swLaps)
  const pomoTimeLeft = useTimerStore((state) => state.pomoTimeLeft)
  const pomoIsRunning = useTimerStore((state) => state.pomoIsRunning)
  const pomoMode = useTimerStore((state) => state.pomoMode)
  const pomoFocusMinutes = useTimerStore((state) => state.pomoFocusMinutes)
  const pomoCycleCount = useTimerStore((state) => state.pomoCycleCount)
  const pomoSelectedTree = useTimerStore((state) => state.pomoSelectedTree)
  const cdSecondsRemaining = useTimerStore(
    (state) => state.cdSecondsRemaining
  )
  const cdIsRunning = useTimerStore((state) => state.cdIsRunning)
  const cdInitialMinutes = useTimerStore((state) => state.cdInitialMinutes)

  const songs = useMusicStore((state) => state.songs)
  const currentSongIndex = useMusicStore((state) => state.currentSongIndex)
  const isPlayingSong = useMusicStore((state) => state.isPlaying)
  const songCurrentTime = useMusicStore((state) => state.currentTime)
  const songDuration = useMusicStore((state) => state.duration)
  const songVolume = useMusicStore((state) => state.volume)
  const isSongMuted = useMusicStore((state) => state.isMuted)
  const songLoopMode = useMusicStore((state) => state.loopMode)
  const isSongShuffle = useMusicStore((state) => state.isShuffle)
  const setIsShuffle = useMusicStore((state) => state.setIsShuffle)

  const selectedSubject =
    subjects.find((subject) => subject.id === selectedSubjectId) ||
    subjects[0] ||
    null
  const currentSong =
    currentSongIndex >= 0 && currentSongIndex < songs.length
      ? songs[currentSongIndex]
      : null
  const pomoShortBreakMinutes = timerPreferences.shortBreakMinutes
  const pomoLongBreakMinutes = timerPreferences.longBreakMinutes
  const totalStudyMinutes = sessions.reduce(
    (acc, session) => acc + session.durationMinutes,
    0
  )
  const strictFocusMode = Boolean(timerPreferences.strictFocusMode)

  const onOpenSubjectManager = () => setIsSubjectModalOpen(true)
  const onToggleLyrics = () => setIsLyricsOpen(!isLyricsOpen)
  const onOpenSoundSettings = () => setIsSoundSettingsOpen(true)
  const onToggleSongShuffle = () => setIsShuffle(!isSongShuffle)
  const onToggleStrictFocus = (enabled: boolean) =>
    setTimerPreferences((prev) => ({ ...prev, strictFocusMode: enabled }))

  const [activeTimerMode, setActiveTimerMode] = useState<ActiveTimerView>('pomodoro')

  const [isOverlayHidden, setIsOverlayHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cinematic_timer_hidden') === 'true'
    } catch {
      return false
    }
  })

  const [showMusicBar, setShowMusicBar] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cinematic_music_bar_visible')
      return saved !== null ? saved === 'true' : true
    } catch {
      return true
    }
  })
  const [isSongPickerOpen, setIsSongPickerOpen] = useState<boolean>(false)
  const [songSearchQuery, setSongSearchQuery] = useState<string>('')
  const [isVideoLibraryOpen, setIsVideoLibraryOpen] = useState<boolean>(false)
  const [localVideos, setLocalVideos] = useState<VideoItem[]>([])
  const [videoError, setVideoError] = useState<string | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false)

  const toggleMusicBar = useCallback(() => {
    setShowMusicBar((prev) => {
      const next = !prev
      try {
        localStorage.setItem('cinematic_music_bar_visible', String(next))
      } catch {
        // Ignore
      }
      return next
    })
  }, [])

  const filteredSongs = useMemo(() => {
    if (!songs || songs.length === 0) return []
    if (!songSearchQuery.trim()) return songs
    const q = songSearchQuery.toLowerCase()
    return songs.filter(
      (s) =>
        (s.title && s.title.toLowerCase().includes(q)) ||
        (s.artist && s.artist.toLowerCase().includes(q)) ||
        (s.filename && s.filename.toLowerCase().includes(q))
    )
  }, [songs, songSearchQuery])

  // Active Custom Video (persists raw path and resolves live local HTTP URL)
  const [customVideo, setCustomVideo] = useState<{ path?: string; url: string; name: string } | null>(null)

  useEffect(() => {
    let active = true
    const restoreSavedVideo = async () => {
      try {
        const savedPath = localStorage.getItem('cinematic_video_path')
        const legacyUrl = localStorage.getItem('cinematic_video_url')
        const savedName = localStorage.getItem('cinematic_video_name') || 'Custom Video'

        const source = savedPath || legacyUrl
        if (!source || source.startsWith('blob:')) return

        const resolvedUrl = window.api?.resolveMediaUrl
          ? await window.api.resolveMediaUrl(source)
          : source

        if (active && resolvedUrl) {
          let normalizedPath = savedPath || undefined
          if (!normalizedPath && source.startsWith('media://')) {
            normalizedPath = decodeURIComponent(source.replace(/^media:\/\/(localhost)?/, ''))
          }
          setCustomVideo({ path: normalizedPath, url: resolvedUrl, name: savedName })
        }
      } catch {
        // Ignore
      }
    }
    void restoreSavedVideo()
    return () => {
      active = false
    }
  }, [])

  const refreshLocalVideos = useCallback(async () => {
    if (window.api?.listLocalVideos) {
      const list = await window.api.listLocalVideos()
      setLocalVideos(list || [])
    }
  }, [])

  useEffect(() => {
    void refreshLocalVideos()
  }, [refreshLocalVideos])

  const [selectedPresetId, setSelectedPresetId] = useState<string>('rainy-window')

  const [dimOpacity, setDimOpacity] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('cinematic_dim_opacity')
      return saved ? parseFloat(saved) : 0.35
    } catch {
      return 0.35
    }
  })

  const [isVideoSoundEnabled, setIsVideoSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cinematic_video_sound') === 'true'
    } catch {
      return false
    }
  })

  const [videoVolume, setVideoVolume] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('cinematic_video_volume')
      return saved ? parseFloat(saved) : 0.75
    } catch {
      return 0.75
    }
  })

  const [isSubjectDropdownOpen, setIsSubjectDropdownOpen] = useState<boolean>(false)
  const [isAmbienceOpen, setIsAmbienceOpen] = useState<boolean>(false)
  const [pendingStrictAction, setPendingStrictAction] = useState<'reset' | 'skip' | null>(null)

  const viewportContainerRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [frameDimensions, setFrameDimensions] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 720
  })

  const applyCustomVideo = useCallback(
    (item: { path?: string; url: string; name: string }) => {
      setVideoError(null)
      setCustomVideo((prev) => {
        if (prev?.url?.startsWith('blob:') && prev.url !== item.url) {
          try {
            URL.revokeObjectURL(prev.url)
          } catch {
            // Ignore
          }
        }
        return item
      })
      setIsVideoLibraryOpen(false)
      try {
        if (item.path) {
          localStorage.setItem('cinematic_video_path', item.path)
        } else {
          localStorage.removeItem('cinematic_video_path')
        }
        localStorage.setItem('cinematic_video_name', item.name)
      } catch {
        // Ignore
      }
    },
    []
  )

  const playVideoSafe = useCallback(
    async (vid: HTMLVideoElement | null) => {
      if (!vid) return
      vid.loop = true
      vid.muted = !isVideoSoundEnabled
      vid.volume = videoVolume
      try {
        await vid.play()
      } catch {
        // WebKitGTK blocks unmuted autoplay without an active user gesture:
        // fall back to muted autoplay so the video immediately plays on loop instead of freezing black.
        vid.muted = true
        setIsVideoSoundEnabled(false)
        await vid.play().catch((err) => {
          console.warn('Video fallback play notice:', err)
        })
      }
    },
    [isVideoSoundEnabled, videoVolume]
  )

  const playVideoSafeRef = useRef(playVideoSafe)
  playVideoSafeRef.current = playVideoSafe
  const mseCleanupRef = useRef<(() => void) | null>(null)

  // Attach standard HTTP stream or progressive MSE feeder (for ISO fMP4)
  useEffect(() => {
    if (mseCleanupRef.current) {
      mseCleanupRef.current()
      mseCleanupRef.current = null
    }
    const vid = videoRef.current
    if (!vid || !customVideo?.url) return

    let cancelled = false
    const attachSource = async () => {
      try {
        if (
          customVideo.path &&
          !customVideo.url.startsWith('blob:') &&
          window.api?.probeVideoStream
        ) {
          const probe = await window.api.probeVideoStream(customVideo.path)
          if (cancelled || !videoRef.current) return
          if (
            probe?.isFragmentedMp4 &&
            probe.fileSize > 0 &&
            typeof window.MediaSource !== 'undefined' &&
            window.MediaSource.isTypeSupported(probe.mimeCodec)
          ) {
            mseCleanupRef.current = attachMseStream(
              videoRef.current,
              customVideo.url,
              probe.mimeCodec,
              probe.fileSize,
              () => {
                void playVideoSafeRef.current(videoRef.current)
              },
              (errMsg) => setVideoError(errMsg)
            )
            return
          }
        }
      } catch (err) {
        console.warn('Video probe failed, using direct stream:', err)
      }

      if (!cancelled && videoRef.current) {
        if (videoRef.current.src !== customVideo.url) {
          videoRef.current.src = customVideo.url
        }
        void playVideoSafeRef.current(videoRef.current)
      }
    }

    void attachSource()

    return () => {
      cancelled = true
      if (mseCleanupRef.current) {
        mseCleanupRef.current()
        mseCleanupRef.current = null
      }
    }
  }, [customVideo?.url, customVideo?.path])

  // Sync mute & volume on video element
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = !isVideoSoundEnabled
      videoRef.current.volume = videoVolume
    }
    try {
      localStorage.setItem('cinematic_video_sound', String(isVideoSoundEnabled))
      localStorage.setItem('cinematic_video_volume', String(videoVolume))
    } catch {
      // Ignore
    }
  }, [isVideoSoundEnabled, videoVolume])

  useEffect(() => {
    const updateDimensions = () => {
      if (!viewportContainerRef.current) return
      const containerW = viewportContainerRef.current.clientWidth
      const containerH = viewportContainerRef.current.clientHeight
      if (!containerW || !containerH) return

      const targetRatio = 16 / 9
      const currentRatio = containerW / containerH

      let w = containerW
      let h = containerH

      if (currentRatio > targetRatio) {
        h = containerH
        w = Math.round(containerH * targetRatio)
      } else {
        w = containerW
        h = Math.round(containerW / targetRatio)
      }

      setFrameDimensions({ width: w, height: h })
    }

    updateDimensions()
    const resizeObserver = new ResizeObserver(updateDimensions)
    if (viewportContainerRef.current) {
      resizeObserver.observe(viewportContainerRef.current)
    }
    window.addEventListener('resize', updateDimensions)
    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', updateDimensions)
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return
      if (e.key === 'h' || e.key === 'H') {
        setIsOverlayHidden((prev) => {
          const next = !prev
          try {
            localStorage.setItem('cinematic_timer_hidden', String(next))
          } catch {
            // Ignore
          }
          return next
        })
      }
      if (e.key === 'm' || e.key === 'M') {
        toggleMusicBar()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggleMusicBar])

  useEffect(() => {
    try {
      localStorage.setItem('cinematic_dim_opacity', String(dimOpacity))
    } catch {
      // Ignore
    }
  }, [dimOpacity])

  const toggleTimerVisibility = () => {
    setIsOverlayHidden((prev) => {
      const next = !prev
      try {
        localStorage.setItem('cinematic_timer_hidden', String(next))
      } catch {
        // Ignore
      }
      return next
    })
  }

  const [videoAspectRatio, setVideoAspectRatio] = useState<'cover' | 'contain' | '16-9'>(() => {
    try {
      return (localStorage.getItem('cinematic_aspect_ratio') as any) || 'cover'
    } catch {
      return 'cover'
    }
  })

  const handlePickLocalVideo = async () => {
    setVideoError(null)
    try {
      if (window.api?.selectVideo) {
        const result = await window.api.selectVideo()
        if (result && result.url) {
          applyCustomVideo({ path: result.path, url: result.url, name: result.name })
        }
        return
      }
      fileInputRef.current?.click()
    } catch (err) {
      console.warn('Native file picker failed, opening fallback picker:', err)
      fileInputRef.current?.click()
    }
  }

  const handleHtmlFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const blobUrl = URL.createObjectURL(file)
    applyCustomVideo({ url: blobUrl, name: file.name })
    e.target.value = ''
  }

  const handleDropVideo = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDraggingFile(false)
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    if (file.type.startsWith('video/') || /\.(mp4|m4v|webm|mkv|mov|avi|ogv)$/i.test(file.name)) {
      const blobUrl = URL.createObjectURL(file)
      applyCustomVideo({ url: blobUrl, name: file.name })
    } else {
      setVideoError('Unsupported file format. Drop an MP4, WebM, MKV, or MOV video file.')
    }
  }

  const cycleAspectRatio = () => {
    const next = videoAspectRatio === 'cover' ? 'contain' : videoAspectRatio === 'contain' ? '16-9' : 'cover'
    setVideoAspectRatio(next)
    try {
      localStorage.setItem('cinematic_aspect_ratio', next)
    } catch {
      // Ignore
    }
  }

  const handleClearCustomVideo = () => {
    setVideoError(null)
    setCustomVideo(null)
    try {
      localStorage.removeItem('cinematic_video_path')
      localStorage.removeItem('cinematic_video_url')
      localStorage.removeItem('cinematic_video_name')
    } catch {
      // Ignore
    }
  }

  // Built-in Canvas Backdrop Loop
  useEffect(() => {
    if (customVideo) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animationFrameId: number
    const width = (canvas.width = frameDimensions.width || 1280)
    const height = (canvas.height = frameDimensions.height || 720)

    const particles: Array<{
      x: number
      y: number
      size: number
      speedY: number
      speedX: number
      alpha: number
      color: string
    }> = []

    const isMatrix = selectedPresetId === 'matrix-rain'
    const matrixGlyphs = '0123456789ABCDEFｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ'
    const colWidth = 18
    const matrixCols = Math.floor(width / colWidth)
    const matrixStreams: Array<{ x: number; y: number; speed: number; chars: string[] }> = []

    if (isMatrix) {
      for (let i = 0; i < matrixCols; i++) {
        matrixStreams.push({
          x: i * colWidth,
          y: Math.random() * height * 1.5 - height * 0.5,
          speed: Math.random() * 5 + 3,
          chars: Array.from(
            { length: 24 },
            () => matrixGlyphs[Math.floor(Math.random() * matrixGlyphs.length)]
          )
        })
      }
    }

    const count =
      selectedPresetId === 'rainy-window' ? 140 : selectedPresetId === 'cozy-fireplace' ? 90 : 110

    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 2.8 + 1,
        speedY:
          selectedPresetId === 'cozy-fireplace'
            ? -(Math.random() * 2 + 1)
            : selectedPresetId === 'rainy-window'
              ? Math.random() * 8 + 4
              : Math.random() * 1.2 + 0.4,
        speedX:
          selectedPresetId === 'rainy-window'
            ? Math.random() * 1.2 - 0.6
            : (Math.random() - 0.5) * 0.8,
        alpha: Math.random() * 0.65 + 0.2,
        color:
          selectedPresetId === 'cozy-fireplace'
            ? ['#f97316', '#fb923c', '#fdba74', '#ea580c'][Math.floor(Math.random() * 4)]
            : selectedPresetId === 'cyberpunk-neon'
              ? ['#ec4899', '#38bdf8', '#a855f7', '#06b6d4'][Math.floor(Math.random() * 4)]
              : selectedPresetId === 'zen-bamboo'
                ? ['#10b981', '#34d399', '#6ee7b7', '#059669'][Math.floor(Math.random() * 4)]
                : selectedPresetId === 'deep-nebula'
                  ? ['#c084fc', '#818cf8', '#e879f9', '#ffffff'][Math.floor(Math.random() * 4)]
                  : '#38bdf8'
      })
    }

    let time = 0
    let lastRenderTime = 0

    const render = (timestamp: number) => {
      animationFrameId = requestAnimationFrame(render)
      if (timestamp - lastRenderTime < 28 || document.hidden) return
      lastRenderTime = timestamp
      time += 0.02

      if (isMatrix) {
        ctx.fillStyle = 'rgba(2, 7, 3, 0.28)'
        ctx.fillRect(0, 0, width, height)
        ctx.font = '14px monospace'
        matrixStreams.forEach((stream) => {
          if (Math.random() > 0.88) {
            const idx = Math.floor(Math.random() * stream.chars.length)
            stream.chars[idx] = matrixGlyphs[Math.floor(Math.random() * matrixGlyphs.length)]
          }
          for (let j = 0; j < stream.chars.length; j++) {
            const charY = stream.y - j * 18
            if (charY > -20 && charY < height + 20) {
              ctx.fillStyle =
                j === 0
                  ? '#ffffff'
                  : j < 3
                    ? '#a3ffb0'
                    : `rgba(0, 255, 102, ${Math.max(0.08, 1 - j / stream.chars.length) * 0.8})`
              ctx.fillText(stream.chars[j], stream.x, charY)
            }
          }
          stream.y += stream.speed
          if (stream.y - stream.chars.length * 18 > height) {
            stream.y = -20
            stream.speed = Math.random() * 5 + 3
          }
        })
        return
      }

      ctx.fillStyle =
        selectedPresetId === 'cozy-fireplace'
          ? '#130a05'
          : selectedPresetId === 'cyberpunk-neon'
            ? '#0d071a'
            : selectedPresetId === 'zen-bamboo'
              ? '#04160e'
              : selectedPresetId === 'deep-nebula'
                ? '#070514'
                : '#050c18'
      ctx.fillRect(0, 0, width, height)

      const grad = ctx.createRadialGradient(
        width / 2 + Math.sin(time * 0.5) * 60,
        height / 2 + Math.cos(time * 0.5) * 40,
        50,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.65
      )

      if (selectedPresetId === 'cozy-fireplace') {
        grad.addColorStop(0, 'rgba(234, 88, 12, 0.2)')
        grad.addColorStop(1, 'rgba(19, 10, 5, 0.95)')
      } else if (selectedPresetId === 'cyberpunk-neon') {
        grad.addColorStop(0, 'rgba(236, 72, 153, 0.22)')
        grad.addColorStop(1, 'rgba(13, 7, 26, 0.95)')
      } else if (selectedPresetId === 'zen-bamboo') {
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.2)')
        grad.addColorStop(1, 'rgba(4, 22, 14, 0.95)')
      } else {
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.16)')
        grad.addColorStop(1, 'rgba(5, 12, 24, 0.95)')
      }
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, width, height)

      particles.forEach((p) => {
        ctx.fillStyle = p.color
        ctx.globalAlpha = p.alpha

        if (selectedPresetId === 'rainy-window') {
          ctx.beginPath()
          ctx.ellipse(p.x, p.y, p.size * 0.75, p.size * 3.8, 0.08, 0, Math.PI * 2)
          ctx.fill()
        } else if (selectedPresetId === 'deep-nebula') {
          const pulse = Math.sin(time * 3 + p.x) * 0.4 + 0.6
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size * pulse, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
          ctx.fill()
        }

        p.y += p.speedY
        p.x += p.speedX
        if (p.speedY > 0 && p.y > height) {
          p.y = -10
          p.x = Math.random() * width
        } else if (p.speedY < 0 && p.y < -10) {
          p.y = height + 10
          p.x = Math.random() * width
        }
        if (p.x > width) p.x = 0
        else if (p.x < 0) p.x = width
      })

      ctx.globalAlpha = 1.0
    }

    animationFrameId = requestAnimationFrame(render)
    return () => cancelAnimationFrame(animationFrameId)
  }, [customVideo, selectedPresetId, frameDimensions])

  const formatSwDigits = (ms: number) => {
    const totalSecs = Math.floor(ms / 1000)
    const hrs = Math.floor(totalSecs / 3600)
    const mins = Math.floor((totalSecs % 3600) / 60)
    const secs = totalSecs % 60
    const centis = Math.floor((ms % 1000) / 10)
    return {
      main: `${hrs > 0 ? `${String(hrs).padStart(2, '0')}:` : ''}${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
      ms: `.${String(centis).padStart(2, '0')}`
    }
  }

  const pomoMinutes = Math.floor(pomoTimeLeft / 60)
  const pomoSeconds = pomoTimeLeft % 60
  const pomoDisplay = `${String(pomoMinutes).padStart(2, '0')}:${String(pomoSeconds).padStart(2, '0')}`
  const pomoTotal =
    pomoMode === 'focus'
      ? pomoFocusMinutes * 60
      : pomoMode === 'shortBreak'
        ? pomoShortBreakMinutes * 60
        : pomoLongBreakMinutes * 60
  const pomoProgress = Math.max(0, Math.min(1, 1 - pomoTimeLeft / pomoTotal))
  const pomoElapsedSecs = pomoMode === 'focus' ? Math.max(0, pomoFocusMinutes * 60 - pomoTimeLeft) : 0
  const pomoElapsedMins = Math.floor(pomoElapsedSecs / 60)
  const totalStudyHours = totalStudyMinutes / 60

  const activeAmbientCount = Object.values(ambientPreferences.channels).filter(
    (c) => c.enabled
  ).length

  const toggleCinemaAmbientChannel = (id: AmbientChannelId) => {
    if (!onChangeAmbientPreferences) return
    const cur = ambientPreferences.channels[id]
    onChangeAmbientPreferences({
      ...ambientPreferences,
      channels: {
        ...ambientPreferences.channels,
        [id]: { ...cur, enabled: !cur.enabled }
      }
    })
  }

  const matchSceneAmbience = () => {
    if (!onChangeAmbientPreferences) return
    const nextChannels = {
      brown: { ...ambientPreferences.channels.brown, enabled: false },
      pink: { ...ambientPreferences.channels.pink, enabled: false },
      rain: { ...ambientPreferences.channels.rain, enabled: false },
      fireplace: { ...ambientPreferences.channels.fireplace, enabled: false },
      binaural: { ...ambientPreferences.channels.binaural, enabled: false }
    }
    if (selectedPresetId === 'rainy-window') {
      nextChannels.rain.enabled = true
    } else if (selectedPresetId === 'cozy-fireplace') {
      nextChannels.fireplace.enabled = true
    } else if (selectedPresetId === 'deep-nebula') {
      nextChannels.binaural.enabled = true
      nextChannels.brown.enabled = true
    } else if (selectedPresetId === 'zen-bamboo') {
      nextChannels.pink.enabled = true
    } else {
      nextChannels.brown.enabled = true
    }
    onChangeAmbientPreferences({ ...ambientPreferences, channels: nextChannels })
  }

  const handleCinemaResetPomo = () => {
    if (strictFocusMode && pomoMode === 'focus' && pomoElapsedSecs >= 60) {
      setPendingStrictAction('reset')
      return
    }
    onResetPomo()
  }

  const handleCinemaSkipPomo = () => {
    if (strictFocusMode && pomoMode === 'focus' && pomoElapsedSecs >= 60) {
      setPendingStrictAction('skip')
      return
    }
    onSkipPomo()
  }

  const confirmCinemaStrictAbandon = () => {
    if (onAbandonStrictSession) {
      onAbandonStrictSession(Math.max(1, pomoElapsedMins), pomoSelectedTree)
    }
    if (pendingStrictAction === 'skip') onSkipPomo()
    else onResetPomo()
    setPendingStrictAction(null)
  }

  const cdHours = Math.floor(cdSecondsRemaining / 3600)
  const cdMins = Math.floor((cdSecondsRemaining % 3600) / 60)
  const cdSecs = cdSecondsRemaining % 60
  const cdDisplay =
    cdHours > 0
      ? `${String(cdHours).padStart(2, '0')}:${String(cdMins).padStart(2, '0')}:${String(cdSecs).padStart(2, '0')}`
      : `${String(cdMins).padStart(2, '0')}:${String(cdSecs).padStart(2, '0')}`

  const swFormatted = formatSwDigits(swElapsedMs)

  return (
    <div
      ref={viewportContainerRef}
      className="cinematic-sanctuary-outer-wrapper"
      onDragOver={(e) => {
        e.preventDefault()
        setIsDraggingFile(true)
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDropVideo}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mkv,.mov,.avi,.m4v"
        style={{ display: 'none' }}
        onChange={handleHtmlFileInput}
      />

      <div
        className={`cinematic-aspect-frame ${videoAspectRatio === 'cover' ? 'ratio-cover' : ''}`}
        style={{
          width: videoAspectRatio === '16-9' ? `${frameDimensions.width || 1280}px` : '100%',
          height: videoAspectRatio === '16-9' ? `${frameDimensions.height || 720}px` : '100%',
          aspectRatio: videoAspectRatio === '16-9' ? '16 / 9' : 'unset',
          maxWidth: '100%',
          maxHeight: '100%'
        }}
      >
        {/* Background Video / Canvas Layer */}
        <div className="cinematic-backdrop-container">
          {customVideo ? (
            <video
              key={customVideo.url}
              ref={videoRef}
              autoPlay
              loop
              muted={!isVideoSoundEnabled}
              playsInline
              preload="auto"
              onLoadedData={() => {
                setVideoError(null)
                void playVideoSafeRef.current(videoRef.current)
              }}
              onCanPlay={() => {
                if (videoRef.current?.paused) {
                  void playVideoSafeRef.current(videoRef.current)
                }
              }}
              onClick={() => {
                if (videoRef.current?.paused) {
                  void playVideoSafeRef.current(videoRef.current)
                }
              }}
              onEnded={() => {
                const v = videoRef.current
                if (v) {
                  v.currentTime = 0
                  void playVideoSafeRef.current(v)
                }
              }}
              onError={() => {
                const code = videoRef.current?.error?.code
                setVideoError(
                  `Could not play "${customVideo.name}" (error ${code || 'unknown'}). Try an MP4/WebM H.264 file.`
                )
              }}
              className="cinematic-fullscreen-video"
              style={{
                objectFit: videoAspectRatio === 'contain' ? 'contain' : 'cover'
              }}
            />
          ) : (
            <canvas ref={canvasRef} className="cinematic-procedural-canvas" />
          )}

          <div
            className="cinematic-dimmer-layer"
            style={{ backgroundColor: `rgba(0, 0, 0, ${dimOpacity})` }}
          />
        </div>

        {/* Drag & Drop highlight */}
        {isDraggingFile && (
          <div
            style={{
              position: 'absolute',
              inset: '16px',
              zIndex: 80,
              borderRadius: '14px',
              border: '2px dashed var(--accent-primary)',
              background: 'rgba(0, 0, 0, 0.72)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 600,
              pointerEvents: 'none'
            }}
          >
            Drop MP4, WebM, or MKV video to loop in background
          </div>
        )}

        {/* Video Load Error Toast */}
        {videoError && (
          <div
            style={{
              position: 'absolute',
              top: '68px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 70,
              background: 'rgba(20, 12, 16, 0.92)',
              border: '1px solid rgba(239, 68, 68, 0.45)',
              borderRadius: '8px',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: '#fca5a5',
              fontSize: '12px'
            }}
          >
            <span>{videoError}</span>
            <button
              type="button"
              onClick={() => setVideoError(null)}
              style={{ color: '#ffffff', padding: '2px' }}
            >
              <CloseIcon size={13} />
            </button>
          </div>
        )}

        {/* Top Floating Cinema Toolbar */}
        <header className="cinematic-top-toolbar">
          <div className="toolbar-left-group">
            <button
              type="button"
              className="cinema-pill-btn primary"
              onClick={handlePickLocalVideo}
              title="Choose a local video file to loop"
            >
              <FolderIcon size={14} />
              <span>{customVideo ? 'Change Video' : 'Choose Video'}</span>
            </button>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="cinema-pill-btn secondary"
                onClick={() => {
                  void refreshLocalVideos()
                  setIsVideoLibraryOpen((prev) => !prev)
                }}
                title="Pick from ~/Videos or ~/Downloads"
              >
                <VideoIcon size={14} />
                <span>Videos ({localVideos.length})</span>
              </button>

              {isVideoLibraryOpen && (
                <div
                  className="hud-subject-dropdown-menu"
                  style={{ minWidth: '280px', maxHeight: '300px', overflowY: 'auto', top: '115%' }}
                >
                  <div
                    style={{
                      padding: '6px 10px',
                      fontSize: '11px',
                      color: 'var(--text-muted)',
                      borderBottom: '1px solid var(--border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <span>Local Videos Folder</span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      style={{ color: 'var(--accent-primary)', fontSize: '11px', fontWeight: 600 }}
                    >
                      Browse Any File
                    </button>
                  </div>
                  {localVideos.length === 0 ? (
                    <div style={{ padding: '12px', fontSize: '12px', color: 'var(--text-muted)' }}>
                      No videos found in ~/Videos. Drop a video file anywhere here or click Choose Video.
                    </div>
                  ) : (
                    localVideos.map((v) => (
                      <button
                        key={v.path}
                        type="button"
                        className={`dropdown-subject-item ${customVideo?.path === v.path ? 'active' : ''}`}
                        onClick={() =>
                          applyCustomVideo({ path: v.path, url: v.url, name: v.name })
                        }
                        style={{ justifyContent: 'space-between' }}
                      >
                        <span
                          style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            maxWidth: '200px'
                          }}
                        >
                          {v.name}
                        </span>
                        {v.sizeFormatted && (
                          <span style={{ fontSize: '10px', color: 'var(--text-dim)' }}>
                            {v.sizeFormatted}
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="cinema-pill-btn ratio-btn"
              onClick={cycleAspectRatio}
              title="Cycle framing mode"
            >
              <AspectRatioIcon size={14} />
              <span>
                {videoAspectRatio === 'cover'
                  ? 'Fill'
                  : videoAspectRatio === 'contain'
                    ? 'Fit'
                    : '16:9'}
              </span>
            </button>

            {customVideo ? (
              <button
                type="button"
                className="cinema-pill-btn secondary"
                onClick={handleClearCustomVideo}
                title="Switch back to built-in canvas loops"
              >
                Built-in Loops
              </button>
            ) : (
              <div className="preset-selector-row">
                {PRESET_LOOPS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`preset-loop-btn ${selectedPresetId === p.id ? 'active' : ''}`}
                    onClick={() => setSelectedPresetId(p.id)}
                    title={p.description}
                  >
                    <span
                      className="preset-accent-dot"
                      style={{ backgroundColor: p.accentColor }}
                    />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="toolbar-right-group">
            <div className="video-sound-control-cluster">
              <button
                type="button"
                className={`cinema-pill-btn sound-toggle ${customVideo && isVideoSoundEnabled ? 'active' : ''}`}
                onClick={() => {
                  if (!customVideo) {
                    void handlePickLocalVideo()
                  } else {
                    const nextEnabled = !isVideoSoundEnabled
                    setIsVideoSoundEnabled(nextEnabled)
                    const v = videoRef.current
                    if (v) {
                      v.muted = !nextEnabled
                      v.volume = videoVolume
                      if (v.paused) {
                        void v.play().catch(() => {
                          v.muted = true
                          setIsVideoSoundEnabled(false)
                          void v.play().catch(() => {})
                        })
                      }
                    }
                  }
                }}
                title={
                  customVideo
                    ? isVideoSoundEnabled
                      ? 'Mute video audio'
                      : 'Unmute video audio'
                    : 'Select a video file first'
                }
              >
                <VolumeIcon
                  size={14}
                  muted={!customVideo || !isVideoSoundEnabled}
                  volume={videoVolume}
                />
                <span>
                  {customVideo
                    ? isVideoSoundEnabled
                      ? 'Video Sound On'
                      : 'Video Muted'
                    : 'Video Audio'}
                </span>
              </button>

              {customVideo && isVideoSoundEnabled && (
                <div className="video-volume-slider-wrap" title="Video volume">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={videoVolume}
                    onChange={(e) => setVideoVolume(parseFloat(e.target.value))}
                    className="cinema-range-slider volume-slider"
                  />
                  <span className="slider-pct">{Math.round(videoVolume * 100)}%</span>
                </div>
              )}
            </div>

            <div className="dimmer-slider-wrap" title="Background dimness">
              <span className="slider-label">Dim</span>
              <input
                type="range"
                min="0"
                max="0.8"
                step="0.05"
                value={dimOpacity}
                onChange={(e) => setDimOpacity(parseFloat(e.target.value))}
                className="cinema-range-slider"
              />
              <span className="slider-pct">{Math.round(dimOpacity * 100)}%</span>
            </div>

            <button
              type="button"
              className="cinema-visibility-btn"
              onClick={toggleTimerVisibility}
              title="Toggle timer overlay (H)"
            >
              {isOverlayHidden ? <EyeIcon size={15} /> : <EyeOffIcon size={15} />}
              <span>{isOverlayHidden ? 'Show Timer' : 'Hide Timer (H)'}</span>
            </button>

            <button
              type="button"
              className={`cinema-visibility-btn music-btn ${showMusicBar ? 'active' : ''}`}
              onClick={toggleMusicBar}
              title="Toggle music bar (M)"
            >
              <MusicIcon
                size={15}
                color={isPlayingSong ? 'var(--accent-primary)' : 'currentColor'}
              />
              <span>{showMusicBar ? 'Hide Music (M)' : 'Music (M)'}</span>
            </button>

            {onChangeAmbientPreferences && (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`cinema-visibility-btn ${activeAmbientCount > 0 ? 'active' : ''}`}
                  onClick={() => setIsAmbienceOpen((prev) => !prev)}
                  title="Built-in offline ambient focus soundscapes"
                >
                  <span>
                    Ambience{activeAmbientCount > 0 ? ` (${activeAmbientCount})` : ''}
                  </span>
                </button>

                {isAmbienceOpen && (
                  <div
                    className="hud-subject-dropdown-menu"
                    style={{
                      right: 0,
                      left: 'auto',
                      top: '118%',
                      minWidth: '270px',
                      padding: '10px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingBottom: '6px',
                        borderBottom: '1px solid var(--border-subtle)'
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>
                        Soundscape Mixer
                      </span>
                      <button
                        type="button"
                        onClick={matchSceneAmbience}
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          color: 'var(--accent-primary)',
                          cursor: 'pointer'
                        }}
                      >
                        Match Scene
                      </button>
                    </div>

                    {AMBIENT_CHANNELS.map((meta) => {
                      const ch = ambientPreferences.channels[meta.id]
                      return (
                        <div
                          key={meta.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px'
                          }}
                        >
                          <button
                            type="button"
                            className={`tree-chip-btn ${ch.enabled ? 'active' : ''}`}
                            style={{
                              width: '106px',
                              textAlign: 'left',
                              padding: '4px 8px',
                              fontSize: '11px'
                            }}
                            onClick={() => toggleCinemaAmbientChannel(meta.id)}
                          >
                            {ch.enabled ? '● ' : '○ '}
                            {meta.name}
                          </button>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={ch.volume}
                            onChange={(e) =>
                              onChangeAmbientPreferences({
                                ...ambientPreferences,
                                channels: {
                                  ...ambientPreferences.channels,
                                  [meta.id]: {
                                    ...ch,
                                    enabled: true,
                                    volume: parseFloat(e.target.value)
                                  }
                                }
                              })
                            }
                            className="cinema-range-slider"
                            style={{ flex: 1 }}
                          />
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Center Floating Timer HUD */}
        <div className={`cinematic-hud-wrapper ${isOverlayHidden ? 'hud-hidden' : ''}`}>
          <div className="cinematic-glass-hud transparent-mode">
            <div className="hud-header-row">
              <div className="hud-subject-picker">
                <button
                  type="button"
                  className="hud-subject-pill"
                  onClick={() => setIsSubjectDropdownOpen(!isSubjectDropdownOpen)}
                  style={{
                    borderColor: selectedSubject
                      ? `${selectedSubject.color}66`
                      : 'var(--border-subtle)'
                  }}
                >
                  <span
                    className="subject-dot"
                    style={{ backgroundColor: selectedSubject ? selectedSubject.color : '#c6ff00' }}
                  />
                  <span className="subject-name">
                    {selectedSubject ? selectedSubject.name : 'Select Subject'}
                  </span>
                  <span className="dropdown-caret">▾</span>
                </button>

                {isSubjectDropdownOpen && (
                  <div className="hud-subject-dropdown-menu">
                    {subjects.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        className={`dropdown-subject-item ${selectedSubject?.id === sub.id ? 'active' : ''}`}
                        onClick={() => {
                          onSelectSubject(sub.id)
                          setIsSubjectDropdownOpen(false)
                        }}
                      >
                        <span className="subject-dot" style={{ backgroundColor: sub.color }} />
                        <span>{sub.name}</span>
                      </button>
                    ))}
                    <div className="dropdown-divider" />
                    <button
                      type="button"
                      className="dropdown-manage-btn"
                      onClick={() => {
                        setIsSubjectDropdownOpen(false)
                        onOpenSubjectManager()
                      }}
                    >
                      + Manage Subjects
                    </button>
                  </div>
                )}
              </div>

              <div className="hud-mode-tabs">
                <button
                  type="button"
                  className={`hud-mode-tab ${activeTimerMode === 'pomodoro' ? 'active' : ''}`}
                  onClick={() => setActiveTimerMode('pomodoro')}
                >
                  Pomodoro
                </button>
                <button
                  type="button"
                  className={`hud-mode-tab ${activeTimerMode === 'stopwatch' ? 'active' : ''}`}
                  onClick={() => setActiveTimerMode('stopwatch')}
                >
                  Stopwatch
                </button>
                <button
                  type="button"
                  className={`hud-mode-tab ${activeTimerMode === 'countdown' ? 'active' : ''}`}
                  onClick={() => setActiveTimerMode('countdown')}
                >
                  Countdown
                </button>
              </div>

              <button
                type="button"
                className="hud-quick-hide-btn"
                onClick={toggleTimerVisibility}
                title="Hide timer (H)"
              >
                <EyeOffIcon size={14} />
              </button>
            </div>

            <FocusTargetSelector
              tasks={tasks}
              goals={goals}
              selectedTaskId={activeTaskId}
              selectedGoalId={activeGoalId}
              onSelectTask={onSelectTask}
              onSelectGoal={onSelectGoal}
              compact
            />

            {activeTimerMode === 'pomodoro' && (
              <div className="hud-timer-body pomodoro-hud">
                <div className="pomo-sub-modes">
                  <button
                    type="button"
                    className={`pomo-sub-btn ${pomoMode === 'focus' ? 'active' : ''}`}
                    onClick={() => {
                      onSetPomoMode('focus')
                      if (!pomoIsRunning) {
                        const nextMins =
                          pomoFocusMinutes === 25 ? 45 : pomoFocusMinutes === 45 ? 60 : 25
                        onSetPomoFocusMinutes(nextMins)
                      }
                    }}
                    title="Click to cycle focus duration (25m / 45m / 60m)"
                  >
                    Focus ({pomoFocusMinutes}m)
                  </button>
                  <button
                    type="button"
                    className={`pomo-sub-btn ${pomoMode === 'shortBreak' ? 'active' : ''}`}
                    onClick={() => onSetPomoMode('shortBreak')}
                  >
                    Short Break ({pomoShortBreakMinutes}m)
                  </button>
                  <button
                    type="button"
                    className={`pomo-sub-btn ${pomoMode === 'longBreak' ? 'active' : ''}`}
                    onClick={() => onSetPomoMode('longBreak')}
                  >
                    Long Break ({pomoLongBreakMinutes}m)
                  </button>
                </div>

                <div className="hud-giant-digits">
                  <span className="digits-text">{pomoDisplay}</span>
                </div>

                <div className="hud-progress-track">
                  <div
                    className="hud-progress-fill"
                    style={{
                      width: `${Math.round(pomoProgress * 100)}%`,
                      backgroundColor: pomoMode === 'focus' ? 'var(--accent-primary)' : '#38bdf8'
                    }}
                  />
                </div>

                <div className="hud-controls-row">
                  <button type="button" className="hud-sec-btn" onClick={handleCinemaResetPomo} title="Reset">
                    <RefreshIcon size={16} />
                    <span>Reset</span>
                  </button>

                  <button
                    type="button"
                    className={`hud-main-action-btn ${pomoIsRunning ? 'running' : ''}`}
                    onClick={onTogglePomo}
                  >
                    {pomoIsRunning ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
                    <span>{pomoIsRunning ? 'Pause' : 'Start'}</span>
                  </button>

                  <button type="button" className="hud-sec-btn" onClick={handleCinemaSkipPomo} title="Skip">
                    <SkipForwardIcon size={16} />
                    <span>Skip</span>
                  </button>
                </div>

                {pendingStrictAction && (
                  <div
                    style={{
                      marginTop: '8px',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      background: 'rgba(239, 68, 68, 0.16)',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      fontSize: '11px',
                      color: '#fecaca'
                    }}
                  >
                    <span>Strict Focus: quitting withers this tree.</span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="pomo-sub-btn"
                        onClick={() => setPendingStrictAction(null)}
                      >
                        Keep
                      </button>
                      <button
                        type="button"
                        className="pomo-sub-btn active"
                        style={{ background: '#ef4444', borderColor: '#ef4444', color: '#fff' }}
                        onClick={confirmCinemaStrictAbandon}
                      >
                        Wither
                      </button>
                    </div>
                  </div>
                )}

                <div className="hud-pomo-footer">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="pomo-cycle-text">Cycle #{pomoCycleCount + 1}</span>
                    {onToggleStrictFocus && (
                      <button
                        type="button"
                        className={`tree-chip-btn ${strictFocusMode ? 'active' : ''}`}
                        style={{ fontSize: '10px', padding: '2px 7px', width: 'auto' }}
                        onClick={() => onToggleStrictFocus(!strictFocusMode)}
                      >
                        {strictFocusMode ? 'Strict ON' : 'Strict OFF'}
                      </button>
                    )}
                  </div>
                  <div className="tree-selector-chips">
                    {TREE_CATALOG.map((t) => {
                      const unlocked = isTreeUnlocked(t.species, totalStudyHours)
                      return (
                        <button
                          key={t.species}
                          type="button"
                          disabled={!unlocked}
                          className={`tree-chip-btn ${pomoSelectedTree === t.species ? 'active' : ''}`}
                          onClick={() => unlocked && onSetPomoTree(t.species)}
                          title={unlocked ? `Plant ${t.name}` : `Unlocks at ${t.unlockHours}h`}
                          style={{
                            fontSize: '11px',
                            textTransform: 'capitalize',
                            padding: '2px 8px',
                            width: 'auto',
                            opacity: unlocked ? 1 : 0.4
                          }}
                        >
                          {t.species}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTimerMode === 'stopwatch' && (
              <div className="hud-timer-body stopwatch-hud">
                <div className="hud-giant-digits stopwatch-digits">
                  <span className="digits-text">{swFormatted.main}</span>
                  <span className="ms-text">{swFormatted.ms}</span>
                </div>

                <div className="hud-controls-row">
                  <button type="button" className="hud-sec-btn" onClick={onResetSw} title="Reset">
                    <RefreshIcon size={16} />
                    <span>Reset</span>
                  </button>

                  <button
                    type="button"
                    className={`hud-main-action-btn ${swIsRunning ? 'running' : ''}`}
                    onClick={onToggleSw}
                  >
                    {swIsRunning ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
                    <span>{swIsRunning ? 'Pause' : 'Start'}</span>
                  </button>

                  <button
                    type="button"
                    className="hud-sec-btn"
                    onClick={onLapSw}
                    disabled={!swIsRunning}
                    title="Record Lap"
                  >
                    <span>Lap</span>
                  </button>

                  <button
                    type="button"
                    className="hud-save-btn"
                    onClick={onSaveSw}
                    disabled={swElapsedMs < 60000}
                    title="Save study log"
                  >
                    <CheckIcon size={16} />
                    <span>Save</span>
                  </button>
                </div>

                {swLaps.length > 0 && (
                  <div className="hud-laps-preview">
                    <span className="laps-header">Laps ({swLaps.length}):</span>
                    <div className="laps-chips-scroll">
                      {swLaps.slice(0, 4).map((lap) => (
                        <span key={lap.index} className="lap-pill">
                          #{lap.index}: {(lap.time / 1000).toFixed(1)}s
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTimerMode === 'countdown' && (
              <div className="hud-timer-body countdown-hud">
                <div className="countdown-presets-row">
                  {[15, 25, 30, 45, 60, 90, 120].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className={`preset-min-chip ${cdInitialMinutes === mins ? 'active' : ''}`}
                      onClick={() => onSetCdMinutes(mins)}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>

                <div className="hud-giant-digits">
                  <span className="digits-text">{cdDisplay}</span>
                </div>

                <div className="hud-controls-row">
                  <button type="button" className="hud-sec-btn" onClick={onResetCd} title="Reset">
                    <RefreshIcon size={16} />
                    <span>Reset</span>
                  </button>

                  <button
                    type="button"
                    className={`hud-main-action-btn ${cdIsRunning ? 'running' : ''}`}
                    onClick={onToggleCd}
                  >
                    {cdIsRunning ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
                    <span>{cdIsRunning ? 'Pause' : 'Start'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {showMusicBar && (
          <div className="cinematic-floating-music-bar">
            <div
              className="cinematic-music-meta"
              onClick={() => setIsSongPickerOpen((prev) => !prev)}
              title="Select track from library"
            >
              <div className={`cinematic-music-thumb ${isPlayingSong ? 'spinning' : ''}`}>
                <MusicIcon size={16} color="#ffffff" />
              </div>
              <div className="cinematic-music-text">
                <span className="cinematic-music-title">
                  {currentSong ? currentSong.title : 'No track selected'}
                </span>
                <span className="cinematic-music-artist">
                  {currentSong ? currentSong.artist : 'Choose a song'}
                </span>
              </div>
              <button
                type="button"
                className="cinematic-music-list-trigger"
                onClick={(e) => {
                  e.stopPropagation()
                  setIsSongPickerOpen((prev) => !prev)
                }}
                title="Browse library"
              >
                <FolderIcon size={14} />
              </button>
            </div>

            <div className="cinematic-music-center">
              <div className="cinematic-music-controls">
                <button
                  type="button"
                  className={`cinema-music-sub-btn ${isSongShuffle ? 'active' : ''}`}
                  onClick={onToggleSongShuffle}
                  title={isSongShuffle ? 'Shuffle On' : 'Shuffle Off'}
                >
                  <ShuffleIcon
                    size={14}
                    color={isSongShuffle ? 'var(--accent-primary)' : 'currentColor'}
                  />
                </button>
                <button
                  type="button"
                  className="cinema-music-sub-btn"
                  onClick={onPlayPrevSong}
                  title="Previous"
                >
                  <SkipBackIcon size={16} />
                </button>
                <button
                  type="button"
                  className="cinema-music-play-btn"
                  onClick={onTogglePlaySong}
                  title={isPlayingSong ? 'Pause' : 'Play'}
                >
                  {isPlayingSong ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
                </button>
                <button
                  type="button"
                  className="cinema-music-sub-btn"
                  onClick={onPlayNextSong}
                  title="Next"
                >
                  <SkipForwardIcon size={16} />
                </button>
                <button
                  type="button"
                  className={`cinema-music-sub-btn ${songLoopMode !== 'none' ? 'active' : ''}`}
                  onClick={onCycleSongLoop}
                  title={`Loop: ${songLoopMode}`}
                >
                  <LoopIcon
                    size={14}
                    mode={songLoopMode}
                    color={songLoopMode !== 'none' ? 'var(--accent-primary)' : 'currentColor'}
                  />
                </button>
              </div>

              <div className="cinematic-music-scrubber-row">
                <span className="cinema-time-text">{formatTime(songCurrentTime)}</span>
                <div
                  className="cinema-progress-track"
                  onClick={(e) => {
                    if (!songDuration || !onSeekSong) return
                    const rect = e.currentTarget.getBoundingClientRect()
                    const clickX = e.clientX - rect.left
                    const ratio = Math.max(0, Math.min(1, clickX / rect.width))
                    onSeekSong(ratio * songDuration)
                  }}
                >
                  <div
                    className="cinema-progress-fill"
                    style={{
                      width: `${songDuration > 0 ? (songCurrentTime / songDuration) * 100 : 0}%`
                    }}
                  />
                </div>
                <span className="cinema-time-text">{formatTime(songDuration)}</span>
              </div>
            </div>

            <div className="cinematic-music-right">
              <button
                type="button"
                className="cinema-music-sub-btn"
                onClick={onToggleSongMute}
                title={isSongMuted ? 'Unmute' : 'Mute'}
              >
                <VolumeIcon size={15} volume={songVolume} muted={isSongMuted} />
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={isSongMuted ? 0 : songVolume}
                onChange={(e) =>
                  onSongVolumeChange && onSongVolumeChange(parseFloat(e.target.value))
                }
                className="cinema-volume-slider"
                title={`Volume: ${Math.round((isSongMuted ? 0 : songVolume) * 100)}%`}
              />
              <button
                type="button"
                className={`cinema-music-sub-btn ${isLyricsOpen ? 'active' : ''}`}
                onClick={onToggleLyrics}
                title={isLyricsOpen ? 'Hide Lyrics' : 'Lyrics'}
              >
                <LyricsIcon
                  size={15}
                  color={isLyricsOpen ? 'var(--accent-primary)' : 'currentColor'}
                />
              </button>
              <button
                type="button"
                className="cinema-music-sub-btn"
                onClick={onOpenSoundSettings}
                title="Audio Settings"
              >
                <EqualizerIcon size={15} />
              </button>
              <button
                type="button"
                className="cinema-music-hide-btn"
                onClick={toggleMusicBar}
                title="Hide music bar (M)"
              >
                <EyeOffIcon size={15} />
              </button>
            </div>
          </div>
        )}

        {(isOverlayHidden || !showMusicBar) && (
          <div className={`cinema-restore-dock ${showMusicBar ? 'above-music' : ''}`}>
            {!showMusicBar && (
              <button
                type="button"
                className="cinema-floating-restore-music-pill"
                onClick={toggleMusicBar}
                title="Show music bar (M)"
              >
                <MusicIcon
                  size={15}
                  color={isPlayingSong ? 'var(--accent-primary)' : 'currentColor'}
                />
                <span className="pill-title">
                  {currentSong ? currentSong.title : 'Music Player'}
                </span>
                <span className="pill-hint">(M)</span>
              </button>
            )}

            {isOverlayHidden && (
              <button
                type="button"
                className="cinema-floating-restore-pill"
                onClick={toggleTimerVisibility}
                title="Restore timer (H)"
              >
                <EyeIcon size={15} />
                <span>Show Timer (H)</span>
              </button>
            )}
          </div>
        )}

        {isSongPickerOpen && (
          <div className="cinematic-song-picker-overlay" onClick={() => setIsSongPickerOpen(false)}>
            <div className="cinematic-song-picker-card" onClick={(e) => e.stopPropagation()}>
              <div className="picker-card-header">
                <div className="picker-header-title">
                  <MusicIcon size={16} color="var(--accent-primary)" />
                  <h4>Library ({songs.length})</h4>
                </div>
                <button
                  type="button"
                  className="picker-close-btn"
                  onClick={() => setIsSongPickerOpen(false)}
                >
                  <CloseIcon size={14} />
                </button>
              </div>

              <div className="picker-search-bar">
                <SearchIcon size={15} />
                <input
                  type="text"
                  placeholder="Search tracks..."
                  value={songSearchQuery}
                  onChange={(e) => setSongSearchQuery(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="picker-song-list">
                {filteredSongs.length === 0 ? (
                  <div className="picker-empty-state">
                    {songs.length === 0
                      ? 'No songs loaded in Library yet.'
                      : 'No tracks matched your search.'}
                  </div>
                ) : (
                  filteredSongs.map((song) => {
                    const originalIdx = songs.findIndex((s) => s.id === song.id)
                    const isSelected = currentSong?.id === song.id
                    return (
                      <div
                        key={song.id}
                        className={`picker-song-row ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          if (onSelectSongIndex) {
                            onSelectSongIndex(originalIdx)
                          }
                          setIsSongPickerOpen(false)
                        }}
                      >
                        <div className="row-indicator">
                          {isSelected && isPlayingSong ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
                        </div>
                        <div className="row-info">
                          <span className="row-title">{song.title}</span>
                          <span className="row-artist">{song.artist}</span>
                        </div>
                        <span className="row-duration">{song.sizeFormatted}</span>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
