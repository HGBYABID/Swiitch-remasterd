import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject
} from 'react'
import {
  AI_PROVIDERS,
  clearAiSession,
  fillAiPrompt,
  hiddenAiPanes,
  reloadAiPane,
  syncAiPanes,
  type AiPaneBounds,
  type AiProvider
} from '../aiApi'
import { isAndroidRuntime, isTauriRuntime } from '../tauriApiBridge'
import { useUIStore } from '../store/useUIStore'
import { RefreshIcon, SparklesIcon } from './Icons'

type PaneMode = 'both' | AiProvider

const MODE_OPTIONS: Array<{ id: PaneMode; label: string }> = [
  { id: 'both', label: 'Both' },
  { id: 'qwen', label: 'Qwen' },
  { id: 'deepseek', label: 'DeepSeek' }
]

function paneBounds(
  provider: AiProvider,
  el: HTMLDivElement | null,
  shouldShow: boolean,
  forceHide: boolean
): AiPaneBounds {
  if (!el || !shouldShow) {
    return { provider, x: 0, y: 0, width: 1, height: 1, visible: false }
  }
  const rect = el.getBoundingClientRect()
  const usable = rect.width > 40 && rect.height > 40
  return {
    provider,
    x: Math.max(0, Math.round(rect.left)),
    y: Math.max(0, Math.round(rect.top)),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
    visible: usable && !forceHide
  }
}

