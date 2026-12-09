import type { WorkspaceBackupPayload } from '../types'

/**
 * Runtime validation and sanitization for workspace backups.
 *
 * `JSON.parse` returns `any`; importing that straight into React state lets a
 * malicious or corrupted file inject wrong types, huge arrays, control
 * characters, or prototype-pollution keys. Every imported backup must pass
 * this module before it reaches application state.
 */

type UnknownRecord = Record<string, unknown>

const MAX_TOTAL_NODES = 250_000
const MAX_DEPTH = 12
const MAX_ARRAY_ITEMS = 20_000
const MAX_STRING_LENGTH = 50_000
const MAX_ID_LENGTH = 200
// Song IDs are base64-encoded absolute file paths, so they can be much longer
// than ordinary entity IDs. Linux PATH_MAX alone expands to ~5.5k characters.
const MAX_SONG_ID_LENGTH = 8_192
const BLOCKED_KEYS = new Set(['__proto__', 'prototype', 'constructor'])

const ARRAY_LIMITS: Record<string, number> = {
  customThemes: 500,
  subjects: 500,
  sessions: 20_000,
  plantedTrees: 20_000,
  tasks: 10_000,
  goals: 5_000,
  mindMaps: 1_000,
  notes: 2_000,
  songPlayRecords: 5_000,
  activityLogs: 500,
  favorites: 10_000,
  tombstones: 20_000
}

export type BackupValidationResult =
  | { ok: true; payload: WorkspaceBackupPayload }
  | { ok: false; error: string }

class BackupValidationError extends Error {}

function isPlainObject(value: unknown): value is UnknownRecord {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  )
}

function sanitizeString(value: string, maxLength = MAX_STRING_LENGTH): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .slice(0, maxLength)
}

function sanitizeValue(
  value: unknown,
  depth: number,
  counter: { nodes: number },
  arrayLimit = MAX_ARRAY_ITEMS
): unknown {
  counter.nodes += 1
  if (counter.nodes > MAX_TOTAL_NODES) {
    throw new BackupValidationError('Backup file contains too much data.')
  }
  if (depth > MAX_DEPTH) {
    throw new BackupValidationError('Backup file is nested too deeply.')
  }

  if (value === null) return null
  if (typeof value === 'string') return sanitizeString(value)
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) return 0
    return value
  }
  if (Array.isArray(value)) {
    const limit = Math.min(value.length, arrayLimit)
    const result: unknown[] = []
    for (let index = 0; index < limit; index += 1) {
      const sanitized = sanitizeValue(value[index], depth + 1, counter)
      if (sanitized !== undefined) result.push(sanitized)
    }
    return result
  }
  if (isPlainObject(value)) {
    const result: UnknownRecord = {}
    for (const [key, child] of Object.entries(value)) {
      if (BLOCKED_KEYS.has(key)) continue
      const sanitized = sanitizeValue(child, depth + 1, counter)
      if (sanitized !== undefined) {
        Object.defineProperty(result, key, {
          value: sanitized,
          enumerable: true,
          configurable: true,
          writable: true
        })
      }
    }
    return result
  }
  // Functions, symbols, undefined and exotic objects are dropped.
  return undefined
}

function asRecord(value: unknown): UnknownRecord | null {
  return isPlainObject(value) ? value : null
}

function readString(
  record: UnknownRecord,
  key: string,
  maxLength = 2_000,
  required = false
): string | undefined {
  const value = record[key]
  if (value === undefined) {
    if (required) throw new BackupValidationError(`Missing required text field "${key}".`)
    return undefined
  }
  if (typeof value !== 'string') {
    throw new BackupValidationError(`Field "${key}" must be text.`)
  }
  return sanitizeString(value, maxLength)
}

function readBoolean(
  record: UnknownRecord,
  key: string,
  required = false
): boolean | undefined {
  const value = record[key]
  if (value === undefined) {
    if (required) throw new BackupValidationError(`Missing required field "${key}".`)
    return undefined
  }
  if (typeof value !== 'boolean') {
    throw new BackupValidationError(`Field "${key}" must be true or false.`)
  }
  return value
}

