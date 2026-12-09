import { useMusicStore } from '../store/useMusicStore'
import { useStudyStore } from '../store/useStudyStore'
import { useTimerStore } from '../store/useTimerStore'
import { useUIStore } from '../store/useUIStore'
import { ChevronLeftIcon, ChevronRightIcon, EqualizerIcon, MusicIcon, PaletteIcon, SyncIcon } from './Icons'
import { isAndroidRuntime, isTauriRuntime } from '../tauriApiBridge'

const TAB_TITLES: Record<string, string> = {
  dashboard: 'Overview',
  pomodoro: 'Pomodoro',
  stopwatch: 'Stopwatch',
  timer: 'Countdown',
  forest: 'Forest',
  tasks: 'Tasks',
  goals: 'Goals',
  mindmaps: 'Mind Maps',
  notes: 'Notes',
  analytics: 'Analytics',
  music: 'Library',
  namida: 'Discover',
  videoplay: 'Video Play',
  remix: 'Remix Lab',
  cinematic: 'Cinema',
  calculator: 'Calculator',
  ai: 'AI Workspace'
}

interface TopBarProps {
  audioError: string | null
  onDismissAudioError: () => void
  onToggleTask: (taskId: string) => void
  onAdvanceGoal: (goalId: string) => void
  onToggleSwitch: () => void
  onSyncNow?: () => Promise<boolean>
}

