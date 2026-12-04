import { useMemo } from 'react'
import {
  Subject,
  StudySession,
  PlantedTree,
  SongItem,
  AppTab,
  TaskItem,
  GoalItem,
  StreakSettings,
  SongPlayRecord,
  UserActivityLog
} from '../types'
import { computeStreakStats } from '../utils/streakUtils'
import {
  PlayIcon,
  PauseIcon,
  ArrowUpRightIcon,
  MusicIcon,
  CheckIcon,
  TreeIcon,
  FlameIcon
} from './Icons'

interface DashboardProps {
  subjects: Subject[]
  sessions: StudySession[]
  trees: PlantedTree[]
  tasks?: TaskItem[]
  goals?: GoalItem[]
  songPlayRecords?: SongPlayRecord[]
  activityLogs?: UserActivityLog[]
  currentSubject: Subject | null
  dailyGoalHours: number
  focusMinutes?: number
  pomoTimeLeft?: number
  pomoIsRunning?: boolean
  currentSong: SongItem | null
  isPlaying: boolean
  userProfile?: { humanName: string; hollowName: string } | null
  isHollowMode?: boolean
  streakSettings?: StreakSettings
  onTogglePlayPause: () => void
  onNavigateTab: (tab: AppTab) => void
  onToggleTask?: (taskId: string) => void
  onFocusTask?: (task: TaskItem) => void
  onOpenSubjectModal: () => void
  onOpenThemeModal: () => void
}

