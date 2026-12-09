import type {
  GoalItem,
  GoalMilestone,
  MindMapData,
  NoteItem,
  PlantedTree,
  SongPlayRecord,
  StudySession,
  Subject,
  SyncChangeRecord,
  SyncEntityKind,
  SyncMeta,
  SyncTombstone,
  SyncedSettingsBundle,
  TaskItem,
  ThemeConfig,
  UserActivityLog
} from '../types'

const DEVICE_ID_KEY = 'switch_device_id'

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY)
    if (existing && existing.length >= 6) return existing
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `dev_${crypto.randomUUID()}`
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(DEVICE_ID_KEY, generated)
    return generated
  } catch {
    return `dev_ephemeral_${Date.now().toString(36)}`
  }
}

export function getItemSyncId(kind: SyncEntityKind, item: unknown): string {
  if (!item || typeof item !== 'object') return ''
  const rec = item as Record<string, unknown>
  if (kind === 'songPlay') {
    return typeof rec.songId === 'string' ? rec.songId : ''
  }
  return typeof rec.id === 'string' ? rec.id : ''
}

export function inferLegacyTimestamp(item: unknown, fallback: number): number {
  if (!item || typeof item !== 'object') return fallback
  const rec = item as Record<string, unknown>
  const candidates = [
    rec.updatedAt,
    rec.completedAt,
    rec.lastPlayed,
    rec.plantedAt,
    rec.timestamp,
    rec.createdAt
  ]
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return val
    }
  }
  return fallback
}

export function normalizeSyncItem<T extends SyncMeta>(
  kind: SyncEntityKind,
  item: T,
  fallbackTime = Date.now(),
  deviceId = getOrCreateDeviceId()
): T {
  const updatedAt =
    typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) && item.updatedAt > 0
      ? item.updatedAt
      : inferLegacyTimestamp(item, fallbackTime)
  const originDeviceId = item.originDeviceId || deviceId

  if (kind === 'goal') {
    const goal = item as unknown as GoalItem
    if (Array.isArray(goal.milestones)) {
      return {
        ...goal,
        updatedAt,
        originDeviceId,
        deletedAt: goal.deletedAt ?? null,
        milestones: goal.milestones.map((m) => ({
          ...m,
          updatedAt:
            typeof m.updatedAt === 'number' && Number.isFinite(m.updatedAt) && m.updatedAt > 0
              ? m.updatedAt
              : updatedAt,
          deletedAt: m.deletedAt ?? null,
          originDeviceId: m.originDeviceId || originDeviceId
        }))
      } as unknown as T
    }
  }

  return {
    ...item,
    updatedAt,
    originDeviceId,
    deletedAt: item.deletedAt ?? null
  }
}

export function normalizeSyncCollection<T extends SyncMeta>(
  kind: SyncEntityKind,
  items: T[],
  fallbackTime = Date.now(),
  deviceId = getOrCreateDeviceId()
): T[] {
  return items
    .filter((item) => !item.deletedAt)
    .map((item) => normalizeSyncItem(kind, item, fallbackTime, deviceId))
}

export function tombstoneKey(kind: SyncEntityKind, id: string): string {
  return `${kind}:${id}`
}

/**
 * Computes stamped nextItems, updated tombstones, and sync delta records
 * whenever a user-facing collection setter runs.
 */
