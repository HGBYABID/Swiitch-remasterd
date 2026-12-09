import { audioEngine } from '../audioEngine'
import { useMusicStore } from '../store/useMusicStore'
import { useStudyStore } from '../store/useStudyStore'
import { useUIStore } from '../store/useUIStore'
import {
  DEFAULT_AMBIENT_PREFERENCES,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_STREAK_SETTINGS,
  DEFAULT_SWITCH_PERSONA_CONFIG,
  DEFAULT_TIMER_PREFERENCES
} from '../themes'
import type { WorkspaceBackupPayload } from '../types'

interface WorkspaceBackupOptions {
  onVolumeChange: (volume: number) => void
}

/** Export and import of the full workspace backup payload. */
export function useWorkspaceBackup({ onVolumeChange }: WorkspaceBackupOptions) {
  const handleExportBackup = async () => {
    const study = useStudyStore.getState()
    const music = useMusicStore.getState()

    const payload: WorkspaceBackupPayload = {
      exportVersion: 1,
      app: 'Switch',
      exportedAt: new Date().toISOString(),
      data: {
        userProfile: study.userProfile,
        currentFolder: music.currentFolder,
        currentTheme: study.currentTheme,
        customThemes: study.customThemes,
        layoutSettings: study.layoutSettings,
        timerPreferences: study.timerPreferences,
        ambientPreferences: study.ambientPreferences,
        switchPersonaConfig: study.switchPersonaConfig,
        streakSettings: study.streakSettings,
        focusMinutes: study.focusMinutes,
        dailyGoalHours: study.dailyGoalHours,
        subjects: study.subjects,
        sessions: study.sessions,
        plantedTrees: study.plantedTrees,
        tasks: study.tasks,
        goals: study.goals,
        mindMaps: study.mindMaps,
        notes: study.notes,
        songPlayRecords: study.songPlayRecords,
        activityLogs: study.activityLogs,
        tombstones: Object.values(study.tombstones),
        settingsUpdatedAt: study.settingsUpdatedAt,
        favorites: Array.from(music.favorites),
        volume: music.volume,
        loopMode: music.loopMode,
        audioSettings: {
          bands: audioEngine.currentBands,
          preset: audioEngine.currentPreset,
          bassBoostDb: audioEngine.bassBoostDb,
          pan: audioEngine.pan,
          spatialEnabled: audioEngine.spatialEnabled,
          spatialIntensity: audioEngine.spatialIntensity,
          playbackRate: music.playbackRate,
          preservesPitch: music.preservesPitch
        }
      }
    }

    const json = JSON.stringify(payload, null, 2)
    const defaultName = `switch_backup_${new Date()
      .toISOString()
      .slice(0, 10)}.json`
    if (window.api?.saveTextFile) {
      const savedPath = await window.api.saveTextFile(defaultName, json)
      if (savedPath) {
        useUIStore
          .getState()
          .showNotice(`Backup saved to ${savedPath}`, 'success')
      }
      return
    }

    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = defaultName
    a.click()
    URL.revokeObjectURL(url)
    useUIStore.getState().showNotice('Workspace backup downloaded.', 'success')
  }

  const handleImportBackup = (
    backup: WorkspaceBackupPayload,
    mode: 'replace' | 'merge'
  ) => {
    const d = backup.data
    const study = useStudyStore.getState()
    const music = useMusicStore.getState()

    const mergeById = <T extends { id: string; updatedAt?: number }>(
      current: T[],
      incoming?: T[]
    ): T[] => {
      if (!Array.isArray(incoming)) return current
      if (mode === 'replace') return incoming
      const map = new Map<string, T>()
      for (const item of current) {
        map.set(item.id, item)
      }
      for (const item of incoming) {
        if (!item || !item.id) continue
        const existing = map.get(item.id)
        if (!existing || (item.updatedAt || 0) > (existing.updatedAt || 0)) {
          map.set(item.id, item)
        }
      }
      return Array.from(map.values())
    }

    if (Array.isArray(d.subjects) && d.subjects.length > 0) {
      study.setSubjects((prev) => mergeById(prev, d.subjects))
    }
    if (Array.isArray(d.sessions)) {
      study.setSessions((prev) => mergeById(prev, d.sessions))
    }
    if (Array.isArray(d.plantedTrees)) {
      study.setPlantedTrees((prev) => mergeById(prev, d.plantedTrees))
    }
    if (Array.isArray(d.tasks)) {
      study.setTasks((prev) => mergeById(prev, d.tasks))
    }
    if (Array.isArray(d.goals)) {
      study.setGoals((prev) => mergeById(prev, d.goals))
    }
    if (Array.isArray(d.mindMaps)) {
      study.setMindMaps((prev) => mergeById(prev, d.mindMaps))
    }
    if (Array.isArray(d.notes)) {
      study.setNotes((prev) => mergeById(prev, d.notes))
    }
    if (Array.isArray(d.customThemes)) {
      study.setCustomThemes((prev) => mergeById(prev, d.customThemes))
    }
    if (Array.isArray(d.activityLogs)) {
      study.setActivityLogs((prev) =>
        mergeById(prev, d.activityLogs).slice(0, 100)
      )
    }
    if (Array.isArray(d.songPlayRecords)) {
      study.setSongPlayRecords((prev) => {
        if (mode === 'replace') return d.songPlayRecords!
        const existing = new Set(prev.map((record) => record.songId))
        return [
          ...prev,
          ...d.songPlayRecords!.filter(
            (record) => record && !existing.has(record.songId)
          )
        ]
      })
    }
    if (Array.isArray(d.favorites)) {
      music.setFavorites(
        mode === 'replace'
          ? new Set(d.favorites)
          : new Set([...Array.from(music.favorites), ...d.favorites])
      )
    }

    if (mode === 'replace') {
      if (d.userProfile?.humanName && d.userProfile?.hollowName) {
        study.setUserProfile(d.userProfile)
        void window.api?.saveUserProfile?.(d.userProfile)
      }
      if (typeof d.currentFolder === 'string' && d.currentFolder.trim()) {
        music.setCurrentFolder(d.currentFolder.trim())
      }
      if (d.currentTheme) study.setCurrentTheme(d.currentTheme)
      if (d.layoutSettings) {
        study.setLayoutSettings({
          ...DEFAULT_LAYOUT_SETTINGS,
          ...d.layoutSettings
        })
      }
      if (d.timerPreferences) {
        study.setTimerPreferences({
          ...DEFAULT_TIMER_PREFERENCES,
          ...d.timerPreferences
        })
      }
      if (d.ambientPreferences) {
        study.setAmbientPreferences({
          ...DEFAULT_AMBIENT_PREFERENCES,
          ...d.ambientPreferences,
          channels: {
            ...DEFAULT_AMBIENT_PREFERENCES.channels,
            ...(d.ambientPreferences.channels || {})
          }
        })
      }
      if (d.switchPersonaConfig) {
        study.setSwitchPersonaConfig({
          ...DEFAULT_SWITCH_PERSONA_CONFIG,
          ...d.switchPersonaConfig
        })
      }
      if (d.streakSettings) {
        study.setStreakSettings({
          ...DEFAULT_STREAK_SETTINGS,
          ...d.streakSettings
        })
      }
      if (typeof d.focusMinutes === 'number') {
        study.setFocusMinutes(d.focusMinutes)
      }
      if (typeof d.dailyGoalHours === 'number') {
        study.setDailyGoalHours(d.dailyGoalHours)
      }
      if (typeof d.volume === 'number') onVolumeChange(d.volume)
      if (d.audioSettings) {
        audioEngine.applySnapshot(d.audioSettings)
        if (typeof d.audioSettings.playbackRate === 'number') {
          music.setPlaybackRate(d.audioSettings.playbackRate)
        }
        if (typeof d.audioSettings.preservesPitch === 'boolean') {
          music.setPreservesPitch(d.audioSettings.preservesPitch)
        }
      }
    }

    useUIStore
      .getState()
      .showNotice(
        mode === 'replace'
          ? 'Workspace restored from backup.'
          : 'Backup merged into your workspace.',
        'success'
      )
  }

  return { handleExportBackup, handleImportBackup }
}
