import type {
  OfflineMediaItem,
  SyncChangeRecord,
  SyncClientConfig
} from '../types'

const DB_NAME = 'switch_local_db'
const DB_VERSION = 1
const STORE_KV = 'kv'
const STORE_MUTATIONS = 'pending_mutations'
const STORE_MEDIA = 'offline_media'

const DEFAULT_SYNC_CONFIG: SyncClientConfig = {
  mode: 'solo',
  serverUrl: '',
  token: '',
  pairedHostName: '',
  lastPulledRev: 0,
  lastSyncedAt: null,
  autoSyncOnWifi: true
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IndexedDB is unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV)
      }
      if (!db.objectStoreNames.contains(STORE_MUTATIONS)) {
        db.createObjectStore(STORE_MUTATIONS, { keyPath: 'dedupeKey' })
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'))
  })
}

async function kvGet<T>(key: string): Promise<T | null> {
  if (!hasIndexedDb()) return null
  try {
    const db = await openDb()
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly')
      const req = tx.objectStore(STORE_KV).get(key)
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null)
      req.onerror = () => reject(req.error)
    })
  } catch {
    return null
  }
}

async function kvSet<T>(key: string, value: T): Promise<boolean> {
  if (!hasIndexedDb()) return false
  try {
    const db = await openDb()
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite')
      tx.objectStore(STORE_KV).put(value, key)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    return false
  }
}

export async function idbGetStudyData(): Promise<Record<string, unknown> | null> {
  const fromIdb = await kvGet<Record<string, unknown>>('study_data')
  if (fromIdb) return fromIdb
  try {
    const raw = localStorage.getItem('switch_study_data_blob')
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export async function idbSaveStudyData(data: Record<string, unknown>): Promise<boolean> {
  const ok = await kvSet('study_data', data)
  if (!ok) {
    try {
      localStorage.setItem('switch_study_data_blob', JSON.stringify(data))
      return true
    } catch {
      return false
    }
  }
  return true
}

export async function idbGetUserProfile(): Promise<{
  humanName: string
  hollowName: string
} | null> {
  const fromIdb = await kvGet<{ humanName: string; hollowName: string }>('user_profile')
  if (fromIdb) return fromIdb
  try {
    const raw = localStorage.getItem('switch_user_profile')
    return raw ? (JSON.parse(raw) as { humanName: string; hollowName: string }) : null
  } catch {
    return null
  }
}

export async function idbSaveUserProfile(profile: {
  humanName: string
  hollowName: string
}): Promise<boolean> {
  try {
    localStorage.setItem('switch_user_profile', JSON.stringify(profile))
  } catch {
    // Ignore storage errors
  }
  return kvSet('user_profile', profile)
}

const SYNC_CONFIG_LS_KEY = 'switch_sync_client_config'

export function readSyncConfigSync(): SyncClientConfig {
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_LS_KEY)
    if (!raw) return { ...DEFAULT_SYNC_CONFIG }
    return { ...DEFAULT_SYNC_CONFIG, ...(JSON.parse(raw) as Partial<SyncClientConfig>) }
  } catch {
    return { ...DEFAULT_SYNC_CONFIG }
  }
}

export async function saveSyncConfig(config: SyncClientConfig): Promise<void> {
  try {
    localStorage.setItem(SYNC_CONFIG_LS_KEY, JSON.stringify(config))
  } catch {
    // Ignore storage errors
  }
  await kvSet('sync_config', config)
}

export async function loadSyncConfig(): Promise<SyncClientConfig> {
  const fromIdb = await kvGet<SyncClientConfig>('sync_config')
  if (fromIdb) return { ...DEFAULT_SYNC_CONFIG, ...fromIdb }
  return readSyncConfigSync()
}

interface StoredMutation extends SyncChangeRecord {
  dedupeKey: string
}

const PENDING_LS_KEY = 'switch_pending_sync_mutations'

function readPendingFromLs(): StoredMutation[] {
  try {
    const raw = localStorage.getItem(PENDING_LS_KEY)
    return raw ? (JSON.parse(raw) as StoredMutation[]) : []
  } catch {
    return []
  }
}

function writePendingToLs(items: StoredMutation[]): void {
  try {
    localStorage.setItem(PENDING_LS_KEY, JSON.stringify(items))
  } catch {
    // Ignore storage errors
  }
}

