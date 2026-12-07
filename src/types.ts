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

export interface Subject {
  id: string
  name: string
  color: string
  createdAt: number
}

export interface StudySession {
  id: string
  subjectId: string
  subjectName: string
  subjectColor: string
  durationMinutes: number
  mode: 'pomodoro' | 'stopwatch' | 'timer'
  timestamp: number
  treeType?: string
  taskId?: string
  taskTitle?: string
  goalId?: string
  persona?: 'human' | 'hollow'
}

export type TreeSpecies =
  | 'sakura'
  | 'pine'
  | 'oak'
  | 'bonsai'
  | 'willow'
  | 'maple'
  | 'cedar'
  | 'spirit'

export interface PlantedTree {
  id: string
  species: TreeSpecies
  subjectId: string
  subjectName: string
  subjectColor: string
  durationMinutes: number
  plantedAt: number
  growthStage: 1 | 2 | 3 | 4 // 1=seedling, 2=sprout, 3=young, 4=fully grown
  status?: 'alive' | 'withered'
}

export type BuiltinThemeId =
  | 'obsidian'
  | 'amber'
  | 'monochrome'
  | 'matcha'
  | 'nord'
  | 'academia'
  | 'gothicVoid'
  | 'gothicAbyss'
  | 'gothicEclipse'
  | 'vampiricNeon'
  | 'matrix'
  | 'cyberpunk'
  | 'synthwave'

export type ThemeId = BuiltinThemeId | (string & {})

export interface ThemeConfig {
  id: ThemeId
  name: string
  category: 'dark' | 'light'
  isCustom?: boolean
  bgPrimary: string
  bgSurface: string
  bgCard: string
  bgCardContrast: string
  textPrimary: string
  textSecondary: string
  textContrast: string
  accent: string
  accentMuted: string
  accentGlow: string
  border: string
}

export interface LayoutSettings {
  sidebarPosition: 'left' | 'right'
  sidebarStyle: 'full' | 'compact'
  density: 'comfortable' | 'compact'
  cornerStyle: 'sharp' | 'balanced' | 'rounded'
  fontScale: 'sm' | 'md' | 'lg'
  centerContentWidth: 'standard' | 'wide' | 'full'
  showBottomPlayer: boolean
}

export interface TimerPreferences {
  autoStartBreaks: boolean
  autoStartNextFocus: boolean
  enableDesktopNotifications: boolean
  shortBreakMinutes: number
  longBreakMinutes: number
  strictFocusMode?: boolean
}

export type AmbientChannelId = 'brown' | 'pink' | 'rain' | 'fireplace' | 'binaural'

export interface AmbientSoundPreferences {
  masterVolume: number
  channels: Record<AmbientChannelId, { enabled: boolean; volume: number }>
}

export interface SwitchPersonaConfig {
  hollowThemeId: ThemeId | ''
  hollowFocusMinutes: number | null
  hollowOpenCinema: boolean
  hollowEqPreset: string
}

export interface StreakSettings {
  restDays: number[] // 0=Sunday .. 6=Saturday
  weeklyGoalHours?: number
}

export interface VideoStreamProbe {
  isFragmentedMp4: boolean
  mimeCodec: string
  fileSize: number
}

export type AppTab =
  | 'dashboard'
  | 'pomodoro'
  | 'stopwatch'
  | 'timer'
  | 'forest'
  | 'tasks'
  | 'goals'
  | 'mindmaps'
  | 'analytics'
  | 'music'
  | 'namida'
  | 'videoplay'
  | 'remix'
  | 'cinematic'
  | 'calculator'
  | 'ai'

export type MusicSearchSource = 'all' | 'itunes' | 'archive' | 'youtube'
export type MusicSearchProvider = Exclude<MusicSearchSource, 'all'>

export interface OnlineMusicTrack {
  id: string
  title: string
  artist: string
  album?: string
  durationSec: number
  artworkUrl?: string
  audioStreamUrl: string
  source: 'itunes' | 'archive' | 'youtube' | 'open'
  genre?: string
  isFullTrack?: boolean
  /** YouTube watch URL (also used for "Open on YouTube"). */
  videoUrl?: string
  channel?: string
  viewCount?: number
}