export function stampCollectionMutation<T extends SyncMeta>(
  kind: SyncEntityKind,
  prevItems: T[],
  nextItems: T[],
  tombstones: Record<string, SyncTombstone>,
  now = Date.now(),
  deviceId = getOrCreateDeviceId()
): {
  items: T[]
  tombstones: Record<string, SyncTombstone>
  mutations: SyncChangeRecord[]
} {
  const prevById = new Map<string, T>()
  for (const prev of prevItems) {
    const id = getItemSyncId(kind, prev)
    if (id) prevById.set(id, prev)
  }

  const nextIds = new Set<string>()
  const nextTombstones = { ...tombstones }
  const mutations: SyncChangeRecord[] = []

  const stamped = nextItems.map((item) => {
    const id = getItemSyncId(kind, item)
    if (!id) return item
    nextIds.add(id)

    const prev = prevById.get(id)
    if (prev && prev === item && typeof item.updatedAt === 'number' && item.updatedAt > 0) {
      return item
    }

    let candidate = item
    if (kind === 'goal' && prev && prev !== item) {
      const prevGoal = prev as unknown as GoalItem
      const nextGoal = item as unknown as GoalItem
      if (Array.isArray(nextGoal.milestones)) {
        const prevMsMap = new Map(
          (prevGoal.milestones || []).map((m) => [m.id, m])
        )
        const stampedMs = nextGoal.milestones.map((m) => {
          const prevM = prevMsMap.get(m.id)
          if (prevM && prevM === m && typeof m.updatedAt === 'number' && m.updatedAt > 0) {
            return m
          }
          if (!prevM || prevM !== m) {
            return {
              ...m,
              updatedAt: now,
              deletedAt: null,
              originDeviceId: deviceId
            }
          }
          return m
        })
        candidate = { ...nextGoal, milestones: stampedMs } as unknown as T
      }
    }

    const updated: T =
      prev &&
      prev !== item &&
      candidate.updatedAt === prev.updatedAt
        ? {
            ...candidate,
            updatedAt: now,
            deletedAt: null,
            originDeviceId: deviceId
          }
        : normalizeSyncItem(kind, candidate, now, deviceId)

    delete nextTombstones[tombstoneKey(kind, id)]

    if (!prev || prev !== item) {
      mutations.push({
        kind,
        id,
        updatedAt: updated.updatedAt || now,
        deletedAt: null,
        originDeviceId: updated.originDeviceId || deviceId,
        payload: updated
      })
    }

    return updated
  })

  for (const [id] of prevById.entries()) {
    if (!nextIds.has(id)) {
      const tomb: SyncTombstone = {
        kind,
        id,
        deletedAt: now,
        originDeviceId: deviceId
      }
      nextTombstones[tombstoneKey(kind, id)] = tomb
      mutations.push({
        kind,
        id,
        updatedAt: now,
        deletedAt: now,
        originDeviceId: deviceId,
        payload: null
      })
    }
  }

  return {
    items: stamped,
    tombstones: nextTombstones,
    mutations
  }
}

export function mergeGoalMilestones(
  localMs: GoalMilestone[] = [],
  incomingMs: GoalMilestone[] = [],
  fallbackTime: number
): GoalMilestone[] {
  const byId = new Map<string, GoalMilestone>()
  for (const m of localMs) {
    byId.set(m.id, m)
  }
  for (const m of incomingMs) {
    const existing = byId.get(m.id)
    if (!existing) {
      byId.set(m.id, m)
    } else {
      const existingAt = existing.updatedAt ?? fallbackTime
      const incomingAt = m.updatedAt ?? fallbackTime
      if (incomingAt >= existingAt) {
        byId.set(m.id, m)
      }
    }
  }
  return Array.from(byId.values()).filter((m) => !m.deletedAt)
}

/**
 * Ensures TaskItem.loggedMinutes never shrinks when two devices log offline
 * sessions against the same task.
 */
export function reconcileTasksWithSessions(
  tasks: TaskItem[],
  sessions: StudySession[]
): TaskItem[] {
  const minutesByTask = new Map<string, number>()
  for (const session of sessions) {
    if (session.deletedAt || !session.taskId) continue
    minutesByTask.set(
      session.taskId,
      (minutesByTask.get(session.taskId) || 0) + (session.durationMinutes || 0)
    )
  }

  return tasks.map((task) => {
    const sessionSum = minutesByTask.get(task.id) || 0
    const current = task.loggedMinutes || 0
    if (sessionSum > current) {
      return { ...task, loggedMinutes: sessionSum }
    }
    return task
  })
}

export interface LocalSyncSnapshot {
  subjects: Subject[]
  sessions: StudySession[]
  plantedTrees: PlantedTree[]
  tasks: TaskItem[]
  goals: GoalItem[]
  mindMaps: MindMapData[]
  notes: NoteItem[]
  activityLogs: UserActivityLog[]
  songPlayRecords: SongPlayRecord[]
  customThemes: ThemeConfig[]
  tombstones: Record<string, SyncTombstone>
  settings: SyncedSettingsBundle
}