export function Dashboard({
  subjects,
  sessions,
  trees,
  tasks = [],
  goals = [],
  songPlayRecords = [],
  activityLogs = [],
  currentSubject,
  dailyGoalHours,
  focusMinutes = 25,
  pomoTimeLeft,
  pomoIsRunning = false,
  currentSong,
  isPlaying,
  userProfile,
  isHollowMode = false,
  streakSettings,
  onTogglePlayPause,
  onNavigateTab,
  onToggleTask,
  onFocusTask,
  onOpenSubjectModal,
  onOpenThemeModal
}: DashboardProps) {
  const topPlayedSongs = useMemo(() => {
    return [...songPlayRecords]
      .filter((r) => r.playCount > 0)
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 4)
  }, [songPlayRecords])

  const todayDateStr = useMemo(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }, [])

  const readableDate = useMemo(() => {
    return new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric'
    })
  }, [])

  const todaysTasks = useMemo(() => {
    return tasks
      .filter((t) => t.date === todayDateStr)
      .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99'))
  }, [tasks, todayDateStr])

  const todaysCompletedCount = todaysTasks.filter((t) => t.completed).length
  const activeGoals = useMemo(() => {
    const prioRank: Record<GoalItem['priority'], number> = { urgent: 0, high: 1, medium: 2, low: 3 }
    return [...goals]
      .filter((g) => !g.completed)
      .sort((a, b) => {
        if (a.targetDate && b.targetDate) return a.targetDate.localeCompare(b.targetDate)
        if (a.targetDate) return -1
        if (b.targetDate) return 1
        return prioRank[a.priority] - prioRank[b.priority]
      })
      .slice(0, 3)
  }, [goals])
  const todayStart = useMemo(() => new Date().setHours(0, 0, 0, 0), [])

  const todayMinutes = useMemo(() => {
    return sessions
      .filter((s) => s.timestamp >= todayStart)
      .reduce((acc, s) => acc + s.durationMinutes, 0)
  }, [sessions, todayStart])

  const todayHours = (todayMinutes / 60).toFixed(1)
  const goalMinutes = dailyGoalHours * 60
  const goalPercent = Math.min(100, Math.round((todayMinutes / Math.max(1, goalMinutes)) * 100))

  const totalLifetimeMinutes = useMemo(() => {
    return sessions.reduce((acc, s) => acc + s.durationMinutes, 0)
  }, [sessions])

  const streakStats = useMemo(() => {
    return computeStreakStats(sessions, streakSettings)
  }, [sessions, streakSettings])
  const streakDays = streakStats.currentStreak

  const activePersonaName = userProfile
    ? isHollowMode
      ? userProfile.hollowName
      : userProfile.humanName
    : null

  const weeklyDaysData = useMemo(() => {
    const days: Array<{ label: string; dateStr: string; minutes: number }> = []
    const now = new Date()

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const dayStart = new Date(d).setHours(0, 0, 0, 0)
      const dayEnd = new Date(d).setHours(23, 59, 59, 999)
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2)

      const dayMins = sessions
        .filter((s) => s.timestamp >= dayStart && s.timestamp <= dayEnd)
        .reduce((acc, s) => acc + s.durationMinutes, 0)

      days.push({
        label: dayLabel,
        dateStr: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        minutes: dayMins
      })
    }
    return days
  }, [sessions])

  const maxWeeklyMins = useMemo(() => {
    return Math.max(60, ...weeklyDaysData.map((d) => d.minutes))
  }, [weeklyDaysData])

  const subjectBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; color: string; minutes: number }>()
    subjects.forEach((s) => map.set(s.id, { name: s.name, color: s.color, minutes: 0 }))

    sessions.forEach((sess) => {
      const entry = map.get(sess.subjectId)
      if (entry) {
        entry.minutes += sess.durationMinutes
      } else {
        map.set(sess.subjectId, {
          name: sess.subjectName || 'Other',
          color: sess.subjectColor || '#64748b',
          minutes: sess.durationMinutes
        })
      }
    })

    const list = Array.from(map.values())
      .filter((e) => e.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes)
    const total = list.reduce((acc, e) => acc + e.minutes, 0)

    return list.map((item) => ({
      ...item,
      percentage: total > 0 ? Math.round((item.minutes / total) * 100) : 0
    }))
  }, [subjects, sessions])

  const displayPomoTime = useMemo(() => {
    const secs = typeof pomoTimeLeft === 'number' ? pomoTimeLeft : focusMinutes * 60
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }, [pomoTimeLeft, focusMinutes])

  return (
    <div className="overview-root">
      {/* Compact Editorial Header */}
      <div className="overview-header-strip">
        <div>
          <h1 className="overview-heading">
            {activePersonaName
              ? isHollowMode
                ? `Hollow Lock-In · ${activePersonaName}`
                : `Welcome back, ${activePersonaName}`
              : 'Overview'}
          </h1>
          <p className="overview-date-sub">
            {readableDate} · {todayMinutes} / {goalMinutes}m daily target
          </p>
        </div>

        <div className="overview-goal-inline">
          <div className="overview-goal-meta">
            <span>Daily goal</span>
            <span className="font-mono">{goalPercent}%</span>
          </div>
          <div className="overview-goal-track">
            <div className="overview-goal-fill" style={{ width: `${goalPercent}%` }} />
          </div>
        </div>
      </div>

      {/* 4-Column Flat Metrics Row */}
      <div className="overview-metrics-strip">
        <div className="overview-stat-tile">
          <span className="tile-label">Today</span>
          <div className="tile-val-row">
            <span className="tile-val font-mono">{todayHours}h</span>
            <span className="tile-sub">{todayMinutes}m logged</span>
          </div>
        </div>

        <div className="overview-stat-tile">
          <span className="tile-label">Streak</span>
          <div className="tile-val-row">
            <span className="tile-val font-mono">{streakDays}d</span>
            <span className="tile-sub">
              {streakStats.availableShields > 0
                ? `${streakStats.availableShields} shield${streakStats.availableShields > 1 ? 's' : ''} · Best ${streakStats.longestStreak}d`
                : streakStats.isTodayRestDay
                  ? `Rest day · Best ${streakStats.longestStreak}d`
                  : streakDays > 0
                    ? `Best ${streakStats.longestStreak}d`
                    : 'No streak yet'}
            </span>
          </div>
        </div>

        <div className="overview-stat-tile clickable" onClick={() => onNavigateTab('forest')}>
          <span className="tile-label">Trees</span>
          <div className="tile-val-row">
            <span className="tile-val font-mono">{trees.length}</span>
            <span className="tile-sub">{(totalLifetimeMinutes / 60).toFixed(1)}h total</span>
          </div>
        </div>

        <div className="overview-stat-tile clickable" onClick={() => onNavigateTab('tasks')}>
          <span className="tile-label">Today&apos;s Tasks</span>
          <div className="tile-val-row">
            <span className="tile-val font-mono">
              {todaysCompletedCount}/{todaysTasks.length}
            </span>
            <span className="tile-sub">Completed</span>
          </div>
        </div>
      </div>

      {/* Balanced 2-Column Workspace Grid */}
      <div className="overview-two-col">
        {/* Left Primary Column */}
        <div className="overview-col-stack">
          {/* Focus Launcher */}
          <section className="clean-panel">
            <div className="clean-panel-head">
              <h2 className="clean-panel-title">Focus Session</h2>
              <button
                type="button"
                className="clean-text-link"
                onClick={onOpenSubjectModal}
              >
                <span
                  className="sub-color-pip"
                  style={{ backgroundColor: currentSubject?.color || 'var(--accent-primary)' }}
                />
                <span>{currentSubject?.name || 'General'}</span>
              </button>
            </div>

            <div className="overview-timer-box">
              <div className="overview-timer-readout">
                <span className="overview-digits font-mono">{displayPomoTime}</span>
                <span className="overview-timer-caption">
                  {pomoIsRunning ? 'Pomodoro running' : `Default sprint · ${focusMinutes}m`}
                </span>
              </div>

              <div className="overview-timer-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => onNavigateTab('pomodoro')}
                >
                  <PlayIcon size={14} />
                  <span>{pomoIsRunning ? 'Open Pomodoro' : 'Start Pomodoro'}</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onNavigateTab('stopwatch')}
                >
                  Stopwatch
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onNavigateTab('timer')}
                >
                  Countdown
                </button>
              </div>
            </div>
          </section>

          {/* 7-Day Focus History */}
          <section className="clean-panel">
            <div className="clean-panel-head">
              <h2 className="clean-panel-title">Last 7 Days</h2>
              <button
                type="button"
                className="clean-icon-link"
                onClick={() => onNavigateTab('analytics')}
                title="View Analytics"
              >
                <span>Details</span>
                <ArrowUpRightIcon size={13} />
              </button>
            </div>

            <div className="overview-weekly-bars">
              {weeklyDaysData.map((d, idx) => {
                const heightPct = d.minutes > 0 ? Math.max(8, Math.round((d.minutes / maxWeeklyMins) * 100)) : 4
                return (
                  <div key={idx} className="weekly-bar-col" title={`${d.dateStr}: ${d.minutes}m`}>
                    <span className="weekly-bar-val font-mono">
                      {d.minutes > 0 ? `${d.minutes}m` : ''}
                    </span>
                    <div className="weekly-bar-track">
                      <div
                        className={`weekly-bar-fill ${d.minutes > 0 ? 'has-data' : ''}`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="weekly-bar-day">{d.label}</span>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Subject Breakdown (only shown concisely) */}
          <section className="clean-panel">
            <div className="clean-panel-head">
              <h2 className="clean-panel-title">Subjects</h2>
              <button
                type="button"
                className="clean-icon-link"
                onClick={onOpenSubjectModal}
              >
                <span>Manage</span>
                <ArrowUpRightIcon size={13} />
              </button>
            </div>

            {subjectBreakdown.length === 0 ? (
              <p className="clean-empty-note">Complete a focus session to break down time by subject.</p>
            ) : (
              <div className="subject-bars-list">
                {subjectBreakdown.slice(0, 5).map((sub, idx) => (
                  <div key={idx} className="subject-bar-row">
                    <div className="subject-bar-label-row">
                      <span className="sub-name-with-dot">
                        <span className="sub-color-pip" style={{ backgroundColor: sub.color }} />
                        <span className="sub-name-text">{sub.name}</span>
                      </span>
                      <span className="sub-pct-text font-mono">
                        {(sub.minutes / 60).toFixed(1)}h ({sub.percentage}%)
                      </span>
                    </div>
                    <div className="subject-bar-track">
                      <div
                        className="subject-bar-fill"
                        style={{ width: `${sub.percentage}%`, backgroundColor: sub.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Secondary Column */}
        <div className="overview-col-stack">
          {/* Today's Tasks (Interactive) */}
          <section className="clean-panel">
            <div className="clean-panel-head">
              <h2 className="clean-panel-title">Today&apos;s Tasks</h2>
              <button
                type="button"
                className="clean-icon-link"
                onClick={() => onNavigateTab('tasks')}
              >
                <span>Schedule</span>
                <ArrowUpRightIcon size={13} />
              </button>
            </div>

            {todaysTasks.length === 0 ? (
              <div className="clean-empty-block">
                <p className="clean-empty-note">Nothing scheduled for today.</p>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                  onClick={() => onNavigateTab('tasks')}
                >
                  Add Task
                </button>
              </div>
            ) : (
              <div className="overview-task-list">
                {todaysTasks.slice(0, 6).map((t) => {
                  const sub = subjects.find((s) => s.id === t.subjectId)
                  return (
                    <div
                      key={t.id}
                      className={`overview-task-row ${t.completed ? 'completed' : ''}`}
                      onClick={() => onToggleTask && onToggleTask(t.id)}
                    >
                      <button
                        type="button"
                        className={`overview-task-check ${t.completed ? 'checked' : ''}`}
                        aria-label={t.completed ? 'Mark incomplete' : 'Mark complete'}
                      >
                        {t.completed && <CheckIcon size={11} color="#0b0f19" />}
                      </button>
                      <span className="overview-task-title">{t.title}</span>
                      {typeof t.loggedMinutes === 'number' && t.loggedMinutes > 0 && (
                        <span className="overview-task-time font-mono">{t.loggedMinutes}m</span>
                      )}
                      {t.startTime && (
                        <span className="overview-task-time font-mono">{t.startTime}</span>
                      )}
                      {sub && (
                        <span
                          className="sub-color-pip"
                          style={{ backgroundColor: sub.color, flexShrink: 0 }}
                          title={sub.name}
                        />
                      )}
                      {onFocusTask && !t.completed && (
                        <button
                          type="button"
                          className="clean-icon-link"
                          style={{ padding: '2px 6px', fontSize: '10px' }}
                          onClick={(e) => {
                            e.stopPropagation()
                            onFocusTask(t)
                          }}
                          title="Focus on this task"
                        >
                          <PlayIcon size={10} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Audio Player Quick Control */}
          <section className="clean-panel">
            <div className="clean-panel-head">
              <h2 className="clean-panel-title">Audio</h2>
              <button
                type="button"
                className="clean-icon-link"
                onClick={() => onNavigateTab('music')}
              >
                <span>Library</span>
                <ArrowUpRightIcon size={13} />
              </button>
            </div>

            <div className="music-now-playing-snippet">
              <div className="snippet-album-artwork">
                <MusicIcon size={18} color="var(--accent-primary)" />
              </div>
              <div className="snippet-track-details">
                <span className="snippet-track-title">
                  {currentSong ? currentSong.title : 'No track selected'}
                </span>
                <span className="snippet-track-artist">
                  {currentSong ? currentSong.artist : 'Choose a song in Library'}
                </span>
              </div>
              <button
                type="button"
                className="snippet-play-btn"
                onClick={onTogglePlayPause}
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
              </button>
            </div>

            {topPlayedSongs.length > 0 && (
              <div className="overview-top-songs">
                <span className="overview-micro-label">Most played</span>
                {topPlayedSongs.map((song, idx) => (
                  <div key={song.songId} className="overview-song-row">
                    <span className="font-mono" style={{ color: 'var(--text-dim)', width: '20px' }}>
                      {idx + 1}.
                    </span>
                    <span className="overview-song-name">{song.title}</span>
                    <span className="overview-song-plays font-mono">{song.playCount}×</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Active Goals */}
          <section className="clean-panel">
            <div className="clean-panel-head">
              <h2 className="clean-panel-title">Active Goals</h2>
              <button
                type="button"
                className="clean-icon-link"
                onClick={() => onNavigateTab('goals')}
              >
                <span>All Goals</span>
                <ArrowUpRightIcon size={13} />
              </button>
            </div>

            {activeGoals.length === 0 ? (
              <div className="clean-empty-block">
                <p className="clean-empty-note">No active goals yet.</p>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                  onClick={() => onNavigateTab('goals')}
                >
                  Create Goal
                </button>
              </div>
            ) : (
              <div className="subject-bars-list">
                {activeGoals.map((goal) => {
                  const sub = goal.subjectId ? subjects.find((s) => s.id === goal.subjectId) : null
                  return (
                    <div
                      key={goal.id}
                      className="subject-bar-row"
                      style={{ cursor: 'pointer' }}
                      onClick={() => onNavigateTab('goals')}
                    >
                      <div className="subject-bar-label-row">
                        <span className="sub-name-with-dot">
                          <span
                            className="sub-color-pip"
                            style={{ backgroundColor: sub?.color || 'var(--accent-primary)' }}
                          />
                          <span className="sub-name-text">{goal.title}</span>
                        </span>
                        <span className="sub-pct-text font-mono">
                          {goal.progress}%{goal.targetDate ? ` · ${goal.targetDate}` : ''}
                        </span>
                      </div>
                      <div className="subject-bar-track">
                        <div
                          className="subject-bar-fill"
                          style={{
                            width: `${goal.progress}%`,
                            backgroundColor: sub?.color || 'var(--accent-primary)'
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Compact Recent Activity Ledger (hidden when empty) */}
          {activityLogs.length > 0 && (
            <section className="clean-panel">
              <div className="clean-panel-head">
                <h2 className="clean-panel-title">Recent Activity</h2>
                <button
                  type="button"
                  className="clean-icon-link"
                  onClick={onOpenThemeModal}
                >
                  <span>Preferences</span>
                </button>
              </div>
              <div className="overview-activity-compact">
                {activityLogs.slice(0, 4).map((log) => (
                  <div key={log.id} className="overview-act-row">
                    {log.type === 'tree' ? (
                      <TreeIcon size={12} color="#22c55e" />
                    ) : log.type === 'music' ? (
                      <MusicIcon size={12} color="#38bdf8" />
                    ) : (
                      <FlameIcon size={12} color="var(--accent-primary)" />
                    )}
                    <span className="overview-act-title">{log.title}</span>
                    <span className="overview-act-time font-mono">
                      {new Date(log.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
