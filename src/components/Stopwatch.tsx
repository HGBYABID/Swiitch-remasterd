import { useState, useEffect, useRef } from 'react'
import { GoalItem, Subject, TaskItem } from '../types'
import { PlayIcon, PauseIcon, RefreshIcon, CheckIcon, BookOpenIcon } from './Icons'
import { FocusTargetSelector } from './FocusTargetSelector'
import { playStudyChime } from '../utils/chimes'

interface StopwatchProps {
  selectedSubject: Subject | null
  onOpenSubjectManager: () => void
  onSessionComplete?: (durationMinutes: number, mode: 'stopwatch') => void
  // Shared persistent props
  elapsedMs?: number
  isRunning?: boolean
  laps?: Lap[]
  onToggle?: () => void
  onReset?: () => void
  onLap?: () => void
  onSave?: () => void
  tasks?: TaskItem[]
  goals?: GoalItem[]
  activeTaskId?: string
  activeGoalId?: string
  onSelectTask?: (taskId: string) => void
  onSelectGoal?: (goalId: string) => void
}

interface Lap {
  index: number
  time: number
  splitTime: number
}

export function Stopwatch({
  selectedSubject,
  onOpenSubjectManager,
  onSessionComplete,
  elapsedMs: extElapsedMs,
  isRunning: extIsRunning,
  laps: extLaps,
  onToggle: extToggle,
  onReset: extReset,
  onLap: extLap,
  onSave: extSave,
  tasks = [],
  goals = [],
  activeTaskId = '',
  activeGoalId = '',
  onSelectTask,
  onSelectGoal
}: StopwatchProps) {
  const isExternal = extElapsedMs !== undefined

  const [localElapsedMs, setLocalElapsedMs] = useState<number>(0)
  const [localIsRunning, setLocalIsRunning] = useState<boolean>(false)
  const [localLaps, setLocalLaps] = useState<Lap[]>([])
  const [localHint, setLocalHint] = useState<string | null>(null)

  const elapsedMs = isExternal ? extElapsedMs! : localElapsedMs
  const isRunning = isExternal ? !!extIsRunning : localIsRunning
  const laps = isExternal ? extLaps || [] : localLaps

  const startTimeRef = useRef<number>(0)
  const intervalRef = useRef<number | null>(null)

  useEffect(() => {
    if (isExternal) return
    if (localIsRunning) {
      startTimeRef.current = Date.now() - localElapsedMs
      intervalRef.current = window.setInterval(() => {
        setLocalElapsedMs(Date.now() - startTimeRef.current)
      }, 40)
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [localIsRunning, isExternal])

  const toggleStartPause = () => {
    if (isExternal && extToggle) {
      extToggle()
      return
    }
    playStudyChime('tap')
    setLocalIsRunning(!localIsRunning)
  }

  const handleReset = () => {
    if (isExternal && extReset) {
      extReset()
      return
    }
    setLocalIsRunning(false)
    setLocalElapsedMs(0)
    setLocalLaps([])
  }

  const handleLap = () => {
    if (isExternal && extLap) {
      extLap()
      return
    }
    if (!isRunning) return
    const prevTime = laps.length > 0 ? laps[0].time : 0
    const splitTime = elapsedMs - prevTime
    const newLap: Lap = {
      index: laps.length + 1,
      time: elapsedMs,
      splitTime
    }
    setLocalLaps([newLap, ...laps])
  }

  const handleSaveSession = () => {
    if (isExternal && extSave) {
      extSave()
      return
    }
    const mins = Math.round(elapsedMs / 60000)
    if (mins >= 1) {
      setLocalHint(null)
      if (onSessionComplete) onSessionComplete(mins, 'stopwatch')
      playStudyChime('focusComplete')
      handleReset()
    } else {
      setLocalHint('Session was under 1 minute. Keep studying to log session.')
    }
  }

  const formatDigits = (ms: number) => {
    const totalSecs = Math.floor(ms / 1000)
    const hrs = Math.floor(totalSecs / 3600)
    const mins = Math.floor((totalSecs % 3600) / 60)
    const secs = totalSecs % 60
    const centis = Math.floor((ms % 1000) / 10)

    const hrsStr = hrs > 0 ? `${String(hrs).padStart(2, '0')}:` : ''
    const minStr = String(mins).padStart(2, '0')
    const secStr = String(secs).padStart(2, '0')
    const csStr = String(centis).padStart(2, '0')

    return {
      main: `${hrsStr}${minStr}:${secStr}`,
      ms: `.${csStr}`
    }
  }

  const formatted = formatDigits(elapsedMs)

  return (
    <div className="study-tab-pane stopwatch-container">
      {/* Active Subject Bar */}
      <div
        className="active-subject-strip"
        onClick={onOpenSubjectManager}
        title="Click to change active subject"
      >
        <BookOpenIcon
          size={14}
          color={selectedSubject ? selectedSubject.color : 'var(--text-muted)'}
        />
        <span className="subject-label">Studying:</span>
        <span
          className="subject-pill"
          style={{
            borderColor: selectedSubject ? selectedSubject.color : 'var(--border-subtle)',
            backgroundColor: selectedSubject ? `${selectedSubject.color}22` : 'transparent',
            color: selectedSubject ? selectedSubject.color : 'var(--text-main)'
          }}
        >
          {selectedSubject ? selectedSubject.name : 'General Study'}
        </span>
        <span className="change-hint">Change</span>
      </div>

      <FocusTargetSelector
        tasks={tasks}
        goals={goals}
        selectedTaskId={activeTaskId}
        selectedGoalId={activeGoalId}
        onSelectTask={onSelectTask}
        onSelectGoal={onSelectGoal}
      />

      {/* Main Stopwatch Center Counting Instrument */}
      <div className="stopwatch-digits-card">
        <div className="stopwatch-display-large">
          <span className="digits-main">{formatted.main}</span>
          <span className="digits-ms">{formatted.ms}</span>
        </div>

        <span className="stopwatch-status-label">
          {isRunning ? 'RECORDING STUDY TIME' : elapsedMs > 0 ? 'TIMER PAUSED' : 'READY TO RECORD'}
        </span>

        {/* Center Counting Screen Controls: Reset, Start, Lap */}
        <div className="stopwatch-integrated-controls">
          <button
            type="button"
            className="ctrl-action-btn secondary"
            onClick={handleReset}
            disabled={elapsedMs === 0}
            title="Reset stopwatch"
          >
            <RefreshIcon size={18} />
          </button>

          <button
            type="button"
            className={`ctrl-action-btn primary ${isRunning ? 'running' : ''}`}
            onClick={toggleStartPause}
          >
            {isRunning ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
            <span>{isRunning ? 'Pause' : 'Start'}</span>
          </button>

          <button
            type="button"
            className="ctrl-action-btn secondary"
            onClick={handleLap}
            disabled={!isRunning}
            title="Record Lap Split"
          >
            <span style={{ fontSize: '11px', fontWeight: 800 }}>LAP</span>
          </button>
        </div>

        {/* Save Session CTA Button inside Center Screen */}
        {elapsedMs >= 60000 && !isRunning && (
          <div className="save-session-cta-wrap">
            <button type="button" className="save-session-btn" onClick={handleSaveSession}>
              <CheckIcon size={16} />
              <span>
                Save & Log Session to {selectedSubject ? selectedSubject.name : 'Subject'}
              </span>
            </button>
          </div>
        )}
        {localHint && (
          <p style={{ marginTop: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
            {localHint}
          </p>
        )}
      </div>

      {/* Laps List */}
      {laps.length > 0 && (
        <div className="laps-container">
          <div className="laps-header">
            <span>Lap #</span>
            <span>Split Delta</span>
            <span>Overall Time</span>
          </div>
          <div className="laps-list">
            {laps.map((lap) => {
              const splitFmt = formatDigits(lap.splitTime)
              const overallFmt = formatDigits(lap.time)
              return (
                <div key={lap.index} className="lap-entry">
                  <span className="lap-num">Lap {lap.index}</span>
                  <span className="lap-split">
                    +{splitFmt.main}
                    {splitFmt.ms}
                  </span>
                  <span className="lap-total">
                    {overallFmt.main}
                    {overallFmt.ms}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