export function TopBar({
  audioError,
  onDismissAudioError,
  onToggleTask,
  onAdvanceGoal,
  onToggleSwitch,
  onSyncNow
}: TopBarProps) {
  const activeTab = useUIStore((state) => state.activeTab)
  const setActiveTab = useUIStore((state) => state.setActiveTab)
  const isHollowMode = useUIStore((state) => state.isHollowMode)
  const appNotice = useUIStore((state) => state.appNotice)
  const setAppNotice = useUIStore((state) => state.setAppNotice)
  const setIsSubjectModalOpen = useUIStore(
    (state) => state.setIsSubjectModalOpen
  )
  const setIsThemeModalOpen = useUIStore((state) => state.setIsThemeModalOpen)
  const openPreferences = useUIStore((state) => state.openPreferences)
  const setIsSoundSettingsOpen = useUIStore(
    (state) => state.setIsSoundSettingsOpen
  )

  const syncConfig = useStudyStore((state) => state.syncConfig)
  const syncStatus = useStudyStore((state) => state.syncStatus)
  const pendingSyncCount = useStudyStore((state) => state.pendingSyncCount)
  const layoutSettings = useStudyStore((state) => state.layoutSettings)
  const setLayoutSettings = useStudyStore((state) => state.setLayoutSettings)
  const isDesktop = isTauriRuntime() && !isAndroidRuntime()

  const isSidebarCompact = layoutSettings.sidebarStyle === 'compact'
  const SidebarToggleIcon =
    (layoutSettings.sidebarPosition === 'left') !== isSidebarCompact
      ? ChevronLeftIcon
      : ChevronRightIcon

  const subjects = useStudyStore((state) => state.subjects)
  const selectedSubjectId = useStudyStore((state) => state.selectedSubjectId)
  const sessions = useStudyStore((state) => state.sessions)
  const dailyGoalHours = useStudyStore((state) => state.dailyGoalHours)
  const userProfile = useStudyStore((state) => state.userProfile)
  const tasks = useStudyStore((state) => state.tasks)
  const lastCompletedPrompt = useStudyStore(
    (state) => state.lastCompletedPrompt
  )
  const setLastCompletedPrompt = useStudyStore(
    (state) => state.setLastCompletedPrompt
  )

  const audioErrorFromStore = useMusicStore((state) => state.audioError)

  const swElapsedMs = useTimerStore((state) => state.swElapsedMs)
  const swIsRunning = useTimerStore((state) => state.swIsRunning)
  const pomoTimeLeft = useTimerStore((state) => state.pomoTimeLeft)
  const pomoIsRunning = useTimerStore((state) => state.pomoIsRunning)
  const cdSecondsRemaining = useTimerStore(
    (state) => state.cdSecondsRemaining
  )
  const cdIsRunning = useTimerStore((state) => state.cdIsRunning)

  const currentSubject =
    subjects.find((subject) => subject.id === selectedSubjectId) ||
    subjects[0] ||
    null
  const totalStudyMinutes = sessions.reduce(
    (acc, session) => acc + session.durationMinutes,
    0
  )
  const shownAudioError = audioError || audioErrorFromStore

  return (
    <>
      <header className="startup-top-bar">
        <div className="topbar-left-cluster">
          <div className="topbar-breadcrumb">
            <span className="topbar-brand-crumb">Switch</span>
            <span className="topbar-crumb-sep">/</span>
            <span className="view-breadcrumb-title">
              {TAB_TITLES[activeTab] || 'Overview'}
            </span>
          </div>

          {currentSubject && (
            <button
              type="button"
              className="topbar-subject-tag"
              onClick={() => setIsSubjectModalOpen(true)}
              title="Switch active subject"
            >
              <span
                className="subject-dot"
                style={{ backgroundColor: currentSubject.color }}
              />
              <span>{currentSubject.name}</span>
            </button>
          )}
        </div>

        <div className="topbar-center-pill">
          <span className="pill-text-primary">
            Target <strong>{dailyGoalHours}h</strong>
          </span>
          <span className="pill-divider">/</span>
          <span className="pill-text-sub">
            {(totalStudyMinutes / 60).toFixed(1)}h logged
          </span>
        </div>

        <div className="topbar-right-tools">
          <button
            type="button"
            className={`topbar-persona-toggle ${isHollowMode ? 'hollow' : ''}`}
            onClick={onToggleSwitch}
            title={
              isHollowMode ? 'Switch to Human mode' : 'Switch to Hollow mode'
            }
          >
            <span className="persona-toggle-indicator" />
            <span className="persona-toggle-mode">
              {isHollowMode ? 'Hollow' : 'Human'}
            </span>
            {userProfile && (
              <span className="persona-toggle-user">
                {isHollowMode ? userProfile.hollowName : userProfile.humanName}
              </span>
            )}
          </button>

          {(swIsRunning || pomoIsRunning || cdIsRunning) && (
            <button
              type="button"
              className="topbar-live-timer-indicator"
              onClick={() =>
                setActiveTab(
                  swIsRunning ? 'stopwatch' : pomoIsRunning ? 'pomodoro' : 'timer'
                )
              }
              title="Active timer running. Click to view."
            >
              <span className="live-pulse-dot" />
              <span className="live-timer-text">
                {swIsRunning
                  ? `${Math.floor(swElapsedMs / 60000)}:${String(Math.floor((swElapsedMs % 60000) / 1000)).padStart(2, '0')}`
                  : pomoIsRunning
                    ? `${Math.floor(pomoTimeLeft / 60)}:${String(pomoTimeLeft % 60).padStart(2, '0')}`
                    : `${Math.floor(cdSecondsRemaining / 60)}:${String(cdSecondsRemaining % 60).padStart(2, '0')}`}
              </span>
            </button>
          )}

          <button
            type="button"
            className="topbar-quick-action-btn primary"
            onClick={() => setActiveTab('pomodoro')}
          >
            <span>Start Focus</span>
          </button>

          <button
            type="button"
            className={`topbar-sync-btn sync-${syncStatus}`}
            onClick={() => {
              if (syncConfig.mode !== 'solo' || isDesktop) {
                if (syncStatus === 'error' || (!isDesktop && syncConfig.mode === 'solo')) {
                  openPreferences('sync')
                } else if (onSyncNow) {
                  void onSyncNow()
                }
              } else {
                openPreferences('sync')
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              openPreferences('sync')
            }}
            title={
              syncConfig.mode === 'solo' && !isDesktop
                ? 'Device Sync (Solo Mode — click to connect PC or Account)'
                : `Sync status: ${syncStatus}${pendingSyncCount ? ` (${pendingSyncCount} pending)` : ''}. Click to sync now, right-click for settings.`
            }
          >
            <SyncIcon size={14} className={syncStatus === 'syncing' ? 'spin-icon' : ''} />
            {pendingSyncCount > 0 && (
              <span className="topbar-sync-badge">{pendingSyncCount}</span>
            )}
          </button>

          <button
            type="button"
            className={`topbar-icon-btn ${isSidebarCompact ? 'active' : ''}`}
            onClick={() =>
              setLayoutSettings({
                ...layoutSettings,
                sidebarStyle: isSidebarCompact ? 'full' : 'compact'
              })
            }
            title={isSidebarCompact ? 'Expand sidebar' : 'Collapse sidebar to icons'}
            aria-label={isSidebarCompact ? 'Expand sidebar' : 'Collapse sidebar to icons'}
          >
            <SidebarToggleIcon size={16} />
          </button>

          <button
            type="button"
            className={`topbar-icon-btn ${!layoutSettings.showBottomPlayer ? 'active' : ''}`}
            onClick={() =>
              setLayoutSettings({
                ...layoutSettings,
                showBottomPlayer: !layoutSettings.showBottomPlayer
              })
            }
            title={layoutSettings.showBottomPlayer ? 'Hide player' : 'Show player'}
            aria-label={layoutSettings.showBottomPlayer ? 'Hide player' : 'Show player'}
          >
            <MusicIcon size={16} />
          </button>

          <button
            type="button"
            className="topbar-icon-btn"
            onClick={() => setIsThemeModalOpen(true)}
            title="Preferences"
          >
            <PaletteIcon size={16} />
          </button>

          <button
            type="button"
            className="topbar-icon-btn"
            onClick={() => setIsSoundSettingsOpen(true)}
            title="Sound & EQ"
          >
            <EqualizerIcon size={16} />
          </button>
        </div>
      </header>

      {shownAudioError && activeTab !== 'cinematic' && (
        <div className="audio-error-banner" role="alert">
          <span>{shownAudioError}</span>
          <button type="button" onClick={onDismissAudioError}>
            Dismiss
          </button>
        </div>
      )}

      {appNotice && activeTab !== 'cinematic' && (
        <div
          className="audio-error-banner"
          role="status"
          style={
            appNotice.tone === 'success'
              ? {
                  background: 'rgba(16, 185, 129, 0.12)',
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  color: '#6ee7b7'
                }
              : appNotice.tone === 'info'
                ? {
                    background: 'var(--accent-muted)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--text-main)'
                  }
                : undefined
          }
        >
          <span>{appNotice.text}</span>
          <button type="button" onClick={() => setAppNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      {lastCompletedPrompt && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '92px',
            right: '24px',
            zIndex: 75,
            maxWidth: '420px',
            padding: '12px 14px',
            borderRadius: '8px',
            background: 'var(--bg-card)',
            border: '1px solid var(--accent-primary)',
            boxShadow: '0 14px 32px rgba(0, 0, 0, 0.45)',
            color: 'var(--text-main)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            fontSize: '12px'
          }}
        >
          <span style={{ fontWeight: 600 }}>
            Logged {lastCompletedPrompt.durationMinutes}m
            {lastCompletedPrompt.taskTitle
              ? ` on "${lastCompletedPrompt.taskTitle}"`
              : ''}
            .
          </span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {lastCompletedPrompt.taskId && (
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '4px 10px', fontSize: '11px' }}
                onClick={() => {
                  const task = tasks.find(
                    (item) => item.id === lastCompletedPrompt.taskId
                  )
                  if (task && !task.completed) onToggleTask(task.id)
                  setLastCompletedPrompt(null)
                }}
              >
                Mark Task Done
              </button>
            )}
            {lastCompletedPrompt.goalId && (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '4px 10px', fontSize: '11px' }}
                onClick={() => {
                  onAdvanceGoal(lastCompletedPrompt.goalId!)
                  setLastCompletedPrompt(null)
                }}
              >
                Advance Goal
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '4px 10px', fontSize: '11px' }}
              onClick={() => setLastCompletedPrompt(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </>
  )
}