export function AITab() {
  const [mode, setMode] = useState<PaneMode>('both')
  const [prompt, setPrompt] = useState('')
  const [sending, setSending] = useState(false)
  const [clearArmed, setClearArmed] = useState<AiProvider | null>(null)
  const [paneError, setPaneError] = useState<string | null>(null)
  const [isDesktop] = useState(() => isTauriRuntime() && !isAndroidRuntime())

  const qwenRef = useRef<HTMLDivElement>(null)
  const deepseekRef = useRef<HTMLDivElement>(null)
  const modeRef = useRef<PaneMode>(mode)
  const overlayRef = useRef(false)
  const syncFrame = useRef<number | null>(null)
  const clearTimer = useRef<number | null>(null)
  const sendTimer = useRef<number | null>(null)

  const overlaysOpen = useUIStore(
    (state) =>
      state.isThemeModalOpen ||
      state.isSubjectModalOpen ||
      state.isSoundSettingsOpen ||
      state.isOnboardingOpen ||
      state.isLyricsOpen
  )

  modeRef.current = mode
  overlayRef.current = overlaysOpen

  const syncNow = useCallback(() => {
    if (!isDesktop) return
    void syncAiPanes([
      paneBounds(
        'qwen',
        qwenRef.current,
        modeRef.current !== 'deepseek',
        overlayRef.current
      ),
      paneBounds(
        'deepseek',
        deepseekRef.current,
        modeRef.current !== 'qwen',
        overlayRef.current
      )
    ]).then((ok) => {
      setPaneError(
        ok
          ? null
          : 'Could not create the embedded browser panes. Check that WebKitGTK is available, then reload the app.'
      )
    })
  }, [])

  const scheduleSync = useCallback(() => {
    if (syncFrame.current !== null) return
    syncFrame.current = window.requestAnimationFrame(() => {
      syncFrame.current = null
      syncNow()
    })
  }, [syncNow])

  useLayoutEffect(() => {
    scheduleSync()
  }, [mode, overlaysOpen, scheduleSync])

  useEffect(() => {
    if (!isDesktop) return
    const surfaces = [qwenRef.current, deepseekRef.current].filter(
      (el): el is HTMLDivElement => el !== null
    )
    const observer = new ResizeObserver(scheduleSync)
    surfaces.forEach((el) => observer.observe(el))
    window.addEventListener('resize', scheduleSync)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', scheduleSync)
      if (syncFrame.current !== null) {
        window.cancelAnimationFrame(syncFrame.current)
        syncFrame.current = null
      }
    }
  }, [mode, scheduleSync])

  // Child webviews float above the HTML layer, so they must be hidden whenever
  // this tab unmounts. The backend keeps the sites alive for instant reuse.
  useEffect(() => {
    return () => {
      if (isDesktop) void syncAiPanes(hiddenAiPanes())
    }
  }, [isDesktop])

  useEffect(() => {
    return () => {
      if (clearTimer.current !== null) window.clearTimeout(clearTimer.current)
      if (sendTimer.current !== null) window.clearTimeout(sendTimer.current)
    }
  }, [])

  const targets: AiProvider[] =
    mode === 'both' ? ['qwen', 'deepseek'] : [mode]

  const handleBroadcast = async (send: boolean) => {
    const text = prompt.trim()
    if (!text || !isDesktop) return
    setSending(true)
    await Promise.all(targets.map((provider) => fillAiPrompt(provider, text, send)))
    if (sendTimer.current !== null) window.clearTimeout(sendTimer.current)
    sendTimer.current = window.setTimeout(() => setSending(false), 900)
  }

  const handleReload = (provider: AiProvider) => {
    void reloadAiPane(provider)
  }

  const handleClear = (provider: AiProvider) => {
    if (clearArmed !== provider) {
      setClearArmed(provider)
      if (clearTimer.current !== null) window.clearTimeout(clearTimer.current)
      clearTimer.current = window.setTimeout(() => setClearArmed(null), 4000)
      return
    }
    if (clearTimer.current !== null) window.clearTimeout(clearTimer.current)
    setClearArmed(null)
    void clearAiSession(provider)
  }

  const renderPane = (provider: AiProvider, ref: RefObject<HTMLDivElement | null>) => {
    const info = AI_PROVIDERS[provider]
    const armed = clearArmed === provider
    return (
      <section className="ai-pane" key={provider}>
        <header className="ai-pane-head">
          <span className="ai-pane-dot" style={{ background: info.accent }} />
          <div className="ai-pane-identity">
            <span className="ai-pane-name">{info.name}</span>
            <span className="ai-pane-host">{info.host}</span>
          </div>
          <div className="ai-pane-tools">
            <button
              type="button"
              className="ai-icon-btn"
              title={`Reload ${info.name}`}
              onClick={() => handleReload(provider)}
            >
              <RefreshIcon size={14} />
            </button>
            <button
              type="button"
              className={`ai-signout-btn ${armed ? 'armed' : ''}`}
              title={
                armed
                  ? `Click again to sign out of ${info.name}`
                  : `Clear ${info.name} cookies and local session`
              }
              onClick={() => handleClear(provider)}
            >
              {armed ? 'Confirm' : 'Sign out'}
            </button>
          </div>
        </header>
        <div className="ai-pane-surface" ref={ref}>
          <div className="ai-pane-placeholder">
            <SparklesIcon size={20} />
            <span>Loading {info.name}…</span>
            <small>Sign in once and Switch keeps the session on this device.</small>
          </div>
        </div>
      </section>
    )
  }

  return (
    <div className="ai-tab-root">
      <header className="ai-tab-header">
        <div className="ai-tab-heading">
          <span className="ai-tab-kicker">
            <SparklesIcon size={14} /> AI Workspace
          </span>
          <h1>Ask Qwen and DeepSeek side by side</h1>
          <p>
            Sign in on the real sites with email or phone (OAuth popups are
            blocked for safety). Switch never sees your password and stores
            nothing on a server.
          </p>
        </div>

        <div className="ai-tab-controls">
          <div className="ai-mode-switch" role="group" aria-label="AI pane layout">
            {MODE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`ai-mode-btn ${mode === option.id ? 'active' : ''}`}
                onClick={() => setMode(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <form
        className="ai-broadcast-bar"
        onSubmit={(event) => {
          event.preventDefault()
          void handleBroadcast(true)
        }}
      >
        <input
          className="ai-broadcast-input"
          aria-label="Prompt to send to the AI panes"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={
            mode === 'both'
              ? 'Ask both AIs the same question…'
              : `Ask ${AI_PROVIDERS[targets[0]].name}…`
          }
          maxLength={16000}
          disabled={!isDesktop}
        />
        <button
          type="submit"
          className="ai-broadcast-send"
          disabled={!isDesktop || !prompt.trim() || sending}
        >
          {sending ? 'Sending…' : `Send to ${mode === 'both' ? 'both' : AI_PROVIDERS[targets[0]].name}`}
        </button>
        <button
          type="button"
          className="ai-broadcast-fill"
          disabled={!isDesktop || !prompt.trim()}
          onClick={() => void handleBroadcast(false)}
          title="Put the prompt in each composer without sending"
        >
          Fill only
        </button>
      </form>

      {paneError && <div className="ai-error-banner">{paneError}</div>}

      {isDesktop ? (
        <div className={`ai-panes ai-panes-${mode}`}>
          {mode !== 'deepseek' && renderPane('qwen', qwenRef)}
          {mode !== 'qwen' && renderPane('deepseek', deepseekRef)}
        </div>
      ) : (
        <div className="ai-desktop-only">
          <SparklesIcon size={24} />
          <h2>AI Workspace (Mobile / Web Mode)</h2>
          <p>
            Embedded side-by-side desktop webviews are available on Switch PC.
            On phone or browser, launch Qwen or DeepSeek directly in a dedicated tab:
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '6px' }}>
            {(['qwen', 'deepseek'] as AiProvider[])
              .filter((p) => mode === 'both' || mode === p)
              .map((provider) => (
                <a
                  key={provider}
                  href={AI_PROVIDERS[provider].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                  style={{ textDecoration: 'none' }}
                >
                  Open {AI_PROVIDERS[provider].name}
                </a>
              ))}
          </div>
        </div>
      )}

      <footer className="ai-tab-footer">
        <span>
          Auto-send is best-effort and depends on each site's current layout.
          If a prompt is not sent, it stays in that site's composer.
        </span>
        <span className="ai-tab-footer-dot" />
        <span>HTTPS-only panes · popups, permissions, and downloads blocked</span>
      </footer>
    </div>
  )
}