function readNumber(
  record: UnknownRecord,
  key: string,
  options: { required?: boolean; min?: number; max?: number } = {}
): number | undefined {
  const value = record[key]
  if (value === undefined) {
    if (options.required) throw new BackupValidationError(`Missing required number "${key}".`)
    return undefined
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new BackupValidationError(`Field "${key}" must be a number.`)
  }
  const min = options.min ?? -Number.MAX_SAFE_INTEGER
  const max = options.max ?? Number.MAX_SAFE_INTEGER
  if (value < min || value > max) {
    throw new BackupValidationError(`Field "${key}" is outside the allowed range.`)
  }
  return value
}

function readEnum<T extends string>(
  record: UnknownRecord,
  key: string,
  allowed: readonly T[],
  required = false
): T | undefined {
  const value = record[key]
  if (value === undefined) {
    if (required) throw new BackupValidationError(`Missing required field "${key}".`)
    return undefined
  }
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new BackupValidationError(`Field "${key}" has an unsupported value.`)
  }
  return value as T
}

function requireRecord(value: unknown, label: string): UnknownRecord {
  const record = asRecord(value)
  if (!record) throw new BackupValidationError(`${label} must be an object.`)
  return record
}

function requireArray(value: unknown, label: string, limit: number): unknown[] {
  if (!Array.isArray(value)) {
    throw new BackupValidationError(`${label} must be a list.`)
  }
  if (value.length > limit) {
    throw new BackupValidationError(`${label} contains too many entries.`)
  }
  return value
}

function requireId(record: UnknownRecord, maxLength = MAX_ID_LENGTH): string {
  const id = readString(record, 'id', maxLength, true)
  if (!id) throw new BackupValidationError('An entry is missing its ID.')
  return id
}

function validateSubjects(items: unknown[]): UnknownRecord[] {
  return items.map((item, index) => {
    const record = requireRecord(item, `Subject ${index + 1}`)
    requireId(record)
    readString(record, 'name', 200, true)
    readString(record, 'color', 64, true)
    readNumber(record, 'createdAt', { required: true, min: 0, max: 1e15 })
    return record
  })
}

function validateSessions(items: unknown[]): UnknownRecord[] {
  const modes = ['pomodoro', 'stopwatch', 'timer'] as const
  const personas = ['human', 'hollow'] as const
  return items.map((item, index) => {
    const record = requireRecord(item, `Session ${index + 1}`)
    requireId(record)
    readString(record, 'subjectId', MAX_ID_LENGTH, true)
    readString(record, 'subjectName', 200, true)
    readString(record, 'subjectColor', 64, true)
    readNumber(record, 'durationMinutes', { required: true, min: 0, max: 1e7 })
    readEnum(record, 'mode', modes, true)
    readNumber(record, 'timestamp', { required: true, min: 0, max: 1e15 })
    readEnum(record, 'persona', personas)
    readString(record, 'taskId', MAX_ID_LENGTH)
    readString(record, 'taskTitle', 500)
    readString(record, 'goalId', MAX_ID_LENGTH)
    readString(record, 'treeType', 100)
    return record
  })
}

function validateTrees(items: unknown[]): UnknownRecord[] {
  const species = ['sakura', 'pine', 'oak', 'bonsai', 'willow', 'maple', 'cedar', 'spirit'] as const
  const statuses = ['alive', 'withered'] as const
  return items.map((item, index) => {
    const record = requireRecord(item, `Tree ${index + 1}`)
    requireId(record)
    readEnum(record, 'species', species, true)
    readString(record, 'subjectId', MAX_ID_LENGTH, true)
    readString(record, 'subjectName', 200, true)
    readString(record, 'subjectColor', 64, true)
    readNumber(record, 'durationMinutes', { required: true, min: 0, max: 1e7 })
    readNumber(record, 'plantedAt', { required: true, min: 0, max: 1e15 })
    readNumber(record, 'growthStage', { required: true, min: 1, max: 4 })
    readEnum(record, 'status', statuses)
    return record
  })
}

