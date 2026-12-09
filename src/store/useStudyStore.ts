import { create } from 'zustand'
import type {
  AmbientSoundPreferences,
  GoalItem,
  LayoutSettings,
  MindMapData,
  NoteItem,
  PlantedTree,
  SongPlayRecord,
  StreakSettings,
  StudySession,
  Subject,
  SwitchPersonaConfig,
  SyncChangeRecord,
  SyncClientConfig,
  SyncEntityKind,
  SyncMeta,
  SyncStatus,
  SyncTombstone,
  TaskItem,
  ThemeConfig,
  ThemeId,
  TimerPreferences,
  UserActivityLog
} from '../types'
import {
  DEFAULT_AMBIENT_PREFERENCES,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_STREAK_SETTINGS,
  DEFAULT_SWITCH_PERSONA_CONFIG,
  DEFAULT_TIMER_PREFERENCES
} from '../themes'
import {
  enqueuePendingMutations,
  readSyncConfigSync
} from '../storage/idbStore'
import {
  getOrCreateDeviceId,
  stampCollectionMutation,
  type LocalSyncSnapshot
} from '../utils/syncMerge'

export interface UserProfile {
  humanName: string
  hollowName: string
}

export interface LastCompletedPrompt {
  durationMinutes: number
  taskId?: string
  taskTitle?: string
  goalId?: string
}

type Setter<T> = (value: T | ((prev: T) => T)) => void

function resolveUpdate<T>(value: T | ((prev: T) => T), prev: T): T {
  return typeof value === 'function' ? (value as (prev: T) => T)(prev) : value
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key)
    if (!saved) return fallback
    const parsed = JSON.parse(saved)
    return parsed ?? fallback
  } catch {
    return fallback
  }
}

function readNumber(key: string, fallback: number): number {
  try {
    const saved = localStorage.getItem(key)
    if (!saved) return fallback
    const parsed = Number(saved)
    return Number.isFinite(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

function readString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback
  } catch {
    return fallback
  }
}

const DEFAULT_SUBJECTS: Subject[] = [
  {
    id: 'math',
    name: 'Mathematics',
    color: '#c6ff00',
    createdAt: 1700000000000,
    updatedAt: 1700000000000
  },
  {
    id: 'cs',
    name: 'Computer Science',
    color: '#38bdf8',
    createdAt: 1700000010000,
    updatedAt: 1700000010000
  },
  {
    id: 'lit',
    name: 'Literature & Writing',
    color: '#ff782d',
    createdAt: 1700000020000,
    updatedAt: 1700000020000
  },
  {
    id: 'lang',
    name: 'Languages',
    color: '#10b981',
    createdAt: 1700000030000,
    updatedAt: 1700000030000
  },
  {
    id: 'science',
    name: 'Natural Sciences',
    color: '#f43f5e',
    createdAt: 1700000040000,
    updatedAt: 1700000040000
  }
]

function readSubjects(): Subject[] {
  const saved = readJson<Subject[] | null>('study_subjects', null)
  return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_SUBJECTS
}

const initialSubjects = readSubjects()

function readSelectedSubject(subjects: Subject[]): string {
  const saved = readString('study_selected_subject_id', '')
  if (saved && subjects.some((subject) => subject.id === saved)) {
    return saved
  }
  return subjects[0]?.id || 'math'
}

function readSessions(): StudySession[] {
  const saved = readJson<StudySession[] | null>('study_sessions', null)
  return Array.isArray(saved)
    ? saved.filter((session) => !session.id.startsWith('init-'))
    : []
}

function readTrees(): PlantedTree[] {
  const saved = readJson<PlantedTree[] | null>('study_trees', null)
  return Array.isArray(saved)
    ? saved.filter((tree) => !tree.id.startsWith('tree-init-'))
    : []
}

function queueMutationsIfNeeded(mutations: SyncChangeRecord[]) {
  if (mutations.length === 0) return
  void enqueuePendingMutations(mutations).then((count) => {
    useStudyStore.setState({ pendingSyncCount: count })
  })
}

function queueSettingsMutation(state: StudyState, updatedAt: number) {
  if (!state.isDataHydrated) return
  let favorites: string[] = []
  try {
    const raw = localStorage.getItem('study_music_favorites')
    const parsed = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) favorites = parsed
  } catch {
    favorites = []
  }

  queueMutationsIfNeeded([
    {
      kind: 'settings',
      id: 'workspace_settings',
      updatedAt,
      deletedAt: null,
      originDeviceId: getOrCreateDeviceId(),
      payload: {
        userProfile: state.userProfile,
        currentTheme: state.currentTheme,
        timerPreferences: state.timerPreferences,
        ambientPreferences: state.ambientPreferences,
        switchPersonaConfig: state.switchPersonaConfig,
        streakSettings: state.streakSettings,
        dailyGoalHours: state.dailyGoalHours,
        focusMinutes: state.focusMinutes,
        favorites,
        updatedAt,
        originDeviceId: getOrCreateDeviceId()
      }
    }
  ])
}

