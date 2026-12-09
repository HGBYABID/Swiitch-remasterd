import { useState, useMemo } from 'react'
import { Subject, StudySession, TaskItem, SongPlayRecord, StreakSettings } from '../types'
import { computeStreakStats, formatLocalYMD } from '../utils/streakUtils'
import {
  ChartPieIcon,
  TrashIcon,
  SparklesIcon,
  FlameIcon,
  TargetIcon,
  TrendingUpIcon,
  PomodoroIcon,
  StopwatchIcon,
  TimerIcon,
  MusicIcon,
  TasksIcon,
  DownloadIcon
} from './Icons'

interface AnalyticsProps {
  subjects: Subject[]
  sessions: StudySession[]
  tasks?: TaskItem[]
  songPlayRecords?: SongPlayRecord[]
  dailyGoalHours?: number
  streakSettings?: StreakSettings
  onDeleteSession: (sessionId: string) => void
}

export function Analytics({
  subjects,
  sessions,
  tasks = [],
  songPlayRecords = [],
  dailyGoalHours = 3,
  streakSettings,
  onDeleteSession
}: AnalyticsProps) {
  const [activeSubjectHover, setActiveSubjectHover] = useState<string | null>(null)
  const [timeRange, setTimeRange] = useState<'all' | '7days' | '30days' | '90days'>('all')
  const [heatmapWindow, setHeatmapWindow] = useState<'12weeks' | 'year'>('12weeks')
  const [hoveredHeatmapDay, setHoveredHeatmapDay] = useState<{
    dateStr: string
    minutes: number
    count: number
  } | null>(null)
  const [historySubjectFilter, setHistorySubjectFilter] = useState<string>('all')
  const [historyModeFilter, setHistoryModeFilter] = useState<
    'all' | 'pomodoro' | 'stopwatch' | 'timer'
  >('all')

  // Top Most-Played Songs (100% real user playback)
  const topPlayedSongs = useMemo(() => {
    return [...songPlayRecords]
      .filter((s) => s.playCount > 0)
      .sort((a, b) => b.playCount - a.playCount)
  }, [songPlayRecords])

  const totalAudioMinutes = useMemo(() => {
    return songPlayRecords.reduce((acc, s) => acc + Math.round(s.totalListenSeconds / 60), 0)
  }, [songPlayRecords])

  // Task & Time-Block metrics (100% real user data)
  const taskStats = useMemo(() => {
    const total = tasks.length
    const completed = tasks.filter((t) => t.completed).length
    const pending = total - completed
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0
    return { total, completed, pending, rate }
  }, [tasks])

  // Filtered sessions based on top timeRange selector
  const displayedSessions = useMemo(() => {
    if (timeRange === 'all') return sessions
    const days = timeRange === '7days' ? 7 : timeRange === '30days' ? 30 : 90
    const cutoff = Date.now() - days * 86400000
    return sessions.filter((s) => s.timestamp >= cutoff)
  }, [sessions, timeRange])

  // Total study minutes (REAL, strictly starts at 0)
  const totalMinutes = useMemo(() => {
    return displayedSessions.reduce((acc, s) => acc + s.durationMinutes, 0)
  }, [displayedSessions])

  const totalHours = (totalMinutes / 60).toFixed(1)

  // Average session length
  const avgSessionMinutes = useMemo(() => {
    if (displayedSessions.length === 0) return 0
    return Math.round(totalMinutes / displayedSessions.length)
  }, [displayedSessions, totalMinutes])

  // Study Streak (Protected by rest days & earned shields)
  const streakStats = useMemo(() => {
    return computeStreakStats(sessions, streakSettings)
  }, [sessions, streakSettings])
  const streakDays = streakStats.currentStreak

  // Weekly target & week-over-week comparison (Mon..Sun)
  const weeklyMomentum = useMemo(() => {
    const now = new Date()
    const dayIdx = (now.getDay() + 6) % 7 // Mon=0..Sun=6
    const thisWeekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayIdx).getTime()
    const lastWeekStart = thisWeekStart - 7 * 86400000

    let thisWeekMins = 0
    let lastWeekMins = 0
    for (const s of sessions) {
      if (s.timestamp >= thisWeekStart) {
        thisWeekMins += s.durationMinutes
      } else if (s.timestamp >= lastWeekStart && s.timestamp < thisWeekStart) {
        lastWeekMins += s.durationMinutes
      }
    }

    const activeDaysPerWeek = Math.max(1, 7 - (streakSettings?.restDays?.length || 0))
    const targetHours = streakSettings?.weeklyGoalHours || dailyGoalHours * activeDaysPerWeek
    const targetMins = Math.max(60, Math.round(targetHours * 60))
    const targetPct = Math.min(100, Math.round((thisWeekMins / targetMins) * 100))

    const deltaPct =
      lastWeekMins > 0
        ? Math.round(((thisWeekMins - lastWeekMins) / lastWeekMins) * 100)
        : thisWeekMins > 0
          ? 100
          : 0

    return {
      thisWeekMins,
      lastWeekMins,
      targetHours: Number(targetHours.toFixed(1)),
      targetPct,
      deltaPct
    }
  }, [sessions, dailyGoalHours, streakSettings])

  // Human vs Hollow mode breakdown
  const personaStats = useMemo(() => {
    let humanMins = 0
    let humanCount = 0
    let hollowMins = 0
    let hollowCount = 0

    for (const s of displayedSessions) {
      if (s.persona === 'hollow') {
        hollowMins += s.durationMinutes
        hollowCount += 1
      } else {
        humanMins += s.durationMinutes
        humanCount += 1
      }
    }

    const total = Math.max(1, humanMins + hollowMins)
    return {
      humanMins,
      humanCount,
      humanPct: Math.round((humanMins / total) * 100),
      hollowMins,
      hollowCount,
      hollowPct: Math.round((hollowMins / total) * 100)
    }
  }, [displayedSessions])

  // Consistency Heatmap (12 weeks = 84 days, Full Year = 364 days aligned to Monday columns)
  const heatmapColumns = useMemo(() => {
    const dayTotals = new Map<string, { minutes: number; count: number }>()
    for (const s of sessions) {
      const ymd = formatLocalYMD(new Date(s.timestamp))
      const cur = dayTotals.get(ymd) || { minutes: 0, count: 0 }
      cur.minutes += s.durationMinutes
      cur.count += 1
      dayTotals.set(ymd, cur)
    }

    const weeks = heatmapWindow === 'year' ? 52 : 12
    const today = new Date()
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    const todayWeekday = (todayStart.getDay() + 6) % 7 // Mon=0..Sun=6
    const startMonday = new Date(todayStart)
    startMonday.setDate(todayStart.getDate() - todayWeekday - (weeks - 1) * 7)

    const targetMins = Math.max(30, dailyGoalHours * 60)
    const shieldSet = new Set(streakStats.usedShieldDates)
    const restSet = new Set(streakSettings?.restDays || [])

    const cols: Array<
      Array<{
        ymd: string
        label: string
        minutes: number
        count: number
        level: 0 | 1 | 2 | 3 | 4
        isFuture: boolean
        isShielded: boolean
        isRest: boolean
      }>
    > = []

    const cursor = new Date(startMonday)
    for (let w = 0; w < weeks; w++) {
      const col: (typeof cols)[number] = []
      for (let d = 0; d < 7; d++) {
        const ymd = formatLocalYMD(cursor)
        const isFuture = cursor.getTime() > todayStart.getTime()
        const entry = dayTotals.get(ymd) || { minutes: 0, count: 0 }
        let level: 0 | 1 | 2 | 3 | 4 = 0
        if (entry.minutes > 0) {
          const ratio = entry.minutes / targetMins
          level = ratio >= 1 ? 4 : ratio >= 0.6 ? 3 : ratio >= 0.25 ? 2 : 1
        }
        col.push({
          ymd,
          label: cursor.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
          minutes: entry.minutes,
          count: entry.count,
          level,
          isFuture,
          isShielded: shieldSet.has(ymd),
          isRest: restSet.has(cursor.getDay())
        })
        cursor.setDate(cursor.getDate() + 1)
      }
      cols.push(col)
    }
    return cols
  }, [sessions, heatmapWindow, dailyGoalHours, streakStats.usedShieldDates, streakSettings])

  // Subject breakdown for Pie / Donut Chart
  const subjectBreakdown = useMemo(() => {
    const map = new Map<string, { subject: Subject; minutes: number }>()

    subjects.forEach((sub) => {
      map.set(sub.id, { subject: sub, minutes: 0 })
    })

    displayedSessions.forEach((sess) => {
      const entry = map.get(sess.subjectId)
      if (entry) {
        entry.minutes += sess.durationMinutes
      } else {
        map.set(sess.subjectId, {
          subject: {
            id: sess.subjectId,
            name: sess.subjectName || 'Other',
            color: sess.subjectColor || '#64748b',
            createdAt: sess.timestamp
          },
          minutes: sess.durationMinutes
        })
      }
    })

    const list = Array.from(map.values()).filter((e) => e.minutes > 0)
    list.sort((a, b) => b.minutes - a.minutes)
    return list
  }, [subjects, displayedSessions])

  const leadingSubject = subjectBreakdown.length > 0 ? subjectBreakdown[0] : null

  // Weekly study breakdown for Bar Graph (Past 7 Days)
  const weeklyData = useMemo(() => {
    const days: Array<{ dayName: string; dateStr: string; minutes: number }> = []
    const now = new Date()

    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(now.getDate() - i)
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
      const dayEnd = dayStart + 86400000

      const dayMinutes = sessions
        .filter((s) => s.timestamp >= dayStart && s.timestamp < dayEnd)
        .reduce((acc, s) => acc + s.durationMinutes, 0)

      days.push({
        dayName: d.toLocaleDateString(undefined, { weekday: 'short' }),
        dateStr: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        minutes: dayMinutes
      })
    }
    return days
  }, [sessions])

  // Mode breakdown (Pomodoro vs Stopwatch vs Countdown)
  const modeBreakdown = useMemo(() => {
    let pomoMins = 0
    let pomoCount = 0
    let stopMins = 0
    let stopCount = 0
    let timerMins = 0
    let timerCount = 0

    displayedSessions.forEach((s) => {
      if (s.mode === 'pomodoro') {
        pomoMins += s.durationMinutes
        pomoCount++
      } else if (s.mode === 'stopwatch') {
        stopMins += s.durationMinutes
        stopCount++
      } else if (s.mode === 'timer') {
        timerMins += s.durationMinutes
        timerCount++
      }
    })

    const total = totalMinutes || 1

    return [
      {
        mode: 'Pomodoro Focus',
        id: 'pomodoro',
        minutes: pomoMins,
        count: pomoCount,
        percentage: Math.round((pomoMins / total) * 100),
        color: '#c6ff00'
      },
      {
        mode: 'Precision Stopwatch',
        id: 'stopwatch',
        minutes: stopMins,
        count: stopCount,
        percentage: Math.round((stopMins / total) * 100),
        color: '#38bdf8'
      },
      {
        mode: 'Countdown Dial',
        id: 'timer',
        minutes: timerMins,
        count: timerCount,
        percentage: Math.round((timerMins / total) * 100),
        color: '#ff782d'
      }
    ]
  }, [displayedSessions, totalMinutes])

  // Chronotype / Time-of-day study rhythm
  const rhythmBreakdown = useMemo(() => {
    let morning = 0 // 06 - 12
    let afternoon = 0 // 12 - 18
    let evening = 0 // 18 - 24
    let night = 0 // 00 - 06

    displayedSessions.forEach((s) => {
      const hour = new Date(s.timestamp).getHours()
      if (hour >= 6 && hour < 12) morning += s.durationMinutes
      else if (hour >= 12 && hour < 18) afternoon += s.durationMinutes
      else if (hour >= 18 && hour < 24) evening += s.durationMinutes
      else night += s.durationMinutes
    })

    const total = totalMinutes || 1

    return [
      {
        name: 'Morning',
        hours: '06:00 - 12:00',
        minutes: morning,
        pct: Math.round((morning / total) * 100)
      },
      {
        name: 'Afternoon',
        hours: '12:00 - 18:00',
        minutes: afternoon,
        pct: Math.round((afternoon / total) * 100)
      },
      {
        name: 'Evening',
        hours: '18:00 - 24:00',
        minutes: evening,
        pct: Math.round((evening / total) * 100)
      },
      {
        name: 'Night Owl',
        hours: '00:00 - 06:00',
        minutes: night,
        pct: Math.round((night / total) * 100)
      }
    ]
  }, [displayedSessions, totalMinutes])

  // Donut chart path calculations
  const donutPaths = useMemo(() => {
    if (totalMinutes === 0 || subjectBreakdown.length === 0) return []

    let cumulativeAngle = 0
    const cx = 110
    const cy = 110
    const outerR = 90
    const innerR = 58

    return subjectBreakdown.map((item) => {
      const sliceAngle = (item.minutes / totalMinutes) * 2 * Math.PI
      const startAngle = cumulativeAngle
      const endAngle = cumulativeAngle + sliceAngle
      cumulativeAngle = endAngle

      const x1 = cx + outerR * Math.cos(startAngle)
      const y1 = cy + outerR * Math.sin(startAngle)
      const x2 = cx + outerR * Math.cos(endAngle)
      const y2 = cy + outerR * Math.sin(endAngle)

      const x3 = cx + innerR * Math.cos(endAngle)
      const y3 = cy + innerR * Math.sin(endAngle)
      const x4 = cx + innerR * Math.cos(startAngle)
      const y4 = cy + innerR * Math.sin(startAngle)

      const largeArc = sliceAngle > Math.PI ? 1 : 0

      const pathData = [
        `M ${x1} ${y1}`,
        `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2}`,
        `L ${x3} ${y3}`,
        `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4} ${y4}`,
        'Z'
      ].join(' ')

      const percentage = Math.round((item.minutes / totalMinutes) * 100)

      return {
        id: item.subject.id,
        name: item.subject.name,
        color: item.subject.color,
        minutes: item.minutes,
        percentage,
        pathData
      }
    })
  }, [subjectBreakdown, totalMinutes])

  const maxWeeklyMinutes = Math.max(...weeklyData.map((d) => d.minutes), 60)

  // Filtered session logs for History Audit
  const historyFilteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (historySubjectFilter !== 'all' && s.subjectId !== historySubjectFilter) return false
      if (historyModeFilter !== 'all' && s.mode !== historyModeFilter) return false
      return true
    })
  }, [sessions, historySubjectFilter, historyModeFilter])

  const handleExportCsv = async () => {
    if (historyFilteredSessions.length === 0) return
    const escapeCsv = (val: string | number | undefined) => {
      const str = String(val ?? '')
      if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`
      return str
    }
    const header = ['Date', 'ISO Timestamp', 'Mode', 'Persona', 'Subject', 'Task', 'Duration (Minutes)', 'Tree Species']
    const rows = historyFilteredSessions.map((s) => {
      const d = new Date(s.timestamp)
      return [
        escapeCsv(d.toLocaleString()),
        escapeCsv(d.toISOString()),
        escapeCsv(s.mode),
        escapeCsv(s.persona || 'human'),
        escapeCsv(s.subjectName || 'General'),
        escapeCsv(s.taskTitle || ''),
        escapeCsv(s.durationMinutes),
        escapeCsv(s.treeType || '')
      ].join(',')
    })
    const csvContent = [header.join(','), ...rows].join('\n')
    const defaultName = `switch_sessions_${new Date().toISOString().slice(0, 10)}.csv`

    if (window.api?.saveTextFile) {
      await window.api.saveTextFile(defaultName, csvContent)
      return
    }
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = defaultName
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="study-tab-pane analytics-container">
      {/* Header Bar */}
      <div className="analytics-header-banner">
        <div className="analytics-header-left">
          <h2 className="analytics-main-title">Analytics</h2>
          <p className="analytics-main-desc">
            Study hours, subject split, and session log.
          </p>
        </div>

        <div className="analytics-header-right">
          <div className="time-range-segmented-btn">
            {(
              [
                { id: '7days', label: '7D' },
                { id: '30days', label: '30D' },
                { id: '90days', label: '90D' },
                { id: 'all', label: 'All Time' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`segmented-pill ${timeRange === opt.id ? 'active' : ''}`}
                onClick={() => setTimeRange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Top Executive KPI Cards (Strictly starts at 0, no mock numbers) */}
      <div className="analytics-metrics-grid">
        {/* Metric 1 */}
        <div className="metric-box">
          <div className="metric-header">
            <span className="metric-title">Total Focus Time</span>
            <ChartPieIcon size={16} color="var(--accent-primary)" />
          </div>
          <span className="metric-big-num">{totalHours} hrs</span>
          <span className="metric-subtext">{totalMinutes} focused minutes logged</span>
        </div>

        {/* Metric 2 */}
        <div className="metric-box">
          <div className="metric-header">
            <span className="metric-title">Completed Sessions</span>
            <SparklesIcon size={16} color="var(--accent-primary)" />
          </div>
          <span className="metric-big-num">{displayedSessions.length}</span>
          <span className="metric-subtext">{avgSessionMinutes}m average duration</span>
        </div>

        {/* Metric 3 */}
        <div className="metric-box">
          <div className="metric-header">
            <span className="metric-title">Study Streak</span>
            <FlameIcon size={16} color="#ff782d" />
          </div>
          <span className="metric-big-num">{streakDays} Days</span>
          <span className="metric-subtext">
            Best {streakStats.longestStreak}d · {streakStats.availableShields} shield
            {streakStats.availableShields === 1 ? '' : 's'}
            {streakStats.shieldSavedYesterday ? ' (saved yesterday)' : ''}
          </span>
        </div>

        {/* Metric 4 */}
        <div className="metric-box">
          <div className="metric-header">
            <span className="metric-title">Leading Subject</span>
            <TargetIcon size={16} color="var(--accent-primary)" />
          </div>
          <span className="metric-big-num" style={{ fontSize: '18px' }}>
            {leadingSubject ? leadingSubject.subject.name : 'None yet'}
          </span>
          <span className="metric-subtext">
            {leadingSubject
              ? `${(leadingSubject.minutes / 60).toFixed(1)} hrs recorded`
              : 'Zero sessions logged'}
          </span>
        </div>
      </div>

      {/* Dual Graphs: Donut Pie on Left + Weekly Velocity on Right */}
      <div className="analytics-charts-grid">
        {/* DONUT PIE CHART CARD */}
        <div className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Subject Distribution</h3>
            </div>
            <span className="chart-subtitle">Focus share per subject</span>
          </div>

          {totalMinutes === 0 ? (
            <div className="empty-chart-state">
              <div className="blueprint-donut-hollow">
                <svg width="180" height="180" viewBox="0 0 180 180">
                  <circle
                    cx="90"
                    cy="90"
                    r="68"
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="16"
                    strokeDasharray="6 6"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r="48"
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="2"
                  />
                </svg>
                <span className="blueprint-label">0%</span>
              </div>
              <p className="empty-hint-headline">No study sessions recorded yet</p>
              <span className="empty-hint-detail">
                Complete a focus session to view your subject breakdown.
              </span>
            </div>
          ) : (
            <div className="donut-chart-layout">
              <div className="donut-svg-wrap">
                <svg width="220" height="220" viewBox="0 0 220 220">
                  <g transform="rotate(-90 110 110)">
                    {donutPaths.map((slice) => {
                      const isHovered = activeSubjectHover === slice.id
                      return (
                        <path
                          key={slice.id}
                          d={slice.pathData}
                          fill={slice.color}
                          stroke="var(--bg-card)"
                          strokeWidth="2.5"
                          opacity={activeSubjectHover && !isHovered ? 0.45 : 1}
                          style={{
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            transformOrigin: '110px 110px',
                            transform: isHovered ? 'scale(1.03)' : 'scale(1)'
                          }}
                          onMouseEnter={() => setActiveSubjectHover(slice.id)}
                          onMouseLeave={() => setActiveSubjectHover(null)}
                        />
                      )
                    })}
                  </g>
                </svg>
                <div className="donut-center-readout">
                  <span className="donut-center-number">{totalHours}h</span>
                  <span className="donut-center-sub">Total</span>
                </div>
              </div>

              {/* Legend List */}
              <div className="donut-legend">
                {donutPaths.map((slice) => {
                  const isHovered = activeSubjectHover === slice.id
                  return (
                    <div
                      key={slice.id}
                      className={`legend-row ${isHovered ? 'hovered' : ''}`}
                      onMouseEnter={() => setActiveSubjectHover(slice.id)}
                      onMouseLeave={() => setActiveSubjectHover(null)}
                    >
                      <div className="legend-left">
                        <span
                          className="legend-color-dot"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="legend-name">{slice.name}</span>
                      </div>
                      <div className="legend-right">
                        <span className="legend-percentage">{slice.percentage}%</span>
                        <span className="legend-time">
                          {slice.minutes >= 60
                            ? `${(slice.minutes / 60).toFixed(1)}h`
                            : `${slice.minutes}m`}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* WEEKLY FOCUS VELOCITY BAR CHART */}
        <div className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Weekly Focus Hours</h3>
            </div>
            <span className="chart-subtitle">Past 7 days activity</span>
          </div>

          <div className="bar-graph-wrap">
            <div className="bars-flex-container">
              {weeklyData.map((day, idx) => {
                const heightPercent =
                  day.minutes > 0 ? Math.max(8, (day.minutes / maxWeeklyMinutes) * 100) : 4
                const hoursVal = (day.minutes / 60).toFixed(1)

                return (
                  <div key={idx} className="bar-column">
                    <span className="bar-val-label">{day.minutes > 0 ? `${hoursVal}h` : ''}</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{
                          height: `${heightPercent}%`,
                          backgroundColor:
                            day.minutes > 0 ? 'var(--accent-primary)' : 'var(--border-subtle)'
                        }}
                      />
                    </div>
                    <span className="bar-day-name">{day.dayName}</span>
                    <span className="bar-date-sub">{day.dateStr}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Deep Productivity Insights Grid: Mode Distribution + Chronotype Rhythm */}
      <div className="analytics-charts-grid">
        {/* Method Distribution Card */}
        <div className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Focus Mode Breakdown</h3>
            </div>
            <span className="chart-subtitle">Time distribution by technique</span>
          </div>

          <div className="mode-breakdown-list">
            {modeBreakdown.map((m) => (
              <div key={m.id} className="mode-item-block">
                <div className="mode-item-header">
                  <div className="mode-label-cluster">
                    {m.id === 'pomodoro' && <PomodoroIcon size={15} color={m.color} />}
                    {m.id === 'stopwatch' && <StopwatchIcon size={15} color={m.color} />}
                    {m.id === 'timer' && <TimerIcon size={15} color={m.color} />}
                    <span className="mode-name-title">{m.mode}</span>
                  </div>
                  <div className="mode-stat-cluster">
                    <span className="mode-count-sub">{m.count} sessions</span>
                    <span className="mode-time-main">
                      {m.minutes}m ({m.percentage}%)
                    </span>
                  </div>
                </div>

                <div className="mode-track-bar">
                  <div
                    className="mode-fill-bar"
                    style={{
                      width: `${totalMinutes > 0 ? m.percentage : 0}%`,
                      backgroundColor: m.color
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Productivity Rhythm (Time of Day) */}
        <div className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Productivity Rhythm</h3>
            </div>
            <span className="chart-subtitle">Focus output by time of day</span>
          </div>

          <div className="rhythm-quad-grid">
            {rhythmBreakdown.map((r, i) => (
              <div key={i} className="rhythm-quad-cell">
                <div className="rhythm-cell-top">
                  <span className="rhythm-period-title">{r.name}</span>
                  <span className="rhythm-pct-pill">{r.pct}%</span>
                </div>
                <span className="rhythm-hours-tag">{r.hours}</span>
                <div className="rhythm-mini-track">
                  <div
                    className="rhythm-mini-fill"
                    style={{ width: `${totalMinutes > 0 ? r.pct : 0}%` }}
                  />
                </div>
                <span className="rhythm-mins-label">{r.minutes}m logged</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Weekly Target & Human/Hollow Persona Split */}
      <div className="analytics-charts-grid">
        <div className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Weekly Focus Target</h3>
            </div>
            <span className="chart-subtitle">
              {(weeklyMomentum.thisWeekMins / 60).toFixed(1)}h / {weeklyMomentum.targetHours}h target
              ({weeklyMomentum.deltaPct >= 0 ? `+${weeklyMomentum.deltaPct}%` : `${weeklyMomentum.deltaPct}%`} vs last week)
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
            <div className="mode-track-bar" style={{ height: '10px' }}>
              <div
                className="mode-fill-bar"
                style={{
                  width: `${weeklyMomentum.targetPct}%`,
                  backgroundColor: 'var(--accent-primary)'
                }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '12px',
                color: 'var(--text-muted)'
              }}
            >
              <span>This week: {weeklyMomentum.thisWeekMins}m</span>
              <span>Last week: {weeklyMomentum.lastWeekMins}m</span>
              <span className="font-mono" style={{ color: 'var(--accent-primary)' }}>
                {weeklyMomentum.targetPct}%
              </span>
            </div>
          </div>
        </div>

        <div className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Human vs. Hollow Output</h3>
            </div>
            <span className="chart-subtitle">
              Switch persona split across {displayedSessions.length} sessions
            </span>
          </div>

          <div className="mode-breakdown-list">
            <div className="mode-item-block">
              <div className="mode-item-header">
                <span className="mode-name-title">Human Mode</span>
                <span className="mode-time-main">
                  {personaStats.humanCount} sessions · {personaStats.humanMins}m ({personaStats.humanPct}%)
                </span>
              </div>
              <div className="mode-track-bar">
                <div
                  className="mode-fill-bar"
                  style={{
                    width: `${totalMinutes > 0 ? personaStats.humanPct : 0}%`,
                    backgroundColor: '#38bdf8'
                  }}
                />
              </div>
            </div>

            <div className="mode-item-block">
              <div className="mode-item-header">
                <span className="mode-name-title">Hollow Mode</span>
                <span className="mode-time-main">
                  {personaStats.hollowCount} sessions · {personaStats.hollowMins}m ({personaStats.hollowPct}%)
                </span>
              </div>
              <div className="mode-track-bar">
                <div
                  className="mode-fill-bar"
                  style={{
                    width: `${totalMinutes > 0 ? personaStats.hollowPct : 0}%`,
                    backgroundColor: '#ff2a4f'
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Study Consistency Heatmap */}
      <div className="chart-card">
        <div className="chart-card-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 className="chart-title">Consistency Heatmap</h3>
            <span className="chart-subtitle">
              {hoveredHeatmapDay
                ? `${hoveredHeatmapDay.dateStr}: ${hoveredHeatmapDay.minutes}m (${hoveredHeatmapDay.count} sessions)`
                : `${streakStats.activeDaysCount} active study days · ${streakStats.availableShields} streak shield${streakStats.availableShields === 1 ? '' : 's'} ready`}
            </span>
          </div>

          <div className="history-mode-chips">
            <button
              type="button"
              className={`history-mode-btn ${heatmapWindow === '12weeks' ? 'active' : ''}`}
              onClick={() => setHeatmapWindow('12weeks')}
            >
              12 Weeks
            </button>
            <button
              type="button"
              className={`history-mode-btn ${heatmapWindow === 'year' ? 'active' : ''}`}
              onClick={() => setHeatmapWindow('year')}
            >
              Full Year
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: heatmapWindow === 'year' ? '3px' : '6px',
            overflowX: 'auto',
            paddingBottom: '4px'
          }}
        >
          {heatmapColumns.map((col, wIdx) => (
            <div
              key={wIdx}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: heatmapWindow === 'year' ? '3px' : '5px',
                flex: heatmapWindow === '12weeks' ? '1 1 0' : '0 0 auto'
              }}
            >
              {col.map((cell) => {
                const bg = cell.isFuture
                  ? 'transparent'
                  : cell.level === 4
                    ? 'var(--accent-primary)'
                    : cell.level === 3
                      ? 'color-mix(in srgb, var(--accent-primary) 72%, transparent)'
                      : cell.level === 2
                        ? 'color-mix(in srgb, var(--accent-primary) 45%, transparent)'
                        : cell.level === 1
                          ? 'color-mix(in srgb, var(--accent-primary) 22%, transparent)'
                          : 'rgba(255, 255, 255, 0.05)'
                return (
                  <div
                    key={cell.ymd}
                    title={
                      cell.isFuture
                        ? cell.label
                        : `${cell.label}: ${cell.minutes}m (${cell.count} sessions)${cell.isShielded ? ' · Shielded' : cell.isRest ? ' · Rest day' : ''}`
                    }
                    onMouseEnter={() =>
                      !cell.isFuture &&
                      setHoveredHeatmapDay({
                        dateStr: cell.label,
                        minutes: cell.minutes,
                        count: cell.count
                      })
                    }
                    onMouseLeave={() => setHoveredHeatmapDay(null)}
                    style={{
                      width: heatmapWindow === 'year' ? '11px' : '100%',
                      minWidth: heatmapWindow === 'year' ? '11px' : '14px',
                      height: heatmapWindow === 'year' ? '11px' : '16px',
                      borderRadius: '3px',
                      background: bg,
                      border: cell.isShielded
                        ? '1px solid #38bdf8'
                        : cell.isRest && cell.minutes === 0 && !cell.isFuture
                          ? '1px dashed var(--border-subtle)'
                          : '1px solid rgba(255, 255, 255, 0.06)',
                      opacity: cell.isFuture ? 0.15 : 1
                    }}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Audio Analytics & Task Efficiency Grid (Requirements 7 & 8) */}
      <div className="analytics-charts-grid">
        {/* Most-Played Songs Card */}
        <div className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Most-Played Study Tracks</h3>
            </div>
            <span className="chart-subtitle">
              {topPlayedSongs.length} unique tracks • {totalAudioMinutes}m total audio time
            </span>
          </div>

          {topPlayedSongs.length === 0 ? (
            <div className="empty-history-state" style={{ minHeight: '180px' }}>
              <MusicIcon size={32} color="var(--text-dim)" />
              <p>No songs played yet.</p>
              <span>Play tracks from Audio Studio to track your most-played study music.</span>
            </div>
          ) : (
            <div className="most-played-analytics-table">
              <div className="table-header-row">
                <span># Rank</span>
                <span>Track & Artist</span>
                <span>Play Count</span>
                <span>Listen Time</span>
              </div>
              <div className="table-body-scroll" style={{ maxHeight: '220px' }}>
                {topPlayedSongs.slice(0, 10).map((song, idx) => (
                  <div key={song.songId} className="session-log-row">
                    <span
                      className="col-date font-mono"
                      style={{ fontWeight: 800, color: 'var(--accent-primary)' }}
                    >
                      #{idx + 1}
                    </span>
                    <span
                      className="col-title"
                      style={{ flex: 1.5, display: 'flex', flexDirection: 'column' }}
                    >
                      <strong style={{ fontSize: '13px', color: 'var(--text-main)' }}>
                        {song.title}
                      </strong>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {song.artist}
                      </span>
                    </span>
                    <span className="col-mode">
                      <span
                        className="mode-pill-tag"
                        style={{
                          background: 'var(--accent-muted)',
                          color: 'var(--accent-primary)'
                        }}
                      >
                        {song.playCount} {song.playCount === 1 ? 'play' : 'plays'}
                      </span>
                    </span>
                    <span className="col-duration font-mono">
                      {Math.max(1, Math.round(song.totalListenSeconds / 60))} mins
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Task & Time-Block Analytics Card */}
        <div className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Time-Block & Task Completion</h3>
            </div>
            <span className="chart-subtitle">
              {taskStats.completed} of {taskStats.total} tasks completed ({taskStats.rate}%)
            </span>
          </div>

          {taskStats.total === 0 ? (
            <div className="empty-history-state" style={{ minHeight: '180px' }}>
              <TasksIcon size={32} color="var(--text-dim)" />
              <p>No tasks recorded yet.</p>
              <span>
                Create tasks or plan time blocks in the Tasks tab to see your execution rate here.
              </span>
            </div>
          ) : (
            <div className="task-analytics-metrics-panel">
              <div className="task-progress-overview">
                <div className="task-progress-label-row">
                  <span>Overall Task Completion Rate</span>
                  <span className="rate-text font-mono">{taskStats.rate}%</span>
                </div>
                <div className="task-progress-bar-track">
                  <div className="task-progress-bar-fill" style={{ width: `${taskStats.rate}%` }} />
                </div>
              </div>

              <div className="task-metrics-quad-grid">
                <div className="task-quad-cell">
                  <span className="quad-label">Total Tasks</span>
                  <span className="quad-value font-mono">{taskStats.total}</span>
                </div>
                <div className="task-quad-cell">
                  <span className="quad-label">Completed</span>
                  <span className="quad-value font-mono completed">{taskStats.completed}</span>
                </div>
                <div className="task-quad-cell">
                  <span className="quad-label">Pending</span>
                  <span className="quad-value font-mono pending">{taskStats.pending}</span>
                </div>
                <div className="task-quad-cell">
                  <span className="quad-label">Success Rate</span>
                  <span className="quad-value font-mono accent">{taskStats.rate}%</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Session History Log Table */}
      <div className="chart-card session-history-card">
        <div className="chart-card-header session-audit-header">
          <div>
            <h3 className="chart-title">Verified Study Sessions</h3>
            <span className="chart-subtitle">{sessions.length} total logged sessions</span>
          </div>

          {/* Table Filters */}
          <div className="history-filters-cluster">
            {historyFilteredSessions.length > 0 && (
              <button
                type="button"
                className="secondary-pill-btn"
                onClick={() => void handleExportCsv()}
                title="Export filtered sessions as CSV"
              >
                <DownloadIcon size={13} />
                <span>Export CSV</span>
              </button>
            )}
            <select
              value={historySubjectFilter}
              onChange={(e) => setHistorySubjectFilter(e.target.value)}
              className="history-select-dropdown"
            >
              <option value="all">All Subjects</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>

            <div className="history-mode-chips">
              {(['all', 'pomodoro', 'stopwatch', 'timer'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`history-mode-btn ${historyModeFilter === mode ? 'active' : ''}`}
                  onClick={() => setHistoryModeFilter(mode)}
                >
                  {mode === 'all' ? 'All' : mode.charAt(0).toUpperCase() + mode.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {historyFilteredSessions.length === 0 ? (
          <div className="empty-history-state">
            <TrendingUpIcon size={28} color="var(--text-dim)" />
            <p>No study logs recorded yet.</p>
            <span>
              Finish a study session in Pomodoro, Stopwatch, or Timer to see your full logs here.
            </span>
          </div>
        ) : (
          <div className="session-history-table">
            <div className="table-header-row">
              <span>Date & Time</span>
              <span>Mode</span>
              <span>Subject</span>
              <span>Duration</span>
              <span>Action</span>
            </div>
            <div className="table-body-scroll">
              {historyFilteredSessions.map((sess) => (
                <div key={sess.id} className="session-log-row">
                  <span className="col-date">
                    {new Date(sess.timestamp).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                  <span className="col-mode" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="mode-pill-tag">{sess.mode}</span>
                    {sess.persona === 'hollow' && (
                      <span
                        className="mode-pill-tag"
                        style={{
                          background: 'rgba(255, 42, 79, 0.15)',
                          color: '#ff4764'
                        }}
                      >
                        hollow
                      </span>
                    )}
                  </span>
                  <span className="col-subject">
                    <span
                      className="subject-pip"
                      style={{ backgroundColor: sess.subjectColor || 'var(--accent-primary)' }}
                    />
                    <span>
                      {sess.subjectName || 'General'}
                      {sess.taskTitle ? ` · ${sess.taskTitle}` : ''}
                    </span>
                  </span>
                  <span className="col-duration font-mono">{sess.durationMinutes} mins</span>
                  <span className="col-action">
                    <button
                      type="button"
                      className="delete-log-btn"
                      onClick={() => onDeleteSession(sess.id)}
                      title="Delete session"
                    >
                      <TrashIcon size={14} />
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