function validateTasks(items: unknown[]): UnknownRecord[] {
  const priorities = ['low', 'medium', 'high'] as const
  return items.map((item, index) => {
    const record = requireRecord(item, `Task ${index + 1}`)
    requireId(record)
    readString(record, 'title', 500, true)
    readBoolean(record, 'completed', true)
    readEnum(record, 'priority', priorities, true)
    readString(record, 'date', 32, true)
    readNumber(record, 'createdAt', { required: true, min: 0, max: 1e15 })
    readString(record, 'description', 5_000)
    readString(record, 'subjectId', MAX_ID_LENGTH)
    readString(record, 'startTime', 16)
    readString(record, 'endTime', 16)
    readNumber(record, 'completedAt', { min: 0, max: 1e15 })
    readNumber(record, 'loggedMinutes', { min: 0, max: 1e7 })
    readNumber(record, 'targetCount', { min: 1, max: 1e6 })
    readNumber(record, 'currentCount', { min: 0, max: 1e6 })
    readString(record, 'countUnit', 40)
    return record
  })
}

function validateGoals(items: unknown[]): UnknownRecord[] {
  const categories = ['short-term', 'long-term', 'daily', 'habit', 'academic', 'career'] as const
  const priorities = ['urgent', 'high', 'medium', 'low'] as const
  return items.map((item, index) => {
    const record = requireRecord(item, `Goal ${index + 1}`)
    requireId(record)
    readString(record, 'title', 500, true)
    readEnum(record, 'category', categories, true)
    readNumber(record, 'progress', { required: true, min: 0, max: 100 })
    readBoolean(record, 'completed', true)
    readEnum(record, 'priority', priorities, true)
    readNumber(record, 'createdAt', { required: true, min: 0, max: 1e15 })
    readString(record, 'description', 5_000)
    readString(record, 'targetDate', 32)
    readString(record, 'subjectId', MAX_ID_LENGTH)
    readNumber(record, 'completedAt', { min: 0, max: 1e15 })
    readString(record, 'color', 64)
    if (record.milestones !== undefined) {
      const milestones = requireArray(record.milestones, 'Goal milestones', 200)
      record.milestones = milestones.map((milestone, milestoneIndex) => {
        const entry = requireRecord(milestone, `Milestone ${milestoneIndex + 1}`)
        requireId(entry)
        readString(entry, 'title', 500, true)
        readBoolean(entry, 'completed', true)
        return entry
      })
    }
    return record
  })
}

function validateMindMaps(items: unknown[]): UnknownRecord[] {
  return items.map((item, index) => {
    const record = requireRecord(item, `Mind map ${index + 1}`)
    requireId(record)
    readString(record, 'title', 500, true)
    readNumber(record, 'createdAt', { required: true, min: 0, max: 1e15 })
    readNumber(record, 'updatedAt', { required: true, min: 0, max: 1e15 })
    const nodes = requireArray(record.nodes, 'Mind map nodes', 5_000)
    record.nodes = nodes.map((node, nodeIndex) => {
      const entry = requireRecord(node, `Mind map node ${nodeIndex + 1}`)
      requireId(entry)
      readString(entry, 'text', 2_000, true)
      readNumber(entry, 'x', { required: true, min: -1e7, max: 1e7 })
      readNumber(entry, 'y', { required: true, min: -1e7, max: 1e7 })
      readString(entry, 'notes', 10_000)
      readString(entry, 'color', 64)
      readString(entry, 'parentId', MAX_ID_LENGTH)
      readString(entry, 'subjectId', MAX_ID_LENGTH)
      return entry
    })
    return record
  })
}