/** Hand-off from Discover to the Video Play tab. */
export interface VideoPlayRequest {
  key: number
  track: OnlineMusicTrack
}

export interface OfflineMediaItem {
  id: string
  name: string
  type: 'song' | 'video'
  blob: Blob
  size: number
  sizeFormatted: string
  addedAt: number
  artist?: string
  title?: string
}

export interface VideoItem {
  path: string
  url: string
  name: string
  sizeFormatted?: string
}

export interface AudioSettingsSnapshot {
  bands: [number, number, number, number, number]
  preset: string
  bassBoostDb: number
  pan: number
  spatialEnabled: boolean
  spatialIntensity: number
  playbackRate: number
  preservesPitch: boolean
}

export interface GoalMilestone {
  id: string
  title: string
  completed: boolean
}

export interface GoalItem {
  id: string
  title: string
  description?: string
  category: 'short-term' | 'long-term' | 'daily' | 'habit' | 'academic' | 'career'
  targetDate?: string // Format: YYYY-MM-DD
  progress: number // 0 to 100
  completed: boolean
  priority: 'urgent' | 'high' | 'medium' | 'low'
  subjectId?: string
  milestones?: GoalMilestone[]
  createdAt: number
  completedAt?: number
  color?: string
}

export interface TaskItem {
  id: string
  title: string
  description?: string
  completed: boolean
  priority: 'low' | 'medium' | 'high'
  subjectId?: string
  date: string // Format: YYYY-MM-DD
  startTime?: string // Format: HH:mm (e.g. "09:00")
  endTime?: string // Format: HH:mm (e.g. "10:30")
  createdAt: number
  completedAt?: number
  loggedMinutes?: number
}

export interface MindMapNode {
  id: string
  text: string
  notes?: string
  color?: string
  x: number
  y: number
  parentId?: string | null
  subjectId?: string
}

export interface MindMapData {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  nodes: MindMapNode[]
}

export interface SongPlayRecord {
  songId: string
  title: string
  artist: string
  playCount: number
  totalListenSeconds: number
  lastPlayed: number
}

export interface UserActivityLog {
  id: string
  type: 'study' | 'music' | 'task' | 'tree' | 'mindmap'
  title: string
  details?: string
  timestamp: number
}

export interface LyricsLine {
  time: number // in seconds
  text: string
}

export interface SongLyrics {
  songId: string
  title: string
  artist: string
  plainLyrics?: string
  syncedLyrics?: LyricsLine[]
  source: 'auto' | 'manual-search' | 'upload' | 'pasted'
  lastUpdated: number
}

export interface RemixSegment {
  id: string
  name: string
  startSec: number
  endSec: number
}

export type RemixStylePresetId =
  'lofi' | 'nightcore' | 'slowed' | 'metal' | 'classic' | 'bass808' | 'arcade' | 'custom'

export interface RemixEffectOptions {
  speed: number // 0.5 to 2.0
  pitchCents: number // -1200 to +1200 cents
  bassBoostDb: number // -12 to +18 dB
  midDb: number // -12 to +12 dB
  trebleDb: number // -12 to +15 dB
  reverbIntensity: number // 0 to 1
  distortionDrive: number // 0 to 1
  lowpassFreq: number // 500 to 20000 Hz
}

export interface WorkspaceBackupPayload {
  exportVersion: number
  app: string
  exportedAt: string
  data: {
    userProfile?: { humanName: string; hollowName: string } | null
    currentFolder?: string
    currentTheme?: ThemeId
    customThemes?: ThemeConfig[]
    layoutSettings?: LayoutSettings
    timerPreferences?: TimerPreferences
    ambientPreferences?: AmbientSoundPreferences
    switchPersonaConfig?: SwitchPersonaConfig
    streakSettings?: StreakSettings
    focusMinutes?: number
    dailyGoalHours?: number
    subjects?: Subject[]
    sessions?: StudySession[]
    plantedTrees?: PlantedTree[]
    tasks?: TaskItem[]
    goals?: GoalItem[]
    mindMaps?: MindMapData[]
    songPlayRecords?: SongPlayRecord[]
    activityLogs?: UserActivityLog[]
    favorites?: string[]
    volume?: number
    loopMode?: 'none' | 'all' | 'one'
    audioSettings?: AudioSettingsSnapshot
  }
}
