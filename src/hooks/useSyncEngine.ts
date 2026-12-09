import { useCallback, useEffect, useRef } from 'react'
import {
  clearPendingMutations,
  getPendingMutations,
  saveSyncConfig
} from '../storage/idbStore'
import { isAndroidRuntime, isTauriRuntime } from '../tauriApiBridge'
import { useMusicStore } from '../store/useMusicStore'
import { useStudyStore } from '../store/useStudyStore'
import { useUIStore } from '../store/useUIStore'
import type {
  SyncChangeRecord,
  SyncClientConfig,
  SyncResponse,
  SyncedSettingsBundle
} from '../types'
import {
  applyIncomingSyncChanges,
  buildFullSyncChanges,
  getOrCreateDeviceId,
  type LocalSyncSnapshot
} from '../utils/syncMerge'

function currentSnapshotFromStore(): LocalSyncSnapshot {
  const study = useStudyStore.getState()
  const music = useMusicStore.getState()
  const settings: SyncedSettingsBundle = {
    userProfile: study.userProfile,
    currentTheme: study.currentTheme,
    timerPreferences: study.timerPreferences,
    ambientPreferences: study.ambientPreferences,
    switchPersonaConfig: study.switchPersonaConfig,
    streakSettings: study.streakSettings,
    dailyGoalHours: study.dailyGoalHours,
    focusMinutes: study.focusMinutes,
    favorites: Array.from(music.favorites),
    updatedAt: study.settingsUpdatedAt || Date.now(),
    originDeviceId: getOrCreateDeviceId()
  }
  return {
    subjects: study.subjects,
    sessions: study.sessions,
    plantedTrees: study.plantedTrees,
    tasks: study.tasks,
    goals: study.goals,
    mindMaps: study.mindMaps,
    notes: study.notes,
    activityLogs: study.activityLogs,
    songPlayRecords: study.songPlayRecords,
    customThemes: study.customThemes,
    tombstones: study.tombstones,
    settings
  }
}

function applyMergedSnapshot(
  merged: ReturnType<typeof applyIncomingSyncChanges>
) {
  if (!merged.changed) return
  const study = useStudyStore.getState()
  const music = useMusicStore.getState()
  study.applyRemoteSyncSnapshot(merged.snapshot)
  if (Array.isArray(merged.snapshot.settings.favorites)) {
    music.setFavorites(new Set(merged.snapshot.settings.favorites))
  }
}

async function runDesktopVaultSync(forceFull = false): Promise<boolean> {
  const { invoke } = await import('@tauri-apps/api/core')
  const study = useStudyStore.getState()
  const cfg = study.syncConfig
  const snapshot = currentSnapshotFromStore()
  const pending = await getPendingMutations()
  let isInitial = forceFull || cfg.lastPulledRev === 0
  let changes: SyncChangeRecord[] = isInitial
    ? buildFullSyncChanges(snapshot)
    : pending

  study.setSyncStatus('syncing')
  study.setLastSyncError(null)

  try {
    let resp = await invoke<SyncResponse>('sync_desktop_with_vault', {
      request: {
        lastPulledRev: isInitial ? 0 : cfg.lastPulledRev,
        changes
      }
    })

    if (!isInitial && resp.vaultReset) {
      // The vault was reset, replaced, or restored from an older backup.
      // Re-upload the full workspace instead of accepting a delta that would
      // leave this PC silently out of date while still reporting "Synced".
      isInitial = true
      changes = buildFullSyncChanges(currentSnapshotFromStore())
      resp = await invoke<SyncResponse>('sync_desktop_with_vault', {
        request: { lastPulledRev: 0, changes }
      })
    }

    const merged = applyIncomingSyncChanges(snapshot, resp.changes)
    applyMergedSnapshot(merged)

    const remaining = await clearPendingMutations(
      changes.map((c) => ({
        kind: c.kind,
        id: c.id,
        updatedAt: c.updatedAt
      }))
    )

    const nextCfg: SyncClientConfig = {
      ...cfg,
      lastPulledRev: resp.currentRev,
      lastSyncedAt: Date.now()
    }
    study.setSyncConfig(nextCfg)
    study.setPendingSyncCount(remaining)
    study.setSyncStatus('synced')
    await saveSyncConfig(nextCfg)
    return true
  } catch (err: any) {
    study.setSyncStatus('error')
    study.setLastSyncError(err?.message || String(err))
    return false
  }
}

