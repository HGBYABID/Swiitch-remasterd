import { useStudyStore } from '../store/useStudyStore'
import { useUIStore } from '../store/useUIStore'
import type { AppTab } from '../types'
import {
  AIIcon,
  BookOpenIcon,
  CalculatorIcon,
  ChartPieIcon,
  CloseIcon,
  DashboardIcon,
  EqualizerIcon,
  MenuGridIcon,
  MindMapIcon,
  MusicIcon,
  PaletteIcon,
  PomodoroIcon,
  SyncIcon,
  TasksIcon
} from './Icons'

const FOCUS_TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'pomodoro', label: 'Pomodoro' },
  { id: 'stopwatch', label: 'Stopwatch' },
  { id: 'timer', label: 'Countdown' },
  { id: 'cinematic', label: 'Cinema' }
]

const PLAN_TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'tasks', label: 'Tasks' },
  { id: 'goals', label: 'Goals' },
  { id: 'notes', label: 'Notes' },
  { id: 'forest', label: 'Forest' }
]

const AUDIO_TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'music', label: 'Library' },
  { id: 'namida', label: 'Discover' },
  { id: 'videoplay', label: 'Video' },
  { id: 'remix', label: 'Remix' }
]

function groupForTab(tab: AppTab): 'overview' | 'focus' | 'plan' | 'audio' | 'more' {
  if (tab === 'dashboard') return 'overview'
  if (FOCUS_TABS.some((t) => t.id === tab)) return 'focus'
  if (PLAN_TABS.some((t) => t.id === tab)) return 'plan'
  if (AUDIO_TABS.some((t) => t.id === tab)) return 'audio'
  return 'more'
}

