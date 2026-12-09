import { useEffect, useRef } from 'react'
import { audioEngine } from '../audioEngine'
import {
  getPendingMutations,
  loadSyncConfig
} from '../storage/idbStore'
import { useMusicStore } from '../store/useMusicStore'
import { useStudyStore } from '../store/useStudyStore'
import { useUIStore } from '../store/useUIStore'
import {
  DEFAULT_AMBIENT_PREFERENCES,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_STREAK_SETTINGS,
  DEFAULT_SWITCH_PERSONA_CONFIG,
  DEFAULT_TIMER_PREFERENCES,
  applyLayout,
  applyTheme,
  findThemeById
} from '../themes'
import type {
  GoalItem,
  MindMapData,
  NoteItem,
  PlantedTree,
  SongPlayRecord,
  StudySession,
  Subject,
  SyncTombstone,
  TaskItem,
  ThemeConfig,
  ThemeId,
  UserActivityLog
} from '../types'
import {
  normalizeSyncCollection,
  reconcileTasksWithSessions,
  tombstoneKey
} from '../utils/syncMerge'

/**
 * Owns the app's persistence lifecycle: initial load from the Tauri data
 * file, localStorage mirrors, and debounced save back to disk.
 */
export function useStudyPersistence() {
  const isDataLoadedRef = useRef(false)

  const activeTab = useUIStore((state) => state.activeTab)
  const isLyricsOpen = useUIStore((state) => state.isLyricsOpen)

  const customThemes = useStudyStore((state) => state.customThemes)
  const layoutSettings = useStudyStore((state) => state.layoutSettings)
  const currentTheme = useStudyStore((state) => state.currentTheme)
  const focusMinutes = useStudyStore((state) => state.focusMinutes)
  const dailyGoalHours = useStudyStore((state) => state.dailyGoalHours)
  const subjects = useStudyStore((state) => state.subjects)
  const selectedSubjectId = useStudyStore((state) => state.selectedSubjectId)
  const sessions = useStudyStore((state) => state.sessions)
  const plantedTrees = useStudyStore((state) => state.plantedTrees)
  const tasks = useStudyStore((state) => state.tasks)
  const goals = useStudyStore((state) => state.goals)
  const timerPreferences = useStudyStore((state) => state.timerPreferences)
  const ambientPreferences = useStudyStore(
    (state) => state.ambientPreferences
  )
  const switchPersonaConfig = useStudyStore(
    (state) => state.switchPersonaConfig
  )
  const streakSettings = useStudyStore((state) => state.streakSettings)
  const mindMaps = useStudyStore((state) => state.mindMaps)
  const notes = useStudyStore((state) => state.notes)
  const songPlayRecords = useStudyStore((state) => state.songPlayRecords)
  const activityLogs = useStudyStore((state) => state.activityLogs)
  const tombstones = useStudyStore((state) => state.tombstones)
  const settingsUpdatedAt = useStudyStore((state) => state.settingsUpdatedAt)
  const userProfile = useStudyStore((state) => state.userProfile)

  const currentFolder = useMusicStore((state) => state.currentFolder)
  const favorites = useMusicStore((state) => state.favorites)
  const volume = useMusicStore((state) => state.volume)
  const loopMode = useMusicStore((state) => state.loopMode)
  const playbackRate = useMusicStore((state) => state.playbackRate)
  const preservesPitch = useMusicStore((state) => state.preservesPitch)
  const audioSettingsRev = useMusicStore((state) => state.audioSettingsRev)

  // Apply theme and mirror it to localStorage.
  useEffect(() => {
    applyTheme(currentTheme, customThemes)
    try {
      localStorage.setItem('study_theme', currentTheme)
      localStorage.setItem('switch_custom_themes', JSON.stringify(customThemes))
    } catch {
      // Ignore storage errors
    }
  }, [currentTheme, customThemes])

  // Apply workspace layout and mirror it to localStorage.
  useEffect(() => {
    applyLayout(layoutSettings)
    try {
      localStorage.setItem(
        'switch_layout_settings',
        JSON.stringify(layoutSettings)
      )
    } catch {
      // Ignore storage errors
    }
  }, [layoutSettings])

  useEffect(() => {
    try {
      localStorage.setItem('study_active_tab', activeTab)
    } catch {
      // Ignore storage errors
    }
  }, [activeTab])

  useEffect(() => {
    try {
      localStorage.setItem('study_subjects', JSON.stringify(subjects))
    } catch {
      // Ignore storage errors
    }
  }, [subjects])

  useEffect(() => {
    try {
      localStorage.setItem('study_selected_subject_id', selectedSubjectId)
    } catch {
      // Ignore storage errors
    }
  }, [selectedSubjectId])

  useEffect(() => {
    try {
      localStorage.setItem('study_sessions', JSON.stringify(sessions))
    } catch {
      // Ignore storage errors
    }
  }, [sessions])

  useEffect(() => {
    try {
      localStorage.setItem('study_trees', JSON.stringify(plantedTrees))
    } catch {
      // Ignore storage errors
    }
  }, [plantedTrees])

  useEffect(() => {
    try {
      localStorage.setItem(
        'study_music_favorites',
        JSON.stringify(Array.from(favorites))
      )
    } catch {
      // Ignore storage errors
    }
  }, [favorites])

  useEffect(() => {
    try {
      localStorage.setItem('study_focus_minutes', String(focusMinutes))
    } catch {
      // Ignore storage errors
    }
  }, [focusMinutes])

  useEffect(() => {
    try {
      localStorage.setItem('study_daily_goal', String(dailyGoalHours))
    } catch {
      // Ignore storage errors
    }
  }, [dailyGoalHours])

  // Load all study data, volume, loop settings and profile from disk.
  useEffect(() => {
    const loadAllUserData = async () => {
      let resolvedFolder = ''
      try {
        resolvedFolder = localStorage.getItem('study_music_folder') || ''
      } catch {
        resolvedFolder = ''
      }

      try {
        if (window.api && window.api.getStudyData) {
          const studyData = await window.api.getStudyData()
          if (studyData) {
            if (
              typeof studyData.volume === 'number' &&
              !isNaN(studyData.volume)
            ) {
              useMusicStore.getState().setVolume(studyData.volume)
              audioEngine.setMasterVolume(studyData.volume)
            }

            // Loop mode defaults to 'all' on opening the app.
            useMusicStore.getState().setLoopMode('all')

            if (
              typeof studyData.currentFolder === 'string' &&
              studyData.currentFolder.trim()
            ) {
              resolvedFolder = studyData.currentFolder.trim()
            }

            if (Array.isArray(studyData.customThemes)) {
              useStudyStore
                .getState()
                .setCustomThemes(
                  normalizeSyncCollection<ThemeConfig>(
                    'customTheme',
                    studyData.customThemes
                  )
                )
            }
            if (
              studyData.layoutSettings &&
              typeof studyData.layoutSettings === 'object'
            ) {
              useStudyStore.getState().setLayoutSettings({
                ...DEFAULT_LAYOUT_SETTINGS,
                ...studyData.layoutSettings
              })
            }
            if (
              studyData.timerPreferences &&
              typeof studyData.timerPreferences === 'object'
            ) {
              useStudyStore.getState().setTimerPreferences({
                ...DEFAULT_TIMER_PREFERENCES,
                ...studyData.timerPreferences
              })
            }
            if (
              studyData.ambientPreferences &&
              typeof studyData.ambientPreferences === 'object'
            ) {
              useStudyStore.getState().setAmbientPreferences({
                ...DEFAULT_AMBIENT_PREFERENCES,
                ...studyData.ambientPreferences,
                channels: {
                  ...DEFAULT_AMBIENT_PREFERENCES.channels,
                  ...(studyData.ambientPreferences.channels || {})
                }
              })
            }
            if (
              studyData.switchPersonaConfig &&
              typeof studyData.switchPersonaConfig === 'object'
            ) {
              useStudyStore.getState().setSwitchPersonaConfig({
                ...DEFAULT_SWITCH_PERSONA_CONFIG,
                ...studyData.switchPersonaConfig
              })
            }
            if (
              studyData.streakSettings &&
              typeof studyData.streakSettings === 'object'
            ) {
              useStudyStore.getState().setStreakSettings({
                ...DEFAULT_STREAK_SETTINGS,
                ...studyData.streakSettings
              })
            }

            if (
              Array.isArray(studyData.subjects) &&
              studyData.subjects.length > 0
            ) {
              useStudyStore
                .getState()
                .setSubjects(
                  normalizeSyncCollection<Subject>(
                    'subject',
                    studyData.subjects
                  )
                )
            }
            const loadedSessions = Array.isArray(studyData.sessions)
              ? normalizeSyncCollection<StudySession>(
                  'session',
                  studyData.sessions
                )
              : null
            if (loadedSessions) {
              useStudyStore.getState().setSessions(loadedSessions)
            }
            if (Array.isArray(studyData.plantedTrees)) {
              useStudyStore
                .getState()
                .setPlantedTrees(
                  normalizeSyncCollection<PlantedTree>(
                    'tree',
                    studyData.plantedTrees
                  )
                )
            }
            if (Array.isArray(studyData.tasks)) {
              const normalizedTasks = normalizeSyncCollection<TaskItem>(
                'task',
                studyData.tasks
              )
              useStudyStore
                .getState()
                .setTasks(
                  loadedSessions
                    ? reconcileTasksWithSessions(normalizedTasks, loadedSessions)
                    : normalizedTasks
                )
            }

            if (Array.isArray(studyData.goals)) {
              if (studyData.goals.length > 0) {
                useStudyStore
                  .getState()
                  .setGoals(
                    normalizeSyncCollection<GoalItem>('goal', studyData.goals)
                  )
              } else {
                try {
                  const legacyGoals = localStorage.getItem('study_goals_data')
                  if (legacyGoals) {
                    const parsedLegacy = JSON.parse(legacyGoals)
                    if (
                      Array.isArray(parsedLegacy) &&
                      parsedLegacy.length > 0
                    ) {
                      useStudyStore
                        .getState()
                        .setGoals(
                          normalizeSyncCollection<GoalItem>(
                            'goal',
                            parsedLegacy
                          )
                        )
                    } else {
                      useStudyStore.getState().setGoals([])
                    }
                  }
                } catch {
                  useStudyStore.getState().setGoals([])
                }
              }
            }

            if (Array.isArray(studyData.mindMaps)) {
              useStudyStore
                .getState()
                .setMindMaps(
                  normalizeSyncCollection<MindMapData>(
                    'mindmap',
                    studyData.mindMaps
                  )
                )
            }
            if (Array.isArray(studyData.notes)) {
              useStudyStore
                .getState()
                .setNotes(
                  normalizeSyncCollection<NoteItem>('note', studyData.notes)
                )
            }
            if (Array.isArray(studyData.songPlayRecords)) {
              useStudyStore
                .getState()
                .setSongPlayRecords(
                  normalizeSyncCollection<SongPlayRecord>(
                    'songPlay',
                    studyData.songPlayRecords
                  )
                )
            }
            if (Array.isArray(studyData.activityLogs)) {
              useStudyStore
                .getState()
                .setActivityLogs(
                  normalizeSyncCollection<UserActivityLog>(
                    'activity',
                    studyData.activityLogs
                  )
                )
            }

            if (Array.isArray(studyData.tombstones)) {
              const tombMap: Record<string, SyncTombstone> = {}
              for (const t of studyData.tombstones) {
                if (t && t.kind && t.id && typeof t.deletedAt === 'number') {
                  tombMap[tombstoneKey(t.kind, t.id)] = t
                }
              }
              useStudyStore.getState().setTombstones(tombMap)
            } else if (
              studyData.tombstones &&
              typeof studyData.tombstones === 'object'
            ) {
              useStudyStore
                .getState()
                .setTombstones(
                  studyData.tombstones as Record<string, SyncTombstone>
                )
            }

            if (
              typeof studyData.settingsUpdatedAt === 'number' &&
              Number.isFinite(studyData.settingsUpdatedAt)
            ) {
              useStudyStore
                .getState()
                .setSettingsUpdatedAt(studyData.settingsUpdatedAt)
            }

            if (studyData.currentTheme) {
              const restoredCustom: ThemeConfig[] = Array.isArray(
                studyData.customThemes
              )
                ? studyData.customThemes
                : useStudyStore.getState().customThemes
              const matched = findThemeById(
                studyData.currentTheme as ThemeId,
                restoredCustom
              )
              useStudyStore.getState().setCurrentTheme(matched.id)
            }

            if (typeof studyData.focusMinutes === 'number') {
              useStudyStore.getState().setFocusMinutes(studyData.focusMinutes)
            }
            if (typeof studyData.dailyGoalHours === 'number') {
              useStudyStore
                .getState()
                .setDailyGoalHours(studyData.dailyGoalHours)
            }

            if (studyData.audioSettings) {
              audioEngine.applySnapshot(studyData.audioSettings)
              if (typeof studyData.audioSettings.playbackRate === 'number') {
                useMusicStore
                  .getState()
                  .setPlaybackRate(studyData.audioSettings.playbackRate)
              }
              if (
                typeof studyData.audioSettings.preservesPitch === 'boolean'
              ) {
                useMusicStore
                  .getState()
                  .setPreservesPitch(studyData.audioSettings.preservesPitch)
              }
            }

            if (
              studyData.userProfile &&
              studyData.userProfile.humanName &&
              studyData.userProfile.hollowName
            ) {
              useStudyStore.getState().setUserProfile(studyData.userProfile)
            } else if (window.api.getUserProfile) {
              const profile = await window.api.getUserProfile()
              if (profile && profile.humanName && profile.hollowName) {
                useStudyStore.getState().setUserProfile(profile)
              } else {
                useUIStore.getState().setIsOnboardingOpen(true)
              }
            } else {
              useUIStore.getState().setIsOnboardingOpen(true)
            }
          } else {
            useMusicStore.getState().setLoopMode('all')
            if (window.api && window.api.getUserProfile) {
              const profile = await window.api.getUserProfile()
              if (profile && profile.humanName && profile.hollowName) {
                useStudyStore.getState().setUserProfile(profile)
              } else {
                useUIStore.getState().setIsOnboardingOpen(true)
              }
            } else {
              useUIStore.getState().setIsOnboardingOpen(true)
            }
          }
        }

        if (!resolvedFolder && window.api?.getDefaultFolder) {
          resolvedFolder = await window.api.getDefaultFolder()
        }
      } catch (err) {
        console.error('Failed to load study data:', err)
      } finally {
        const [loadedSyncCfg, pending] = await Promise.all([
          loadSyncConfig(),
          getPendingMutations()
        ])
        useStudyStore.getState().setSyncConfig(loadedSyncCfg)
        useStudyStore.getState().setPendingSyncCount(pending.length)
        if (useStudyStore.getState().settingsUpdatedAt === 0) {
          useStudyStore.getState().setSettingsUpdatedAt(Date.now())
        }

        if (resolvedFolder) {
          useMusicStore.getState().setCurrentFolder(resolvedFolder)
          try {
            localStorage.setItem('study_music_folder', resolvedFolder)
          } catch {
            // Ignore storage errors
          }
        } else {
          useMusicStore.getState().setIsLoadingSongs(false)
        }
        isDataLoadedRef.current = true
        useStudyStore.getState().setIsDataHydrated(true)
      }
    }

    void loadAllUserData()
  }, [])

  // Debounced mirror to localStorage and the Tauri study-data file.
  useEffect(() => {
    if (!isDataLoadedRef.current) return

    const persistTimeout = setTimeout(() => {
      try {
        localStorage.setItem('study_tasks', JSON.stringify(tasks))
        localStorage.setItem('study_goals_data', JSON.stringify(goals))
        localStorage.setItem('study_mindmaps', JSON.stringify(mindMaps))
        localStorage.setItem('study_notes', JSON.stringify(notes))
        localStorage.setItem(
          'study_song_play_records',
          JSON.stringify(songPlayRecords)
        )
        localStorage.setItem(
          'study_activity_logs',
          JSON.stringify(activityLogs)
        )
        localStorage.setItem('music_lyrics_open', String(isLyricsOpen))
        localStorage.setItem(
          'switch_timer_preferences',
          JSON.stringify(timerPreferences)
        )
        localStorage.setItem(
          'switch_ambient_preferences',
          JSON.stringify(ambientPreferences)
        )
        localStorage.setItem(
          'switch_persona_config',
          JSON.stringify(switchPersonaConfig)
        )
        localStorage.setItem(
          'switch_streak_settings',
          JSON.stringify(streakSettings)
        )
        localStorage.setItem('switch_tombstones', JSON.stringify(tombstones))
        localStorage.setItem(
          'switch_settings_updated_at',
          String(settingsUpdatedAt)
        )
        if (currentFolder) {
          localStorage.setItem('study_music_folder', currentFolder)
        }
      } catch {
        // Ignore storage errors
      }

      if (window.api && window.api.saveStudyData) {
        const payload = {
          volume,
          loopMode,
          currentFolder,
          subjects,
          sessions,
          plantedTrees,
          tasks,
          goals,
          mindMaps,
          notes,
          songPlayRecords,
          activityLogs,
          tombstones: Object.values(tombstones),
          settingsUpdatedAt,
          userProfile,
          currentTheme,
          customThemes,
          layoutSettings,
          timerPreferences,
          ambientPreferences,
          switchPersonaConfig,
          streakSettings,
          dailyGoalHours,
          focusMinutes,
          audioSettings: {
            bands: audioEngine.currentBands,
            preset: audioEngine.currentPreset,
            bassBoostDb: audioEngine.bassBoostDb,
            pan: audioEngine.pan,
            spatialEnabled: audioEngine.spatialEnabled,
            spatialIntensity: audioEngine.spatialIntensity,
            playbackRate,
            preservesPitch
          }
        }
        window.api
          .saveStudyData(payload)
          .catch((err) => console.error('Failed to save study data:', err))
      }
    }, 300)

    return () => clearTimeout(persistTimeout)
  }, [
    volume,
    loopMode,
    currentFolder,
    subjects,
    sessions,
    plantedTrees,
    tasks,
    goals,
    mindMaps,
    notes,
    songPlayRecords,
    activityLogs,
    tombstones,
    settingsUpdatedAt,
    isLyricsOpen,
    userProfile,
    currentTheme,
    customThemes,
    layoutSettings,
    timerPreferences,
    ambientPreferences,
    switchPersonaConfig,
    streakSettings,
    dailyGoalHours,
    focusMinutes,
    playbackRate,
    preservesPitch,
    audioSettingsRev
  ])
}