interface StudyState {
  customThemes: ThemeConfig[]
  layoutSettings: LayoutSettings
  currentTheme: ThemeId
  focusMinutes: number
  dailyGoalHours: number
  subjects: Subject[]
  selectedSubjectId: string
  sessions: StudySession[]
  plantedTrees: PlantedTree[]
  tasks: TaskItem[]
  goals: GoalItem[]
  timerPreferences: TimerPreferences
  ambientPreferences: AmbientSoundPreferences
  switchPersonaConfig: SwitchPersonaConfig
  streakSettings: StreakSettings
  activeTaskId: string
  activeGoalId: string
  lastCompletedPrompt: LastCompletedPrompt | null
  mindMaps: MindMapData[]
  notes: NoteItem[]
  songPlayRecords: SongPlayRecord[]
  activityLogs: UserActivityLog[]
  userProfile: UserProfile | null

  // Sync & tombstone metadata
  tombstones: Record<string, SyncTombstone>
  settingsUpdatedAt: number
  isDataHydrated: boolean
  syncConfig: SyncClientConfig
  syncStatus: SyncStatus
  pendingSyncCount: number
  lastSyncError: string | null

  setCustomThemes: Setter<ThemeConfig[]>
  setLayoutSettings: Setter<LayoutSettings>
  setCurrentTheme: Setter<ThemeId>
  setFocusMinutes: Setter<number>
  setDailyGoalHours: Setter<number>
  setSubjects: Setter<Subject[]>
  setSelectedSubjectId: Setter<string>
  setSessions: Setter<StudySession[]>
  setPlantedTrees: Setter<PlantedTree[]>
  setTasks: Setter<TaskItem[]>
  setGoals: Setter<GoalItem[]>
  setTimerPreferences: Setter<TimerPreferences>
  setAmbientPreferences: Setter<AmbientSoundPreferences>
  setSwitchPersonaConfig: Setter<SwitchPersonaConfig>
  setStreakSettings: Setter<StreakSettings>
  setActiveTaskId: Setter<string>
  setActiveGoalId: Setter<string>
  setLastCompletedPrompt: Setter<LastCompletedPrompt | null>
  setMindMaps: Setter<MindMapData[]>
  setNotes: Setter<NoteItem[]>
  setSongPlayRecords: Setter<SongPlayRecord[]>
  setActivityLogs: Setter<UserActivityLog[]>
  setUserProfile: Setter<UserProfile | null>

  setTombstones: (tombstones: Record<string, SyncTombstone>) => void
  setSettingsUpdatedAt: (ts: number) => void
  setIsDataHydrated: (hydrated: boolean) => void
  setSyncConfig: Setter<SyncClientConfig>
  setSyncStatus: (status: SyncStatus) => void
  setPendingSyncCount: (count: number) => void
  setLastSyncError: (error: string | null) => void
  applyRemoteSyncSnapshot: (snapshot: LocalSyncSnapshot) => void
}

function updateStampedCollection<K extends keyof StudyState, T extends SyncMeta>(
  set: (fn: (state: StudyState) => Partial<StudyState>) => void,
  field: K,
  kind: SyncEntityKind,
  value: T[] | ((prev: T[]) => T[])
) {
  set((state) => {
    const prev = state[field] as unknown as T[]
    const next = resolveUpdate(value, prev)
    if (!state.isDataHydrated) {
      return { [field]: next } as unknown as Partial<StudyState>
    }
    const stamped = stampCollectionMutation(
      kind,
      prev,
      next,
      state.tombstones
    )
    queueMutationsIfNeeded(stamped.mutations)
    return {
      [field]: stamped.items,
      tombstones: stamped.tombstones
    } as unknown as Partial<StudyState>
  })
}