function validateSongPlayRecords(items: unknown[]): UnknownRecord[] {
  const sources = ['itunes', 'archive', 'youtube', 'open', 'local'] as const
  return items.map((item, index) => {
    const record = requireRecord(item, `Play record ${index + 1}`)
    readString(record, 'songId', MAX_SONG_ID_LENGTH, true)
    readString(record, 'title', 500, true)
    readString(record, 'artist', 500, true)
    readNumber(record, 'playCount', { required: true, min: 0, max: 1e9 })
    readNumber(record, 'totalListenSeconds', { required: true, min: 0, max: 1e15 })
    readNumber(record, 'lastPlayed', { required: true, min: 0, max: 1e15 })
    readString(record, 'genre', 120)
    readEnum(record, 'source', sources)
    return record
  })
}

function validateNotes(items: unknown[]): UnknownRecord[] {
  return items.map((item, index) => {
    const record = requireRecord(item, `Note ${index + 1}`)
    requireId(record)
    readString(record, 'title', 500, true)
    record.body = readString(record, 'body', 50_000) ?? ''
    const tags = record.tags === undefined ? [] : requireArray(record.tags, 'Note tags', 50)
    record.tags = tags.map((tag) => {
      if (typeof tag !== 'string') {
        throw new BackupValidationError('Note tags must be text.')
      }
      return sanitizeString(tag, 100)
    })
    readBoolean(record, 'pinned')
    readNumber(record, 'createdAt', { required: true, min: 0, max: 1e15 })
    readNumber(record, 'updatedAt', { min: 0, max: 1e15 })
    return record
  })
}

function validateActivityLogs(items: unknown[]): UnknownRecord[] {
  const types = ['study', 'music', 'task', 'tree', 'mindmap'] as const
  return items.map((item, index) => {
    const record = requireRecord(item, `Activity ${index + 1}`)
    requireId(record)
    readEnum(record, 'type', types, true)
    readString(record, 'title', 500, true)
    readNumber(record, 'timestamp', { required: true, min: 0, max: 1e15 })
    readString(record, 'details', 5_000)
    return record
  })
}

function validateThemes(items: unknown[]): UnknownRecord[] {
  const colorKeys = [
    'bgPrimary',
    'bgSurface',
    'bgCard',
    'bgCardContrast',
    'textPrimary',
    'textSecondary',
    'textContrast',
    'accent',
    'accentMuted',
    'accentGlow',
    'border'
  ]
  return items.map((item, index) => {
    const record = requireRecord(item, `Theme ${index + 1}`)
    requireId(record)
    readString(record, 'name', 200, true)
    readEnum(record, 'category', ['dark', 'light'] as const, true)
    for (const key of colorKeys) readString(record, key, 64, true)
    return record
  })
}

function validateFavorites(items: unknown[]): string[] {
  return items.map((item) => {
    if (typeof item !== 'string' || item.length > 500) {
      throw new BackupValidationError('Favorites must be a list of track IDs.')
    }
    return sanitizeString(item, 500)
  })
}

function validateLayout(record: UnknownRecord) {
  readEnum(record, 'sidebarPosition', ['left', 'right'] as const)
  readEnum(record, 'sidebarStyle', ['full', 'compact'] as const)
  readEnum(record, 'density', ['comfortable', 'compact'] as const)
  readEnum(record, 'cornerStyle', ['sharp', 'balanced', 'rounded'] as const)
  readEnum(record, 'fontScale', ['sm', 'md', 'lg'] as const)
  readEnum(record, 'centerContentWidth', ['standard', 'wide', 'full'] as const)
  readBoolean(record, 'showBottomPlayer')
}

function validateTimerPreferences(record: UnknownRecord) {
  readBoolean(record, 'autoStartBreaks')
  readBoolean(record, 'autoStartNextFocus')
  readBoolean(record, 'enableDesktopNotifications')
  readNumber(record, 'shortBreakMinutes', { min: 0, max: 600 })
  readNumber(record, 'longBreakMinutes', { min: 0, max: 1_440 })
  readBoolean(record, 'strictFocusMode')
}