async function runRemoteHttpSync(forceFull = false): Promise<boolean> {
  const study = useStudyStore.getState()
  const cfg = study.syncConfig
  if (cfg.mode === 'solo' || !cfg.serverUrl || !cfg.token) {
    return false
  }

  const baseUrl = cfg.serverUrl.trim().replace(/\/+$/, '')
  const snapshot = currentSnapshotFromStore()
  const pending = await getPendingMutations()
  let isInitial = forceFull || cfg.lastPulledRev === 0
  let changes: SyncChangeRecord[] = isInitial
    ? buildFullSyncChanges(snapshot)
    : pending

  study.setSyncStatus('syncing')
  study.setLastSyncError(null)

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 9000)

  const postSync = async (
    lastPulledRev: number,
    outgoing: SyncChangeRecord[]
  ): Promise<SyncResponse> => {
    const resp = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.token}`
      },
      body: JSON.stringify({
        lastPulledRev,
        changes: outgoing
      }),
      signal: controller.signal
    })

    if (resp.status === 401) {
      throw new Error('Device token expired or invalid. Please re-pair with PC.')
    }
    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({}))
      throw new Error(errBody?.error || `Sync failed (${resp.status})`)
    }

    return (await resp.json()) as SyncResponse
  }

  try {
    let data = await postSync(isInitial ? 0 : cfg.lastPulledRev, changes)

    if (!isInitial && data.vaultReset) {
      // Same reset/replacement guard as the desktop path: push a full
      // snapshot instead of letting an empty delta wipe the illusion of sync.
      isInitial = true
      changes = buildFullSyncChanges(currentSnapshotFromStore())
      data = await postSync(0, changes)
    }

    const merged = applyIncomingSyncChanges(snapshot, data.changes || [])
    applyMergedSnapshot(merged)

    const remaining = await clearPendingMutations(
      changes.map((c) => ({
        kind: c.kind,
        id: c.id,
        updatedAt: c.updatedAt
      }))
    )

    const nextCfg: SyncClientConfig = {
      ...cfg,
      lastPulledRev: data.currentRev,
      lastSyncedAt: Date.now()
    }
    study.setSyncConfig(nextCfg)
    study.setPendingSyncCount(remaining)
    study.setSyncStatus('synced')
    await saveSyncConfig(nextCfg)
    return true
  } catch (err: any) {
    const isNetworkErr =
      err?.name === 'AbortError' ||
      err instanceof TypeError ||
      /network|fetch|failed/i.test(String(err?.message || ''))
    study.setSyncStatus(isNetworkErr ? 'offline' : 'error')
    study.setLastSyncError(
      isNetworkErr
        ? 'PC Sync Vault unreachable right now (changes saved safely offline).'
        : err?.message || String(err)
    )
    return false
  } finally {
    window.clearTimeout(timeout)
  }
}

export function useSyncEngine() {
  const isDataHydrated = useStudyStore((state) => state.isDataHydrated)
  const syncConfig = useStudyStore((state) => state.syncConfig)
  const pendingSyncCount = useStudyStore((state) => state.pendingSyncCount)
  const syncingRef = useRef(false)
  const isDesktop = isTauriRuntime() && !isAndroidRuntime()

  const syncNow = useCallback(
    async (options?: { forceFull?: boolean; silent?: boolean }) => {
      if (!useStudyStore.getState().isDataHydrated) return false
      if (syncingRef.current) return false
      syncingRef.current = true
      try {
        const ok = isDesktop
          ? await runDesktopVaultSync(options?.forceFull)
          : await runRemoteHttpSync(options?.forceFull)
        if (ok && !options?.silent) {
          useUIStore.getState().showNotice('Workspace synced across devices.', 'success')
        }
        return ok
      } finally {
        syncingRef.current = false
      }
    },
    [isDesktop]
  )

  const pairWithServer = useCallback(
    async (params: { serverUrl: string; pairCode: string }) => {
      const cleanUrl = params.serverUrl.trim().replace(/\/+$/, '')
      if (!cleanUrl || !params.pairCode.trim()) {
        throw new Error('Enter both the PC Sync URL and pairing code.')
      }

      const deviceId = getOrCreateDeviceId()
      const deviceName = isAndroidRuntime()
        ? 'Switch Android'
        : isDesktop
          ? 'Switch Desktop'
          : 'Switch Mobile Web'

      const resp = await fetch(`${cleanUrl}/api/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pairCode: params.pairCode.trim(),
          deviceId,
          deviceName
        })
      })

      const data = await resp.json().catch(() => ({}))
      if (!resp.ok || !data?.token) {
        throw new Error(data?.error || `Pairing failed (${resp.status})`)
      }

      const nextCfg: SyncClientConfig = {
        mode: 'lan-client',
        serverUrl: cleanUrl,
        token: data.token,
        pairedHostName: data.hostName || 'Switch PC',
        lastPulledRev: 0,
        lastSyncedAt: null,
        autoSyncOnWifi: true
      }
      useStudyStore.getState().setSyncConfig(nextCfg)
      await saveSyncConfig(nextCfg)
      const synced = await syncNow({ forceFull: true, silent: true })
      useUIStore.getState().showNotice(
        synced
          ? `Connected to ${nextCfg.pairedHostName}`
          : `Paired with ${nextCfg.pairedHostName}, but the first sync did not finish. Check the sync status and retry.`,
        synced ? 'success' : 'warn'
      )
    },
    [isDesktop, syncNow]
  )

  const authenticateAccount = useCallback(
    async (params: {
      serverUrl: string
      username: string
      password: string
      isRegister?: boolean
    }) => {
      const cleanUrl = params.serverUrl.trim().replace(/\/+$/, '')
      const endpoint = params.isRegister ? '/api/auth/register' : '/api/auth/login'
      const deviceId = getOrCreateDeviceId()
      const deviceName = isAndroidRuntime()
        ? 'Switch Android'
        : isDesktop
          ? 'Switch Desktop'
          : 'Switch Web'

      const resp = await fetch(`${cleanUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: params.username.trim(),
          password: params.password,
          deviceId,
          deviceName
        })
      })
      const data = await resp.json().catch(() => ({}))
      if (!resp.ok || !data?.token) {
        throw new Error(data?.error || `Authentication failed (${resp.status})`)
      }

      const nextCfg: SyncClientConfig = {
        mode: 'account',
        serverUrl: cleanUrl,
        token: data.token,
        pairedHostName: `${params.username.trim()} @ ${data.hostName || 'Server'}`,
        lastPulledRev: 0,
        lastSyncedAt: null,
        autoSyncOnWifi: true
      }
      useStudyStore.getState().setSyncConfig(nextCfg)
      await saveSyncConfig(nextCfg)
      const synced = await syncNow({ forceFull: true, silent: true })
      useUIStore.getState().showNotice(
        synced
          ? 'Account connected and synced.'
          : 'Account connected, but the first sync did not finish. Check the sync status and retry.',
        synced ? 'success' : 'warn'
      )
    },
    [isDesktop, syncNow]
  )

  const disconnectSync = useCallback(async () => {
    const nextCfg: SyncClientConfig = {
      mode: 'solo',
      serverUrl: '',
      token: '',
      pairedHostName: '',
      lastPulledRev: 0,
      lastSyncedAt: null,
      autoSyncOnWifi: true
    }
    useStudyStore.getState().setSyncConfig(nextCfg)
    useStudyStore.getState().setSyncStatus('idle')
    useStudyStore.getState().setLastSyncError(null)
    await saveSyncConfig(nextCfg)
    useUIStore
      .getState()
      .showNotice('Switched to Individual Device (offline-only) mode.', 'info')
  }, [])

  // Initial sync once workspace hydrates
  useEffect(() => {
    if (!isDataHydrated) return
    if (isDesktop || syncConfig.mode !== 'solo') {
      void syncNow({ silent: true })
    }
  }, [isDataHydrated, isDesktop, syncConfig.mode, syncNow])

  // Debounced auto-push when local data changes
  useEffect(() => {
    if (!isDataHydrated || pendingSyncCount === 0) return
    if (!isDesktop && syncConfig.mode === 'solo') return
    if (!isDesktop && !syncConfig.autoSyncOnWifi) return

    const timer = window.setTimeout(() => {
      void syncNow({ silent: true })
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [isDataHydrated, pendingSyncCount, isDesktop, syncConfig.mode, syncConfig.autoSyncOnWifi, syncNow])

  // Desktop: listen for incoming phone sync pushes into the local SQLite vault
  useEffect(() => {
    if (!isDesktop || !isDataHydrated) return
    let unlisten: (() => void) | null = null
    let cancelled = false

    void import('@tauri-apps/api/event').then(async ({ listen }) => {
      if (cancelled) return
      unlisten = await listen<number>('sync-vault-updated', () => {
        void syncNow({ silent: true }).then((ok) => {
          if (ok) {
            useUIStore
              .getState()
              .showNotice('Synced new updates from your paired device.', 'info')
          }
        })
      })
    })

    return () => {
      cancelled = true
      if (unlisten) unlisten()
    }
  }, [isDesktop, isDataHydrated, syncNow])

  // Phone / client: auto-sync on reconnect / foreground and long-poll while open
  useEffect(() => {
    if (isDesktop || !isDataHydrated) return
    if (syncConfig.mode === 'solo' || !syncConfig.serverUrl || !syncConfig.token) {
      return
    }
    if (!syncConfig.autoSyncOnWifi) return

    const onOnlineOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncNow({ silent: true })
      }
    }
    window.addEventListener('online', onOnlineOrVisible)
    document.addEventListener('visibilitychange', onOnlineOrVisible)

    let stopped = false
    const baseUrl = syncConfig.serverUrl.trim().replace(/\/+$/, '')

    const pollLoop = async () => {
      while (!stopped) {
        if (document.visibilityState !== 'visible') {
          await new Promise((r) => setTimeout(r, 3000))
          continue
        }
        try {
          const rev = useStudyStore.getState().syncConfig.lastPulledRev
          const resp = await fetch(
            `${baseUrl}/api/events/poll?rev=${rev}`,
            {
              headers: { Authorization: `Bearer ${syncConfig.token}` }
            }
          )
          if (resp.ok) {
            const payload = (await resp.json()) as { changed?: boolean }
            if (payload?.changed && !stopped) {
              await syncNow({ silent: true })
            }
          } else {
            await new Promise((r) => setTimeout(r, 5000))
          }
        } catch {
          await new Promise((r) => setTimeout(r, 6000))
        }
      }
    }

    void pollLoop()

    return () => {
      stopped = true
      window.removeEventListener('online', onOnlineOrVisible)
      document.removeEventListener('visibilitychange', onOnlineOrVisible)
    }
  }, [
    isDesktop,
    isDataHydrated,
    syncConfig.mode,
    syncConfig.serverUrl,
    syncConfig.token,
    syncConfig.autoSyncOnWifi,
    syncNow
  ])

  return {
    syncNow,
    pairWithServer,
    authenticateAccount,
    disconnectSync
  }
}