export function MobileSubTabBar() {
  const activeTab = useUIStore((state) => state.activeTab)
  const setActiveTab = useUIStore((state) => state.setActiveTab)

  const group = groupForTab(activeTab)
  const tabs =
    group === 'focus'
      ? FOCUS_TABS
      : group === 'plan'
        ? PLAN_TABS
        : group === 'audio'
          ? AUDIO_TABS
          : null

  if (!tabs || activeTab === 'cinematic') return null

  return (
    <div className="mobile-subtab-strip" role="tablist">
      {tabs.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={activeTab === item.id}
          className={`mobile-subtab-pill ${activeTab === item.id ? 'active' : ''}`}
          onClick={() => setActiveTab(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

export function MobileBottomDock() {
  const activeTab = useUIStore((state) => state.activeTab)
  const setActiveTab = useUIStore((state) => state.setActiveTab)
  const isMobileMoreOpen = useUIStore((state) => state.isMobileMoreOpen)
  const setIsMobileMoreOpen = useUIStore((state) => state.setIsMobileMoreOpen)
  const openPreferences = useUIStore((state) => state.openPreferences)
  const setIsSubjectModalOpen = useUIStore((state) => state.setIsSubjectModalOpen)
  const setIsSoundSettingsOpen = useUIStore((state) => state.setIsSoundSettingsOpen)

  const tasks = useStudyStore((state) => state.tasks)
  const subjects = useStudyStore((state) => state.subjects)
  const pendingSyncCount = useStudyStore((state) => state.pendingSyncCount)

  const activeGroup = groupForTab(activeTab)
  const pendingTasks = tasks.filter((t) => !t.completed).length

  if (activeTab === 'cinematic') return null

  return (
    <>
      {isMobileMoreOpen && (
        <div
          className="mobile-more-backdrop"
          onClick={() => setIsMobileMoreOpen(false)}
        >
          <div
            className="mobile-more-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mobile-sheet-handle" />
            <div className="mobile-more-header">
              <span>All Tools & Workspace</span>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setIsMobileMoreOpen(false)}
                aria-label="Close"
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <div className="mobile-more-grid">
              <button
                type="button"
                className={`mobile-more-tile ${activeTab === 'analytics' ? 'active' : ''}`}
                onClick={() => setActiveTab('analytics')}
              >
                <ChartPieIcon size={20} />
                <span>Analytics</span>
              </button>

              <button
                type="button"
                className={`mobile-more-tile ${activeTab === 'mindmaps' ? 'active' : ''}`}
                onClick={() => setActiveTab('mindmaps')}
              >
                <MindMapIcon size={20} />
                <span>Mind Maps</span>
              </button>

              <button
                type="button"
                className={`mobile-more-tile ${activeTab === 'calculator' ? 'active' : ''}`}
                onClick={() => setActiveTab('calculator')}
              >
                <CalculatorIcon size={20} />
                <span>Calculator</span>
              </button>

              <button
                type="button"
                className={`mobile-more-tile ${activeTab === 'ai' ? 'active' : ''}`}
                onClick={() => setActiveTab('ai')}
              >
                <AIIcon size={20} />
                <span>AI Workspace</span>
              </button>

              <button
                type="button"
                className="mobile-more-tile"
                onClick={() => {
                  setIsMobileMoreOpen(false)
                  setIsSubjectModalOpen(true)
                }}
              >
                <BookOpenIcon size={20} />
                <span>Subjects ({subjects.length})</span>
              </button>

              <button
                type="button"
                className="mobile-more-tile"
                onClick={() => {
                  setIsMobileMoreOpen(false)
                  setIsSoundSettingsOpen(true)
                }}
              >
                <EqualizerIcon size={20} />
                <span>Sound & EQ</span>
              </button>

              <button
                type="button"
                className="mobile-more-tile"
                onClick={() => openPreferences('sync')}
              >
                <SyncIcon size={20} />
                <span>
                  Device Sync{pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
                </span>
              </button>

              <button
                type="button"
                className="mobile-more-tile"
                onClick={() => openPreferences('themes')}
              >
                <PaletteIcon size={20} />
                <span>Themes & Prefs</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="mobile-bottom-dock" aria-label="Mobile Navigation">
        <button
          type="button"
          className={`mobile-dock-btn ${activeGroup === 'overview' && !isMobileMoreOpen ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          <DashboardIcon size={19} />
          <span>Overview</span>
        </button>

        <button
          type="button"
          className={`mobile-dock-btn ${activeGroup === 'focus' && !isMobileMoreOpen ? 'active' : ''}`}
          onClick={() =>
            setActiveTab(activeGroup === 'focus' ? activeTab : 'pomodoro')
          }
        >
          <PomodoroIcon size={19} />
          <span>Focus</span>
        </button>

        <button
          type="button"
          className={`mobile-dock-btn ${activeGroup === 'plan' && !isMobileMoreOpen ? 'active' : ''}`}
          onClick={() =>
            setActiveTab(activeGroup === 'plan' ? activeTab : 'tasks')
          }
        >
          <div className="mobile-dock-icon-wrap">
            <TasksIcon size={19} />
            {pendingTasks > 0 && (
              <span className="mobile-dock-badge">{pendingTasks}</span>
            )}
          </div>
          <span>Plan</span>
        </button>

        <button
          type="button"
          className={`mobile-dock-btn ${activeGroup === 'audio' && !isMobileMoreOpen ? 'active' : ''}`}
          onClick={() =>
            setActiveTab(activeGroup === 'audio' ? activeTab : 'music')
          }
        >
          <MusicIcon size={19} />
          <span>Audio</span>
        </button>

        <button
          type="button"
          className={`mobile-dock-btn ${isMobileMoreOpen || activeGroup === 'more' ? 'active' : ''}`}
          onClick={() => setIsMobileMoreOpen(!isMobileMoreOpen)}
        >
          <div className="mobile-dock-icon-wrap">
            <MenuGridIcon size={19} />
            {pendingSyncCount > 0 && <span className="mobile-dock-dot" />}
          </div>
          <span>More</span>
        </button>
      </nav>
    </>
  )
}