function validateAmbientPreferences(record: UnknownRecord) {
  readNumber(record, 'masterVolume', { min: 0, max: 1 })
  const channels = requireRecord(record.channels, 'Ambient channels')
  for (const channel of ['brown', 'pink', 'rain', 'fireplace', 'binaural']) {
    if (channels[channel] === undefined) continue
    const entry = requireRecord(channels[channel], `Ambient channel "${channel}"`)
    readBoolean(entry, 'enabled', true)
    readNumber(entry, 'volume', { required: true, min: 0, max: 1 })
  }
}

function validatePersona(record: UnknownRecord) {
  readString(record, 'hollowThemeId', 200)
  if (record.hollowFocusMinutes !== null && record.hollowFocusMinutes !== undefined) {
    readNumber(record, 'hollowFocusMinutes', { min: 0, max: 1_440 })
  }
  readBoolean(record, 'hollowOpenCinema')
  readString(record, 'hollowEqPreset', 200)
}

function validateStreak(record: UnknownRecord) {
  if (record.restDays !== undefined) {
    const restDays = requireArray(record.restDays, 'Rest days', 7)
    for (const day of restDays) {
      if (typeof day !== 'number' || !Number.isInteger(day) || day < 0 || day > 6) {
        throw new BackupValidationError('Rest days must be numbers between 0 and 6.')
      }
    }
  }
  readNumber(record, 'weeklyGoalHours', { min: 0, max: 168 })
}

function validateAudioSettings(record: UnknownRecord) {
  const bands = requireArray(record.bands, 'Equalizer bands', 16)
  for (const band of bands) {
    if (typeof band !== 'number' || !Number.isFinite(band)) {
      throw new BackupValidationError('Equalizer bands must be numbers.')
    }
  }
  readString(record, 'preset', 100)
  readNumber(record, 'bassBoostDb', { min: -60, max: 60 })
  readNumber(record, 'pan', { min: -1, max: 1 })
  readBoolean(record, 'spatialEnabled')
  readNumber(record, 'spatialIntensity', { min: 0, max: 1 })
  readNumber(record, 'playbackRate', { min: 0.25, max: 4 })
  readBoolean(record, 'preservesPitch')
}

function validateTombstones(items: unknown[]): UnknownRecord[] {
  const kinds = [
    'subject',
    'session',
    'tree',
    'task',
    'goal',
    'mindmap',
    'note',
    'activity',
    'songPlay',
    'customTheme'
  ] as const
  return items.map((item, index) => {
    const record = requireRecord(item, `Tombstone ${index + 1}`)
    const kind = readEnum(record, 'kind', kinds, true)
    requireId(record, kind === 'songPlay' ? MAX_SONG_ID_LENGTH : MAX_ID_LENGTH)
    readNumber(record, 'deletedAt', { required: true, min: 0, max: 1e15 })
    readString(record, 'originDeviceId', MAX_ID_LENGTH)
    return record
  })
}

