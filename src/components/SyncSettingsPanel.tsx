import { useCallback, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { isAndroidRuntime, isTauriRuntime } from '../tauriApiBridge'
import { useStudyStore } from '../store/useStudyStore'
import type { SyncServerStatus } from '../types'
import { saveSyncConfig } from '../storage/idbStore'
import { CheckIcon, RefreshIcon } from './Icons'

interface SyncSettingsPanelProps {
  onSyncNow: (options?: { forceFull?: boolean; silent?: boolean }) => Promise<boolean>
  onPairWithServer: (params: { serverUrl: string; pairCode: string }) => Promise<void>
  onAuthenticateAccount: (params: {
    serverUrl: string
    username: string
    password: string
    isRegister?: boolean
  }) => Promise<void>
  onDisconnectSync: () => Promise<void>
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function SyncSettingsPanel({
  onSyncNow,
  onPairWithServer,
  onAuthenticateAccount,
  onDisconnectSync
}: SyncSettingsPanelProps) {
  const isDesktop = isTauriRuntime() && !isAndroidRuntime()
  const syncConfig = useStudyStore((state) => state.syncConfig)
  const setSyncConfig = useStudyStore((state) => state.setSyncConfig)
  const syncStatus = useStudyStore((state) => state.syncStatus)
  const pendingSyncCount = useStudyStore((state) => state.pendingSyncCount)
  const lastSyncError = useStudyStore((state) => state.lastSyncError)

  const [serverStatus, setServerStatus] = useState<SyncServerStatus | null>(null)
  const [portInput, setPortInput] = useState('8787')
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Client connection form state
  const [connectMode, setConnectMode] = useState<'lan' | 'account'>('lan')
  const [pcUrl, setPcUrl] = useState(syncConfig.serverUrl || 'http://192.168.1.')
  const [pairCode, setPairCode] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [isRegister, setIsRegister] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const refreshServerStatus = useCallback(async () => {
    if (!isDesktop || !window.api?.getSyncServerStatus) return
    const status = await window.api.getSyncServerStatus()
    if (status) {
      setServerStatus(status)
      setPortInput(String(status.port || 8787))
    }
  }, [isDesktop])

  useEffect(() => {
    void refreshServerStatus()
  }, [refreshServerStatus])

  useEffect(() => {
    if (!serverStatus?.running || serverStatus.localUrls.length === 0) {
      setQrDataUrl('')
      return
    }
    const payload = JSON.stringify({
      url: serverStatus.localUrls[0],
      code: serverStatus.pairCode,
      host: serverStatus.hostName
    })
    void QRCode.toDataURL(payload, {
      width: 176,
      margin: 1,
      color: { dark: '#0b0e14', light: '#ffffff' }
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''))
  }, [serverStatus])

  const copyText = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value)
    setCopiedKey(key)
    window.setTimeout(() => setCopiedKey(null), 1800)
  }

  const handleToggleServer = async () => {
    if (!window.api?.configureSyncServer || !serverStatus) return
    setBusy(true)
    try {
      const portNum = Number(portInput)
      const next = await window.api.configureSyncServer({
        enabled: !serverStatus.enabled,
        port: Number.isInteger(portNum) && portNum >= 1024 && portNum <= 65535 ? portNum : 8787
      })
      if (next) setServerStatus(next)
    } finally {
      setBusy(false)
    }
  }

  const handlePickVaultDir = async () => {
    if (!window.api?.selectSyncDataDir || !window.api?.configureSyncServer || !serverStatus) return
    const picked = await window.api.selectSyncDataDir()
    if (!picked) return
    setBusy(true)
    try {
      const next = await window.api.configureSyncServer({
        enabled: serverStatus.enabled,
        dataDir: picked,
        port: serverStatus.port
      })
      if (next) {
        setServerStatus(next)
        await onSyncNow({ forceFull: true })
      }
    } finally {
      setBusy(false)
    }
  }

  const handleResetVaultDir = async () => {
    if (!window.api?.configureSyncServer || !serverStatus) return
    setBusy(true)
    try {
      const next = await window.api.configureSyncServer({
        enabled: serverStatus.enabled,
        dataDir: '',
        port: serverStatus.port
      })
      if (next) {
        setServerStatus(next)
        await onSyncNow({ forceFull: true })
      }
    } finally {
      setBusy(false)
    }
  }

  const handleRegenerateCode = async () => {
    if (!window.api?.regeneratePairCode) return
    const next = await window.api.regeneratePairCode()
    if (next) setServerStatus(next)
  }

  const handleApplyQrPaste = (raw: string) => {
    const trimmed = raw.trim()
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as { url?: string; code?: string }
        if (parsed.url) setPcUrl(parsed.url)
        if (parsed.code) setPairCode(parsed.code)
        setFormError(null)
        return
      } catch {
        // Fall back to treating as plain text
      }
    }
    setPcUrl(trimmed)
  }

  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setBusy(true)
    try {
      await onPairWithServer({ serverUrl: pcUrl, pairCode })
    } catch (err: any) {
      setFormError(err?.message || String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setBusy(true)
    try {
      await onAuthenticateAccount({
        serverUrl: pcUrl,
        username,
        password,
        isRegister
      })
    } catch (err: any) {
      setFormError(err?.message || String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleToggleAutoSync = async () => {
    const next = { ...syncConfig, autoSyncOnWifi: !syncConfig.autoSyncOnWifi }
    setSyncConfig(next)
    await saveSyncConfig(next)
  }

  const statusLabel =
    syncConfig.mode === 'solo' && !isDesktop
      ? 'Individual Device (Offline Only)'
      : syncStatus === 'syncing'
        ? 'Syncing...'
        : syncStatus === 'synced'
          ? 'Synced'
          : syncStatus === 'offline'
            ? `Offline (${pendingSyncCount} queued)`
            : syncStatus === 'error'
              ? 'Sync attention needed'
              : 'Ready'

  return (
    <div className="theme-preferences-section sync-settings-panel">
      {/* Status Banner */}
      <div className="theme-pref-card">
        <div className="pref-meta-row">
          <div>
            <span className="theme-pref-title">Device Sync Status</span>
            <span className="theme-section-sub">
              {isDesktop
                ? 'This PC stores a conflict-free SQLite vault and can serve your phone over home Wi-Fi.'
                : syncConfig.mode === 'solo'
                  ? 'Using this phone standalone. All data stays safely on your device with zero account required.'
                  : `Connected to ${syncConfig.pairedHostName || syncConfig.serverUrl}`}
            </span>
          </div>
          <span className={`sync-status-pill status-${syncStatus}`}>{statusLabel}</span>
        </div>

        <div className="sync-meta-chips">
          <span className="pref-time-active-badge">Rev #{syncConfig.lastPulledRev}</span>
          <span className="pref-time-active-badge">Pending: {pendingSyncCount}</span>
          <span className="pref-time-active-badge">
            Last Sync:{' '}
            {syncConfig.lastSyncedAt
              ? new Date(syncConfig.lastSyncedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit'
                })
              : 'Never'}
          </span>
        </div>

        {lastSyncError && <div className="sync-inline-alert">{lastSyncError}</div>}

        <div className="sync-action-row">
          <button
            type="button"
            className="btn-primary"
            disabled={busy || (!isDesktop && syncConfig.mode === 'solo')}
            onClick={() => void onSyncNow()}
          >
            <RefreshIcon size={14} />
            <span>Sync Now</span>
          </button>

          {!isDesktop && syncConfig.mode !== 'solo' && (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void handleToggleAutoSync()}
              >
                <span>Auto-Sync on Wi-Fi: {syncConfig.autoSyncOnWifi ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void onDisconnectSync()}
              >
                <span>Switch to Solo Device</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Desktop Vault & LAN Host Controls */}
      {isDesktop && serverStatus && (
        <div className="theme-pref-card">
          <div className="pref-meta-row">
            <div>
              <span className="theme-pref-title">PC Storage Vault (1TB Drive / Local Folder)</span>
              <span className="theme-section-sub">
                Point this to your 1TB hard drive now; the same database moves cleanly to a production server later.
              </span>
            </div>
            <span className="pref-time-active-badge">
              {serverStatus.isCustomDataDir ? 'Custom Drive' : 'Default Vault'}
            </span>
          </div>

          <div className="sync-vault-path-box">
            <code>{serverStatus.dataDir}</code>
            <span className="theme-section-sub">
              SQLite DB: {formatBytes(serverStatus.dbBytes)} · Vault Rev #{serverStatus.currentRev} ·{' '}
              {serverStatus.pairedDevicesCount} paired device(s)
            </span>
          </div>

          <div className="sync-action-row">
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => void handlePickVaultDir()}
            >
              <span>Choose 1TB Drive Folder</span>
            </button>
            {serverStatus.isCustomDataDir && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => void handleResetVaultDir()}
              >
                <span>Use Default Location</span>
              </button>
            )}
          </div>

          <div className="sync-server-toggle-row">
            <div className="sync-port-field">
              <label htmlFor="sync-port-input">LAN Sync Port</label>
              <input
                id="sync-port-input"
                type="number"
                min={1024}
                max={65535}
                value={portInput}
                onChange={(e) => setPortInput(e.target.value)}
                disabled={serverStatus.running}
              />
            </div>
            <button
              type="button"
              className={serverStatus.enabled ? 'btn-secondary' : 'btn-primary'}
              disabled={busy}
              onClick={() => void handleToggleServer()}
            >
              <span>
                {serverStatus.enabled ? 'Stop Phone Wi-Fi Server' : 'Start Phone Wi-Fi Server'}
              </span>
            </button>
          </div>

          {serverStatus.lastError && (
            <div className="sync-inline-alert">{serverStatus.lastError}</div>
          )}

          {serverStatus.running && (
            <div className="sync-pairing-box">
              {qrDataUrl && (
                <div className="sync-qr-wrap">
                  <img src={qrDataUrl} alt="Switch Sync Pairing QR" width={164} height={164} />
                </div>
              )}
              <div className="sync-pairing-details">
                <span className="layout-opt-label">Pair Your Phone on Home Wi-Fi</span>
                <p className="theme-section-sub">
                  Open Switch on your phone → Preferences → Sync → enter this PC address and pairing code (or copy the QR payload).
                </p>

                <div className="sync-copy-row">
                  <code>{serverStatus.localUrls[0] || `http://localhost:${serverStatus.port}`}</code>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      copyText(
                        'url',
                        serverStatus.localUrls[0] || `http://localhost:${serverStatus.port}`
                      )
                    }
                  >
                    {copiedKey === 'url' ? <CheckIcon size={13} /> : null}
                    <span>{copiedKey === 'url' ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>

                <div className="sync-copy-row">
                  <code className="sync-pair-code-badge">{serverStatus.pairCode}</code>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => copyText('code', serverStatus.pairCode)}
                  >
                    <span>{copiedKey === 'code' ? 'Copied' : 'Copy Code'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void handleRegenerateCode()}
                  >
                    <span>New Code</span>
                  </button>
                </div>

                {serverStatus.localUrls.length > 0 && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      copyText(
                        'qr',
                        JSON.stringify({
                          url: serverStatus.localUrls[0],
                          code: serverStatus.pairCode
                        })
                      )
                    }
                  >
                    <span>{copiedKey === 'qr' ? 'Copied QR Data!' : 'Copy QR JSON Bundle'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Client Pairing / Account Sync (useful on Phone, or if linking PC to a Production Server) */}
      <div className="theme-pref-card">
        <div className="pref-meta-row">
          <div>
            <span className="theme-pref-title">
              {isDesktop ? 'Or Connect to Another Sync Server' : 'Connect Phone to PC or Account'}
            </span>
            <span className="theme-section-sub">
              Leave disconnected for Individual Device mode, or link your PC on Wi-Fi / production account server.
            </span>
          </div>
          <div className="layout-opt-pills">
            <button
              type="button"
              className={connectMode === 'lan' ? 'active' : ''}
              onClick={() => setConnectMode('lan')}
            >
              PC Wi-Fi Pair
            </button>
            <button
              type="button"
              className={connectMode === 'account' ? 'active' : ''}
              onClick={() => setConnectMode('account')}
            >
              Account Login
            </button>
          </div>
        </div>

        {formError && <div className="sync-inline-alert">{formError}</div>}

        {connectMode === 'lan' ? (
          <form className="sync-connect-form" onSubmit={handlePairSubmit}>
            <div className="sync-form-field">
              <label htmlFor="sync-pc-url">PC Address (or paste QR JSON)</label>
              <input
                id="sync-pc-url"
                type="text"
                placeholder="http://192.168.1.10:8787"
                value={pcUrl}
                onChange={(e) => handleApplyQrPaste(e.target.value)}
              />
            </div>
            <div className="sync-form-field">
              <label htmlFor="sync-pair-code">Pairing Code</label>
              <input
                id="sync-pair-code"
                type="text"
                placeholder="ABC-XYZ"
                value={pairCode}
                onChange={(e) => setPairCode(e.target.value.toUpperCase())}
              />
            </div>
            <button type="submit" className="btn-primary" disabled={busy}>
              <span>{busy ? 'Pairing...' : 'Connect & Sync'}</span>
            </button>
          </form>
        ) : (
          <form className="sync-connect-form" onSubmit={handleAccountSubmit}>
            <div className="sync-form-field">
              <label htmlFor="sync-account-url">Server URL</label>
              <input
                id="sync-account-url"
                type="url"
                placeholder="https://sync.yourdomain.com"
                value={pcUrl}
                onChange={(e) => setPcUrl(e.target.value)}
              />
            </div>
            <div className="sync-form-field">
              <label htmlFor="sync-username">Username</label>
              <input
                id="sync-username"
                type="text"
                placeholder="abid"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className="sync-form-field">
              <label htmlFor="sync-password">Password</label>
              <input
                id="sync-password"
                type="password"
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="sync-action-row">
              <button type="submit" className="btn-primary" disabled={busy}>
                <span>{isRegister ? 'Create Account & Sync' : 'Sign In & Sync'}</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsRegister((prev) => !prev)}
              >
                <span>{isRegister ? 'Have an account? Sign In' : 'Need a new account?'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