export async function enqueuePendingMutations(
  mutations: SyncChangeRecord[]
): Promise<number> {
  if (mutations.length === 0) {
    const existing = await getPendingMutations()
    return existing.length
  }

  if (!hasIndexedDb()) {
    const map = new Map<string, StoredMutation>()
    for (const item of readPendingFromLs()) map.set(item.dedupeKey, item)
    for (const m of mutations) {
      const dedupeKey = `${m.kind}:${m.id}`
      map.set(dedupeKey, { ...m, dedupeKey })
    }
    const next = Array.from(map.values())
    writePendingToLs(next)
    return next.length
  }

  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MUTATIONS, 'readwrite')
      const store = tx.objectStore(STORE_MUTATIONS)
      for (const m of mutations) {
        const dedupeKey = `${m.kind}:${m.id}`
        store.put({ ...m, dedupeKey } as StoredMutation)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    const all = await getPendingMutations()
    return all.length
  } catch {
    return 0
  }
}

export async function getPendingMutations(): Promise<SyncChangeRecord[]> {
  if (!hasIndexedDb()) {
    return readPendingFromLs().map(({ dedupeKey: _drop, ...rest }) => rest)
  }
  try {
    const db = await openDb()
    return await new Promise<SyncChangeRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MUTATIONS, 'readonly')
      const req = tx.objectStore(STORE_MUTATIONS).getAll()
      req.onsuccess = () => {
        const rows = (req.result as StoredMutation[] | undefined) || []
        resolve(rows.map(({ dedupeKey: _drop, ...rest }) => rest))
      }
      req.onerror = () => reject(req.error)
    })
  } catch {
    return readPendingFromLs().map(({ dedupeKey: _drop, ...rest }) => rest)
  }
}

export async function clearPendingMutations(
  confirmedKeys?: Array<{ kind: string; id: string; updatedAt: number }>
): Promise<number> {
  if (!confirmedKeys) {
    writePendingToLs([])
    if (!hasIndexedDb()) return 0
    try {
      const db = await openDb()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_MUTATIONS, 'readwrite')
        tx.objectStore(STORE_MUTATIONS).clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    } catch {
      // Ignore
    }
    return 0
  }

  if (!hasIndexedDb()) {
    const confirmedMap = new Map(
      confirmedKeys.map((k) => [`${k.kind}:${k.id}`, k.updatedAt])
    )
    const remaining = readPendingFromLs().filter((row) => {
      const ackAt = confirmedMap.get(row.dedupeKey)
      return ackAt === undefined || row.updatedAt > ackAt
    })
    writePendingToLs(remaining)
    return remaining.length
  }

  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MUTATIONS, 'readwrite')
      const store = tx.objectStore(STORE_MUTATIONS)
      for (const key of confirmedKeys) {
        const dedupeKey = `${key.kind}:${key.id}`
        const getReq = store.get(dedupeKey)
        getReq.onsuccess = () => {
          const current = getReq.result as StoredMutation | undefined
          if (current && current.updatedAt <= key.updatedAt) {
            store.delete(dedupeKey)
          }
        }
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    const remaining = await getPendingMutations()
    return remaining.length
  } catch {
    return 0
  }
}

export async function idbListOfflineMedia(
  type?: 'song' | 'video'
): Promise<OfflineMediaItem[]> {
  if (!hasIndexedDb()) return []
  try {
    const db = await openDb()
    return await new Promise<OfflineMediaItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly')
      const req = tx.objectStore(STORE_MEDIA).getAll()
      req.onsuccess = () => {
        const rows = (req.result as OfflineMediaItem[] | undefined) || []
        resolve(type ? rows.filter((r) => r.type === type) : rows)
      }
      req.onerror = () => reject(req.error)
    })
  } catch {
    return []
  }
}

export async function idbSaveOfflineMedia(
  item: OfflineMediaItem
): Promise<boolean> {
  if (!hasIndexedDb()) return false
  try {
    const db = await openDb()
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite')
      tx.objectStore(STORE_MEDIA).put(item)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    return false
  }
}

export async function idbDeleteOfflineMedia(id: string): Promise<boolean> {
  if (!hasIndexedDb()) return false
  try {
    const db = await openDb()
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite')
      tx.objectStore(STORE_MEDIA).delete(id)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    return false
  }
}