function mergeCollectionWithChanges<T extends SyncMeta>(
  kind: SyncEntityKind,
  localItems: T[],
  changes: SyncChangeRecord[],
  tombstones: Record<string, SyncTombstone>
): { items: T[]; tombstones: Record<string, SyncTombstone>; applied: boolean } {
  const relevant = changes.filter((c) => c.kind === kind)
  if (relevant.length === 0) {
    return { items: localItems, tombstones, applied: false }
  }

  const byId = new Map<string, T>()
  for (const item of localItems) {
    const id = getItemSyncId(kind, item)
    if (id) byId.set(id, item)
  }
  const nextTombstones = { ...tombstones }
  let applied = false

  for (const change of relevant) {
    const key = tombstoneKey(kind, change.id)
    const existing = byId.get(change.id)
    const existingTomb = nextTombstones[key]
    const existingAt = Math.max(
      existing?.updatedAt ?? 0,
      existingTomb?.deletedAt ?? 0
    )

    if (change.deletedAt && change.deletedAt >= existingAt) {
      if (existing) {
        byId.delete(change.id)
      }
      nextTombstones[key] = {
        kind,
        id: change.id,
        deletedAt: change.deletedAt,
        originDeviceId: change.originDeviceId
      }
      applied = true
      continue
    }

    if (!change.deletedAt && change.payload && typeof change.payload === 'object') {
      const incoming = normalizeSyncItem(
        kind,
        change.payload as T,
        change.updatedAt || Date.now(),
        change.originDeviceId || 'remote'
      )
      const incomingAt = incoming.updatedAt || change.updatedAt || 0

      // If we have an active tombstone strictly newer than incoming, keep deleted
      if (existingTomb && existingTomb.deletedAt > incomingAt) {
        continue
      }

      if (!existing || incomingAt > (existing.updatedAt || 0)) {
        if (kind === 'goal' && existing) {
          const localGoal = existing as unknown as GoalItem
          const remoteGoal = incoming as unknown as GoalItem
          const mergedMilestones = mergeGoalMilestones(
            localGoal.milestones,
            remoteGoal.milestones,
            incomingAt
          )
          const mergedGoal: GoalItem = {
            ...remoteGoal,
            milestones: mergedMilestones
          }
          byId.set(change.id, mergedGoal as unknown as T)
        } else if (kind === 'songPlay' && existing) {
          const localRec = existing as unknown as SongPlayRecord
          const remoteRec = incoming as unknown as SongPlayRecord
          const mergedRec: SongPlayRecord = {
            ...remoteRec,
            playCount: Math.max(localRec.playCount || 0, remoteRec.playCount || 0),
            totalListenSeconds: Math.max(
              localRec.totalListenSeconds || 0,
              remoteRec.totalListenSeconds || 0
            ),
            lastPlayed: Math.max(localRec.lastPlayed || 0, remoteRec.lastPlayed || 0)
          }
          byId.set(change.id, mergedRec as unknown as T)
        } else {
          byId.set(change.id, incoming)
        }
        delete nextTombstones[key]
        applied = true
      }
    }
  }

  // Keep deterministic newest-first ordering for sessions/trees/activities
  let items = Array.from(byId.values())
  if (kind === 'session') {
    items = items.sort(
      (a, b) =>
        ((b as unknown as StudySession).timestamp || 0) -
        ((a as unknown as StudySession).timestamp || 0)
    )
  } else if (kind === 'tree') {
    items = items.sort(
      (a, b) =>
        ((b as unknown as PlantedTree).plantedAt || 0) -
        ((a as unknown as PlantedTree).plantedAt || 0)
    )
  } else if (kind === 'activity') {
    items = items
      .sort(
        (a, b) =>
          ((b as unknown as UserActivityLog).timestamp || 0) -
          ((a as unknown as UserActivityLog).timestamp || 0)
      )
      .slice(0, 100)
  } else if (kind === 'note') {
    items = items.sort(
      (a, b) =>
        ((b as unknown as NoteItem).updatedAt || 0) -
        ((a as unknown as NoteItem).updatedAt || 0)
    )
  }

  return { items, tombstones: nextTombstones, applied }
}

/**
 * Applies remote sync changes onto the current local workspace snapshot.
 */
