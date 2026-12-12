import { useMusicStore } from '../store/useMusicStore'
import { useStudyStore } from '../store/useStudyStore'
import { useUIStore } from '../store/useUIStore'
import {
  AIIcon,
  BookOpenIcon,
  CalculatorIcon,
  ChartPieIcon,
  DashboardIcon,
  DownloadIcon,
  EqualizerIcon,
  HollowIcon,
  MindMapIcon,
  MusicIcon,
  NoteIcon,
  PaletteIcon,
  PomodoroIcon,
  SparklesIcon,
  StopwatchIcon,
  TasksIcon,
  TargetIcon,
  TimerIcon,
  TreeIcon,
  VideoIcon
} from './Icons'

export function Sidebar() {
  const activeTab = useUIStore((state) => state.activeTab)
  const setActiveTab = useUIStore((state) => state.setActiveTab)
  const isHollowMode = useUIStore((state) => state.isHollowMode)
  const setVideoPlayRequest = useUIStore((state) => state.setVideoPlayRequest)
  const setIsSubjectModalOpen = useUIStore(
    (state) => state.setIsSubjectModalOpen
  )
  const setIsThemeModalOpen = useUIStore((state) => state.setIsThemeModalOpen)
  const setIsSoundSettingsOpen = useUIStore(
    (state) => state.setIsSoundSettingsOpen
  )

  const userProfile = useStudyStore((state) => state.userProfile)
  const plantedTrees = useStudyStore((state) => state.plantedTrees)
  const tasks = useStudyStore((state) => state.tasks)
  const mindMaps = useStudyStore((state) => state.mindMaps)
  const subjects = useStudyStore((state) => state.subjects)
  const isPlaying = useMusicStore((state) => state.isPlaying)

  const pendingTasksCount = tasks.filter((task) => !task.completed).length

  return (
    <aside className="startup-sidebar">
      <div
        className="sidebar-brand-block"
        onClick={() => setActiveTab('dashboard')}
        title="Switch home"
      >
        <div className="brand-symbol-box">
          <span className={`brand-monogram ${isHollowMode ? 'hollow' : ''}`}>
            S
          </span>
        </div>
        <div className="brand-title-wrap">
          <div className="brand-name-row">
            <span className="brand-heavy-title">Switch</span>
            <span className={`brand-sub-tag ${isHollowMode ? 'hollow' : ''}`}>
              {isHollowMode ? 'Hollow' : 'Human'}
            </span>
          </div>
          <span className="brand-micro-tag">
            {userProfile
              ? isHollowMode
                ? userProfile.hollowName
                : userProfile.humanName
              : 'Workspace'}
          </span>
        </div>
      </div>

      <nav className="sidebar-nav-group">
        <span className="sidebar-group-title">Focus</span>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
          title="Daily overview and stats"
        >
          <DashboardIcon size={16} />
          <span className="nav-label-text">Overview</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'pomodoro' ? 'active' : ''}`}
          onClick={() => setActiveTab('pomodoro')}
          title="Pomodoro focus timer"
        >
          <PomodoroIcon size={16} />
          <span className="nav-label-text">Pomodoro</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'stopwatch' ? 'active' : ''}`}
          onClick={() => setActiveTab('stopwatch')}
          title="Stopwatch"
        >
          <StopwatchIcon size={16} />
          <span className="nav-label-text">Stopwatch</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'timer' ? 'active' : ''}`}
          onClick={() => setActiveTab('timer')}
          title="Countdown timer"
        >
          <TimerIcon size={16} />
          <span className="nav-label-text">Countdown</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'forest' ? 'active' : ''}`}
          onClick={() => setActiveTab('forest')}
          title="Focus forest"
        >
          <TreeIcon size={16} />
          <span className="nav-label-text">Forest</span>
          {plantedTrees.length > 0 && (
            <span className="nav-pill-count">{plantedTrees.length}</span>
          )}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => setActiveTab('tasks')}
          title="Tasks and daily schedule"
        >
          <TasksIcon size={16} />
          <span className="nav-label-text">Tasks</span>
          {pendingTasksCount > 0 && (
            <span className="nav-pill-count">{pendingTasksCount}</span>
          )}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'goals' ? 'active' : ''}`}
          onClick={() => setActiveTab('goals')}
          title="Goals and milestone targets"
        >
          <TargetIcon size={16} />
          <span className="nav-label-text">Goals</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'mindmaps' ? 'active' : ''}`}
          onClick={() => setActiveTab('mindmaps')}
          title="Concept mind maps"
        >
          <MindMapIcon size={16} />
          <span className="nav-label-text">Mind Maps</span>
          {mindMaps.length > 0 && (
            <span className="nav-pill-count">{mindMaps.length}</span>
          )}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'notes' ? 'active' : ''}`}
          onClick={() => setActiveTab('notes')}
          title="Markdown notes and Obsidian export"
        >
          <NoteIcon size={16} />
          <span className="nav-label-text">Notes</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
          title="Study analytics"
        >
          <ChartPieIcon size={16} />
          <span className="nav-label-text">Analytics</span>
        </button>

        <span className="sidebar-group-title sidebar-group-spaced">Audio</span>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'music' ? 'active' : ''}`}
          onClick={() => setActiveTab('music')}
          title="Music library"
        >
          <MusicIcon size={16} />
          <span className="nav-label-text">Library</span>
          {isPlaying && <span className="sidebar-live-wave-dot" />}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'remix' ? 'active' : ''}`}
          onClick={() => setActiveTab('remix')}
          title="Speed, pitch, and reverb processing"
        >
          <SparklesIcon size={16} />
          <span className="nav-label-text">Remix Lab</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'cinematic' ? 'active' : ''}`}
          onClick={() => setActiveTab('cinematic')}
          title="Looping video backdrop with focus controls"
        >
          <VideoIcon size={16} />
          <span className="nav-label-text">Cinema</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'namida' ? 'active' : ''}`}
          onClick={() => setActiveTab('namida')}
          title="Search and download music to local library"
        >
          <DownloadIcon size={16} />
          <span className="nav-label-text">Discover</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'videoplay' ? 'active' : ''}`}
          onClick={() => {
            setVideoPlayRequest(null)
            setActiveTab('videoplay')
          }}
          title="Watch YouTube videos inside Switch"
        >
          <VideoIcon size={16} />
          <span className="nav-label-text">Video Play</span>
          {activeTab === 'videoplay' && (
            <span className="sidebar-live-wave-dot" />
          )}
        </button>

        <span className="sidebar-group-title sidebar-group-spaced">Tools</span>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'ai' ? 'active' : ''}`}
          onClick={() => setActiveTab('ai')}
          title="Qwen and DeepSeek side by side"
        >
          <AIIcon size={16} />
          <span className="nav-label-text">AI Workspace</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'hollow' ? 'active' : ''}`}
          onClick={() => setActiveTab('hollow')}
          title="Inner Hollow"
        >
          <HollowIcon size={16} />
          <span className="nav-label-text">Inner Hollow</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'calculator' ? 'active' : ''}`}
          onClick={() => setActiveTab('calculator')}
          title="Simple calculator"
        >
          <CalculatorIcon size={16} />
          <span className="nav-label-text">Calculator</span>
        </button>
      </nav>

      <div className="sidebar-footer-group">
        <span className="sidebar-group-title">Workspace</span>

        <button
          type="button"
          className="sidebar-util-btn"
          onClick={() => setIsSubjectModalOpen(true)}
          title="Subjects Manager"
        >
          <BookOpenIcon size={15} />
          <span>Subjects</span>
          <span className="util-badge">{subjects.length}</span>
        </button>

        <button
          type="button"
          className="sidebar-util-btn"
          onClick={() => setIsThemeModalOpen(true)}
          title="Themes and Preferences"
        >
          <PaletteIcon size={15} />
          <span>Preferences</span>
        </button>

        <button
          type="button"
          className="sidebar-util-btn"
          onClick={() => setIsSoundSettingsOpen(true)}
          title="Equalizer and audio output"
        >
          <EqualizerIcon size={15} />
          <span>Sound & EQ</span>
        </button>
      </div>
    </aside>
  )
}