export function validateWorkspaceBackup(raw: unknown): BackupValidationResult {
  try {
    const sanitizedRoot = sanitizeValue(raw, 0, { nodes: 0 })
    const root = requireRecord(sanitizedRoot, 'Backup')
    if (root.app !== 'Switch') {
      return { ok: false, error: 'This file is not a Switch backup.' }
    }
    if (root.exportVersion !== 1) {
      return {
        ok: false,
        error: `Unsupported backup version. Expected version 1, got ${String(root.exportVersion)}.`
      }
    }
    readString(root, 'exportedAt', 64)

    const data = requireRecord(root.data, 'Backup data')

    const arrayFields = Object.keys(ARRAY_LIMITS) as Array<keyof typeof ARRAY_LIMITS>
    for (const field of arrayFields) {
      if (data[field] !== undefined && !Array.isArray(data[field])) {
        return { ok: false, error: `Backup field "${field}" has the wrong format.` }
      }
    }

    if (data.subjects !== undefined) {
      data.subjects = validateSubjects(requireArray(data.subjects, 'Subjects', ARRAY_LIMITS.subjects))
    }
    if (data.sessions !== undefined) {
      data.sessions = validateSessions(requireArray(data.sessions, 'Sessions', ARRAY_LIMITS.sessions))
    }
    if (data.plantedTrees !== undefined) {
      data.plantedTrees = validateTrees(
        requireArray(data.plantedTrees, 'Trees', ARRAY_LIMITS.plantedTrees)
      )
    }
    if (data.tasks !== undefined) {
      data.tasks = validateTasks(requireArray(data.tasks, 'Tasks', ARRAY_LIMITS.tasks))
    }
    if (data.goals !== undefined) {
      data.goals = validateGoals(requireArray(data.goals, 'Goals', ARRAY_LIMITS.goals))
    }
    if (data.mindMaps !== undefined) {
      data.mindMaps = validateMindMaps(
        requireArray(data.mindMaps, 'Mind maps', ARRAY_LIMITS.mindMaps)
      )
    }
    if (data.notes !== undefined) {
      data.notes = validateNotes(requireArray(data.notes, 'Notes', ARRAY_LIMITS.notes))
    }
    if (data.songPlayRecords !== undefined) {
      data.songPlayRecords = validateSongPlayRecords(
        requireArray(data.songPlayRecords, 'Play records', ARRAY_LIMITS.songPlayRecords)
      )
    }
    if (data.activityLogs !== undefined) {
      data.activityLogs = validateActivityLogs(
        requireArray(data.activityLogs, 'Activity logs', ARRAY_LIMITS.activityLogs)
      )
    }
    if (data.customThemes !== undefined) {
      data.customThemes = validateThemes(
        requireArray(data.customThemes, 'Custom themes', ARRAY_LIMITS.customThemes)
      )
    }
    if (data.favorites !== undefined) {
      data.favorites = validateFavorites(
        requireArray(data.favorites, 'Favorites', ARRAY_LIMITS.favorites)
      )
    }
    if (data.tombstones !== undefined) {
      data.tombstones = validateTombstones(
        requireArray(data.tombstones, 'Tombstones', ARRAY_LIMITS.tombstones)
      )
    }

    readString(data, 'currentFolder', 4_096)
    readString(data, 'currentTheme', 200)
    readNumber(data, 'focusMinutes', { min: 0, max: 1_440 })
    readNumber(data, 'dailyGoalHours', { min: 0, max: 24 })
    readNumber(data, 'settingsUpdatedAt', { min: 0, max: 1e15 })
    readNumber(data, 'volume', { min: 0, max: 1 })
    readEnum(data, 'loopMode', ['none', 'all', 'one'] as const)

    if (data.userProfile !== undefined && data.userProfile !== null) {
      const profile = requireRecord(data.userProfile, 'User profile')
      readString(profile, 'humanName', 200)
      readString(profile, 'hollowName', 200)
    }
    if (data.layoutSettings !== undefined) {
      validateLayout(requireRecord(data.layoutSettings, 'Layout settings'))
    }
    if (data.timerPreferences !== undefined) {
      validateTimerPreferences(requireRecord(data.timerPreferences, 'Timer preferences'))
    }
    if (data.ambientPreferences !== undefined) {
      validateAmbientPreferences(requireRecord(data.ambientPreferences, 'Ambient preferences'))
    }
    if (data.switchPersonaConfig !== undefined) {
      validatePersona(requireRecord(data.switchPersonaConfig, 'Persona settings'))
    }
    if (data.streakSettings !== undefined) {
      validateStreak(requireRecord(data.streakSettings, 'Streak settings'))
    }
    if (data.audioSettings !== undefined) {
      validateAudioSettings(requireRecord(data.audioSettings, 'Audio settings'))
    }

    return {
      ok: true,
      payload: {
        ...(root as unknown as WorkspaceBackupPayload),
        data: data as WorkspaceBackupPayload['data']
      }
    }
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof BackupValidationError
          ? error.message
          : 'Could not validate this backup file.'
    }
  }
}