export const useStudyStore = create<StudyState>((set) => ({
  customThemes: readJson<ThemeConfig[]>('switch_custom_themes', []),
  layoutSettings: {
    ...DEFAULT_LAYOUT_SETTINGS,
    ...readJson<Partial<LayoutSettings>>('switch_layout_settings', {})
  },
  currentTheme: readString('study_theme', 'obsidian') as ThemeId,
  focusMinutes: readNumber('study_focus_minutes', 25),
  dailyGoalHours: readNumber('study_daily_goal', 3),
  subjects: initialSubjects,
  selectedSubjectId: readSelectedSubject(initialSubjects),
  sessions: readSessions(),
  plantedTrees: readTrees(),
  tasks: readJson<TaskItem[]>('study_tasks', []),
  goals: readJson<GoalItem[]>('study_goals_data', []),
  timerPreferences: {
    ...DEFAULT_TIMER_PREFERENCES,
    ...readJson<Partial<TimerPreferences>>('switch_timer_preferences', {})
  },
  ambientPreferences: {
    ...DEFAULT_AMBIENT_PREFERENCES,
    ...readJson<Partial<AmbientSoundPreferences>>(
      'switch_ambient_preferences',
      {}
    ),
    channels: {
      ...DEFAULT_AMBIENT_PREFERENCES.channels,
      ...readJson<Partial<AmbientSoundPreferences>>(
        'switch_ambient_preferences',
        {}
      ).channels
    }
  },
  switchPersonaConfig: {
    ...DEFAULT_SWITCH_PERSONA_CONFIG,
    ...readJson<Partial<SwitchPersonaConfig>>('switch_persona_config', {})
  },
  streakSettings: {
    ...DEFAULT_STREAK_SETTINGS,
    ...readJson<Partial<StreakSettings>>('switch_streak_settings', {})
  },
  activeTaskId: '',
  activeGoalId: '',
  lastCompletedPrompt: null,
  mindMaps: readJson<MindMapData[]>('study_mindmaps', []),
  notes: readJson<NoteItem[]>('study_notes', []),
  songPlayRecords: readJson<SongPlayRecord[]>('study_song_play_records', []),
  activityLogs: readJson<UserActivityLog[]>('study_activity_logs', []),
  userProfile: null,

  tombstones: readJson<Record<string, SyncTombstone>>('switch_tombstones', {}),
  settingsUpdatedAt: readNumber('switch_settings_updated_at', 0),
  isDataHydrated: false,
  syncConfig: readSyncConfigSync(),
  syncStatus: 'idle',
  pendingSyncCount: 0,
  lastSyncError: null,

  setCustomThemes: (value) =>
    updateStampedCollection(set, 'customThemes', 'customTheme', value),
  setLayoutSettings: (value) =>
    set((state) => ({
      layoutSettings: resolveUpdate(value, state.layoutSettings)
    })),
  setCurrentTheme: (value) =>
    set((state) => {
      const next = resolveUpdate(value, state.currentTheme)
      if (!state.isDataHydrated) return { currentTheme: next }
      const now = Date.now()
      const nextState = { ...state, currentTheme: next, settingsUpdatedAt: now }
      queueSettingsMutation(nextState, now)
      return { currentTheme: next, settingsUpdatedAt: now }
    }),
  setFocusMinutes: (value) =>
    set((state) => {
      const next = resolveUpdate(value, state.focusMinutes)
      if (!state.isDataHydrated) return { focusMinutes: next }
      const now = Date.now()
      const nextState = { ...state, focusMinutes: next, settingsUpdatedAt: now }
      queueSettingsMutation(nextState, now)
      return { focusMinutes: next, settingsUpdatedAt: now }
    }),
  setDailyGoalHours: (value) =>
    set((state) => {
      const next = resolveUpdate(value, state.dailyGoalHours)
      if (!state.isDataHydrated) return { dailyGoalHours: next }
      const now = Date.now()
      const nextState = { ...state, dailyGoalHours: next, settingsUpdatedAt: now }
      queueSettingsMutation(nextState, now)
      return { dailyGoalHours: next, settingsUpdatedAt: now }
    }),
  setSubjects: (value) =>
    updateStampedCollection(set, 'subjects', 'subject', value),
  setSelectedSubjectId: (value) =>
    set((state) => ({
      selectedSubjectId: resolveUpdate(value, state.selectedSubjectId)
    })),
  setSessions: (value) =>
    updateStampedCollection(set, 'sessions', 'session', value),
  setPlantedTrees: (value) =>
    updateStampedCollection(set, 'plantedTrees', 'tree', value),
  setTasks: (value) => updateStampedCollection(set, 'tasks', 'task', value),
  setGoals: (value) => updateStampedCollection(set, 'goals', 'goal', value),
  setTimerPreferences: (value) =>
    set((state) => {
      const next = resolveUpdate(value, state.timerPreferences)
      if (!state.isDataHydrated) return { timerPreferences: next }
      const now = Date.now()
      const nextState = { ...state, timerPreferences: next, settingsUpdatedAt: now }
      queueSettingsMutation(nextState, now)
      return { timerPreferences: next, settingsUpdatedAt: now }
    }),
  setAmbientPreferences: (value) =>
    set((state) => {
      const next = resolveUpdate(value, state.ambientPreferences)
      if (!state.isDataHydrated) return { ambientPreferences: next }
      const now = Date.now()
      const nextState = { ...state, ambientPreferences: next, settingsUpdatedAt: now }
      queueSettingsMutation(nextState, now)
      return { ambientPreferences: next, settingsUpdatedAt: now }
    }),
  setSwitchPersonaConfig: (value) =>
    set((state) => {
      const next = resolveUpdate(value, state.switchPersonaConfig)
      if (!state.isDataHydrated) return { switchPersonaConfig: next }
      const now = Date.now()
      const nextState = { ...state, switchPersonaConfig: next, settingsUpdatedAt: now }
      queueSettingsMutation(nextState, now)
      return { switchPersonaConfig: next, settingsUpdatedAt: now }
    }),
  setStreakSettings: (value) =>
    set((state) => {
      const next = resolveUpdate(value, state.streakSettings)
      if (!state.isDataHydrated) return { streakSettings: next }
      const now = Date.now()
      const nextState = { ...state, streakSettings: next, settingsUpdatedAt: now }
      queueSettingsMutation(nextState, now)
      return { streakSettings: next, settingsUpdatedAt: now }
    }),
  setActiveTaskId: (value) =>
    set((state) => ({
      activeTaskId: resolveUpdate(value, state.activeTaskId)
    })),
  setActiveGoalId: (value) =>
    set((state) => ({
      activeGoalId: resolveUpdate(value, state.activeGoalId)
    })),
  setLastCompletedPrompt: (value) =>
    set((state) => ({
      lastCompletedPrompt: resolveUpdate(value, state.lastCompletedPrompt)
    })),
  setMindMaps: (value) =>
    updateStampedCollection(set, 'mindMaps', 'mindmap', value),
  setNotes: (value) => updateStampedCollection(set, 'notes', 'note', value),
  setSongPlayRecords: (value) =>
    updateStampedCollection(set, 'songPlayRecords', 'songPlay', value),
  setActivityLogs: (value) =>
    updateStampedCollection(set, 'activityLogs', 'activity', value),
  setUserProfile: (value) =>
    set((state) => {
      const next = resolveUpdate(value, state.userProfile)
      if (!state.isDataHydrated) return { userProfile: next }
      const now = Date.now()
      const nextState = { ...state, userProfile: next, settingsUpdatedAt: now }
      queueSettingsMutation(nextState, now)
      return { userProfile: next, settingsUpdatedAt: now }
    }),

  setTombstones: (tombstones) => set({ tombstones }),
  setSettingsUpdatedAt: (settingsUpdatedAt) => set({ settingsUpdatedAt }),
  setIsDataHydrated: (isDataHydrated) => set({ isDataHydrated }),
  setSyncConfig: (value) =>
    set((state) => ({
      syncConfig: resolveUpdate(value, state.syncConfig)
    })),
  setSyncStatus: (syncStatus) => set({ syncStatus }),
  setPendingSyncCount: (pendingSyncCount) => set({ pendingSyncCount }),
  setLastSyncError: (lastSyncError) => set({ lastSyncError }),

  applyRemoteSyncSnapshot: (snapshot) =>
    set((state) => ({
      subjects: snapshot.subjects,
      selectedSubjectId:
        snapshot.subjects.some((s) => s.id === state.selectedSubjectId)
          ? state.selectedSubjectId
          : snapshot.subjects[0]?.id || state.selectedSubjectId,
      sessions: snapshot.sessions,
      plantedTrees: snapshot.plantedTrees,
      tasks: snapshot.tasks,
      goals: snapshot.goals,
      mindMaps: snapshot.mindMaps,
      notes: snapshot.notes,
      activityLogs: snapshot.activityLogs,
      songPlayRecords: snapshot.songPlayRecords,
      customThemes: snapshot.customThemes,
      tombstones: snapshot.tombstones,
      userProfile: snapshot.settings.userProfile ?? state.userProfile,
      currentTheme: snapshot.settings.currentTheme ?? state.currentTheme,
      timerPreferences: snapshot.settings.timerPreferences ?? state.timerPreferences,
      ambientPreferences: snapshot.settings.ambientPreferences ?? state.ambientPreferences,
      switchPersonaConfig:
        snapshot.settings.switchPersonaConfig ?? state.switchPersonaConfig,
      streakSettings: snapshot.settings.streakSettings ?? state.streakSettings,
      dailyGoalHours: snapshot.settings.dailyGoalHours ?? state.dailyGoalHours,
      focusMinutes: snapshot.settings.focusMinutes ?? state.focusMinutes,
      settingsUpdatedAt: snapshot.settings.updatedAt ?? state.settingsUpdatedAt
    }))
}))