export function applyIncomingSyncChanges(
  snapshot: LocalSyncSnapshot,
  changes: SyncChangeRecord[]
): { snapshot: LocalSyncSnapshot; changed: boolean } {
  if (!changes.length) return { snapshot, changed: false }

  let tombstones = { ...snapshot.tombstones }
  let changed = false

  const subRes = mergeCollectionWithChanges('subject', snapshot.subjects, changes, tombstones)
  tombstones = subRes.tombstones
  changed = changed || subRes.applied

  const sessRes = mergeCollectionWithChanges('session', snapshot.sessions, changes, tombstones)
  tombstones = sessRes.tombstones
  changed = changed || sessRes.applied

  const treeRes = mergeCollectionWithChanges('tree', snapshot.plantedTrees, changes, tombstones)
  tombstones = treeRes.tombstones
  changed = changed || treeRes.applied

  const taskRes = mergeCollectionWithChanges('task', snapshot.tasks, changes, tombstones)
  tombstones = taskRes.tombstones
  changed = changed || taskRes.applied

  const goalRes = mergeCollectionWithChanges('goal', snapshot.goals, changes, tombstones)
  tombstones = goalRes.tombstones
  changed = changed || goalRes.applied

  const mapRes = mergeCollectionWithChanges('mindmap', snapshot.mindMaps, changes, tombstones)
  tombstones = mapRes.tombstones
  changed = changed || mapRes.applied

  const noteRes = mergeCollectionWithChanges('note', snapshot.notes, changes, tombstones)
  tombstones = noteRes.tombstones
  changed = changed || noteRes.applied

  const actRes = mergeCollectionWithChanges('activity', snapshot.activityLogs, changes, tombstones)
  tombstones = actRes.tombstones
  changed = changed || actRes.applied

  const songRes = mergeCollectionWithChanges('songPlay', snapshot.songPlayRecords, changes, tombstones)
  tombstones = songRes.tombstones
  changed = changed || songRes.applied

  const themeRes = mergeCollectionWithChanges('customTheme', snapshot.customThemes, changes, tombstones)
  tombstones = themeRes.tombstones
  changed = changed || themeRes.applied

  let nextSettings = snapshot.settings
  const remoteSettingsChange = changes
    .filter((c) => c.kind === 'settings' && !c.deletedAt && c.payload && typeof c.payload === 'object')
    .sort((a, b) => b.updatedAt - a.updatedAt)[0]

  if (remoteSettingsChange && remoteSettingsChange.updatedAt > (snapshot.settings.updatedAt || 0)) {
    const incomingSettings = remoteSettingsChange.payload as Partial<SyncedSettingsBundle>
    nextSettings = {
      ...snapshot.settings,
      ...incomingSettings,
      favorites: Array.isArray(incomingSettings.favorites)
        ? Array.from(new Set([...snapshot.settings.favorites, ...incomingSettings.favorites]))
        : snapshot.settings.favorites,
      updatedAt: remoteSettingsChange.updatedAt
    }
    changed = true
  }

  const reconciledTasks = reconcileTasksWithSessions(taskRes.items, sessRes.items)

  return {
    changed,
    snapshot: {
      subjects: subRes.items.length > 0 ? subRes.items : snapshot.subjects,
      sessions: sessRes.items,
      plantedTrees: treeRes.items,
      tasks: reconciledTasks,
      goals: goalRes.items,
      mindMaps: mapRes.items,
      notes: noteRes.items,
      activityLogs: actRes.items,
      songPlayRecords: songRes.items,
      customThemes: themeRes.items,
      tombstones,
      settings: nextSettings
    }
  }
}

/**
 * Builds a complete change set from a local snapshot (used during initial pairing
 * or full re-sync when lastPulledRev === 0).
 */
export function buildFullSyncChanges(
  snapshot: LocalSyncSnapshot,
  deviceId = getOrCreateDeviceId()
): SyncChangeRecord[] {
  const out: SyncChangeRecord[] = []
  const now = Date.now()

  const pushItems = <T extends SyncMeta>(kind: SyncEntityKind, items: T[]) => {
    for (const raw of items) {
      const item = normalizeSyncItem(kind, raw, now, deviceId)
      const id = getItemSyncId(kind, item)
      if (!id) continue
      out.push({
        kind,
        id,
        updatedAt: item.updatedAt || now,
        deletedAt: null,
        originDeviceId: item.originDeviceId || deviceId,
        payload: item
      })
    }
  }

  pushItems('subject', snapshot.subjects)
  pushItems('session', snapshot.sessions)
  pushItems('tree', snapshot.plantedTrees)
  pushItems('task', snapshot.tasks)
  pushItems('goal', snapshot.goals)
  pushItems('mindmap', snapshot.mindMaps)
  pushItems('note', snapshot.notes)
  pushItems('activity', snapshot.activityLogs)
  pushItems('songPlay', snapshot.songPlayRecords)
  pushItems('customTheme', snapshot.customThemes)

  for (const tomb of Object.values(snapshot.tombstones)) {
    out.push({
      kind: tomb.kind,
      id: tomb.id,
      updatedAt: tomb.deletedAt,
      deletedAt: tomb.deletedAt,
      originDeviceId: tomb.originDeviceId || deviceId,
      payload: null
    })
  }

  out.push({
    kind: 'settings',
    id: 'workspace_settings',
    updatedAt: snapshot.settings.updatedAt || now,
    deletedAt: null,
    originDeviceId: snapshot.settings.originDeviceId || deviceId,
    payload: snapshot.settings
  })

  return out
}
