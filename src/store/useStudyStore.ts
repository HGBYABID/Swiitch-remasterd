import { create } from 'zustand'
import type {
  AmbientSoundPreferences,
  GoalItem,
  LayoutSettings,
  MindMapData,
  PlantedTree,
  SongPlayRecord,
  StreakSettings,
  StudySession,
  Subject,
  SwitchPersonaConfig,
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
    createdAt: 1700000000000
  },
  {
    id: 'cs',
    name: 'Computer Science',
    color: '#38bdf8',
    createdAt: 1700000010000
  },
  {
    id: 'lit',
    name: 'Literature & Writing',
    color: '#ff782d',
    createdAt: 1700000020000
  },
  {
    id: 'lang',
    name: 'Languages',
    color: '#10b981',
    createdAt: 1700000030000
  },
  {
    id: 'science',
    name: 'Natural Sciences',
    color: '#f43f5e',
    createdAt: 1700000040000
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
  songPlayRecords: SongPlayRecord[]
  activityLogs: UserActivityLog[]
  userProfile: UserProfile | null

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
  setSongPlayRecords: Setter<SongPlayRecord[]>
  setActivityLogs: Setter<UserActivityLog[]>
  setUserProfile: Setter<UserProfile | null>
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
  songPlayRecords: readJson<SongPlayRecord[]>('study_song_play_records', []),
  activityLogs: readJson<UserActivityLog[]>('study_activity_logs', []),
  userProfile: null,

  setCustomThemes: (value) =>
    set((state) => ({
      customThemes: resolveUpdate(value, state.customThemes)
    })),
  setLayoutSettings: (value) =>
    set((state) => ({
      layoutSettings: resolveUpdate(value, state.layoutSettings)
    })),
  setCurrentTheme: (value) =>
    set((state) => ({
      currentTheme: resolveUpdate(value, state.currentTheme)
    })),
  setFocusMinutes: (value) =>
    set((state) => ({
      focusMinutes: resolveUpdate(value, state.focusMinutes)
    })),
  setDailyGoalHours: (value) =>
    set((state) => ({
      dailyGoalHours: resolveUpdate(value, state.dailyGoalHours)
    })),
  setSubjects: (value) =>
    set((state) => ({ subjects: resolveUpdate(value, state.subjects) })),
  setSelectedSubjectId: (value) =>
    set((state) => ({
      selectedSubjectId: resolveUpdate(value, state.selectedSubjectId)
    })),
  setSessions: (value) =>
    set((state) => ({ sessions: resolveUpdate(value, state.sessions) })),
  setPlantedTrees: (value) =>
    set((state) => ({
      plantedTrees: resolveUpdate(value, state.plantedTrees)
    })),
  setTasks: (value) =>
    set((state) => ({ tasks: resolveUpdate(value, state.tasks) })),
  setGoals: (value) =>
    set((state) => ({ goals: resolveUpdate(value, state.goals) })),
  setTimerPreferences: (value) =>
    set((state) => ({
      timerPreferences: resolveUpdate(value, state.timerPreferences)
    })),
  setAmbientPreferences: (value) =>
    set((state) => ({
      ambientPreferences: resolveUpdate(value, state.ambientPreferences)
    })),
  setSwitchPersonaConfig: (value) =>
    set((state) => ({
      switchPersonaConfig: resolveUpdate(value, state.switchPersonaConfig)
    })),
  setStreakSettings: (value) =>
    set((state) => ({
      streakSettings: resolveUpdate(value, state.streakSettings)
    })),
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
    set((state) => ({ mindMaps: resolveUpdate(value, state.mindMaps) })),
  setSongPlayRecords: (value) =>
    set((state) => ({
      songPlayRecords: resolveUpdate(value, state.songPlayRecords)
    })),
  setActivityLogs: (value) =>
    set((state) => ({
      activityLogs: resolveUpdate(value, state.activityLogs)
    })),
  setUserProfile: (value) =>
    set((state) => ({
      userProfile: resolveUpdate(value, state.userProfile)
    }))
}))
