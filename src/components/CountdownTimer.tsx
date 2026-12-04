import { useState, useEffect, useRef } from 'react'
import { GoalItem, Subject, TaskItem } from '../types'
import {
  PlayIcon,
  PauseIcon,
  RefreshIcon,
  BookOpenIcon,
  CheckIcon,
  CloseIcon,
  SparklesIcon
} from './Icons'
import { FocusTargetSelector } from './FocusTargetSelector'
import { playStudyChime } from '../utils/chimes'

interface CountdownTimerProps {
  selectedSubject: Subject | null
  onOpenSubjectManager: () => void
  onSessionComplete?: (durationMinutes: number, mode: 'timer') => void

  // Shared persistent props
  initialMinutes?: number
  secondsRemaining?: number
  isRunning?: boolean
  onToggle?: () => void
  onReset?: () => void
  onSelectPreset?: (mins: number) => void
  onApplyCustom?: (mins: number) => void
  onLogEarly?: () => void
  tasks?: TaskItem[]
  goals?: GoalItem[]
  activeTaskId?: string
  activeGoalId?: string
  onSelectTask?: (taskId: string) => void
  onSelectGoal?: (goalId: string) => void
}

const PRESET_MINUTES = [15, 30, 45, 60, 90, 120, 180]

export function CountdownTimer({
  selectedSubject,
  onOpenSubjectManager,
  onSessionComplete,
  initialMinutes: extInitMins,
  secondsRemaining: extSecsRem,
  isRunning: extIsRunning,
  onToggle: extToggle,
  onReset: extReset,
  onSelectPreset: extSelectPreset,
  onApplyCustom: extApplyCustom,
  onLogEarly: extLogEarly,
  tasks = [],
  goals = [],
  activeTaskId = '',
  activeGoalId = '',
  onSelectTask,
  onSelectGoal
}: CountdownTimerProps) {
  const isExternal = extSecsRem !== undefined

  const [localInitialMinutes, setLocalInitialMinutes] = useState<number>(30)
  const [localSecondsRemaining, setLocalSecondsRemaining] = useState<number>(30 * 60)
  const [localIsRunning, setLocalIsRunning] = useState<boolean>(false)

  const initialMinutes = isExternal ? extInitMins || 30 : localInitialMinutes
  const secondsRemaining = isExternal ? extSecsRem! : localSecondsRemaining
  const isRunning = isExternal ? !!extIsRunning : localIsRunning

  // Custom modal for setting any duration
  const [isCustomModalOpen, setIsCustomModalOpen] = useState<boolean>(false)
  const [customInputVal, setCustomInputVal] = useState<string>('30')
  const [customUnit, setCustomUnit] = useState<'minutes' | 'hours'>('minutes')

  const timerRef = useRef<number | null>(null)
  const localEndTimeRef = useRef<number | null>(null)
  const localSecondsRef = useRef<number>(localSecondsRemaining)
  localSecondsRef.current = localSecondsRemaining
  const localCompletedRef = useRef<boolean>(false)

  const handleComplete = () => {
    setLocalIsRunning(false)
    playStudyChime('focusComplete')
    if (onSessionComplete) onSessionComplete(localInitialMinutes, 'timer')
    const resetSecs = localInitialMinutes * 60
    localSecondsRef.current = resetSecs
    setLocalSecondsRemaining(resetSecs)
  }

  useEffect(() => {
    if (isExternal) return
    if (localIsRunning) {
      localCompletedRef.current = false
      localEndTimeRef.current = Date.now() + localSecondsRef.current * 1000
      timerRef.current = window.setInterval(() => {
        const endMs = localEndTimeRef.current
        if (!endMs) return
        const rem = Math.max(0, Math.ceil((endMs - Date.now()) / 1000))
        if (rem !== localSecondsRef.current) {
          localSecondsRef.current = rem
          setLocalSecondsRemaining(rem)
        }
        if (rem <= 0 && !localCompletedRef.current) {
          localCompletedRef.current = true
          localEndTimeRef.current = null
          handleComplete()
        }
      }, 250)
    } else {
      localEndTimeRef.current = null
      if (timerRef.current) clearInterval(timerRef.current)
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [localIsRunning, localInitialMinutes, isExternal])

  const handleReset = () => {
    if (isExternal && extReset) {
      extReset()
      return
    }
    setLocalIsRunning(false)
    setLocalSecondsRemaining(initialMinutes * 60)
  }

  const handleSelectPreset = (mins: number) => {
    if (isExternal && extSelectPreset) {
      extSelectPreset(mins)
      return
    }
    setLocalIsRunning(false)
    setLocalInitialMinutes(mins)
    setLocalSecondsRemaining(mins * 60)
  }

  const handleApplyCustom = () => {
    const raw = parseFloat(customInputVal)
    if (isNaN(raw) || raw <= 0) return

    let totalMins = customUnit === 'hours' ? Math.round(raw * 60) : Math.round(raw)
    totalMins = Math.max(1, Math.min(720, totalMins))

    if (isExternal && extApplyCustom) {
      extApplyCustom(totalMins)
    } else {
      setLocalIsRunning(false)
      setLocalInitialMinutes(totalMins)
      setLocalSecondsRemaining(totalMins * 60)
    }
    setIsCustomModalOpen(false)
  }

  // Format mm:ss or hh:mm:ss
  const hours = Math.floor(secondsRemaining / 3600)
  const mins = Math.floor((secondsRemaining % 3600) / 60)
  const secs = secondsRemaining % 60

  const timeFormatted =
    hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`

  // Progress ring
  const totalSeconds = Math.max(1, initialMinutes * 60)
  const progress = 1 - secondsRemaining / totalSeconds
  const radius = 110
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - progress * circumference

  const elapsedMins = Math.floor(Math.max(0, totalSeconds - secondsRemaining) / 60)

  const handleLocalLogEarly = () => {
    if (isExternal && extLogEarly) {
      extLogEarly()
      return
    }
    if (elapsedMins < 1) return
    playStudyChime('focusComplete')
    if (onSessionComplete) onSessionComplete(elapsedMins, 'timer')
    handleReset()
  }

  return (
    <div className="study-tab-pane countdown-container centered-stage">
      {/* Subject Strip */}
      <div
        className="active-subject-strip"
        onClick={onOpenSubjectManager}
        title="Change active subject"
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

      {/* Preset Pills */}
      <div className="timer-presets-row">
        {PRESET_MINUTES.map((minsVal) => (
          <button
            key={minsVal}
            type="button"
            className={`preset-time-chip ${initialMinutes === minsVal ? 'active' : ''}`}
            onClick={() => handleSelectPreset(minsVal)}
          >
            {minsVal >= 60 ? `${minsVal / 60}h` : `${minsVal}m`}
          </button>
        ))}
        <button
          type="button"
          className="preset-time-chip custom-trigger"
          onClick={() => {
            setCustomInputVal(String(initialMinutes))
            setIsCustomModalOpen(true)
          }}
        >
          <span>Custom ✎</span>
        </button>
      </div>

      {/* Circular Clock Display - Scaled font when hours > 0 so 2h never overflows */}
      <div
        className="pomo-clock-stage"
        onClick={() => {
          if (!isRunning) {
            setCustomInputVal(String(initialMinutes))
            setIsCustomModalOpen(true)
          }
        }}
        style={{ cursor: isRunning ? 'default' : 'pointer' }}
        title={isRunning ? 'Timer running' : 'Click circle to set custom countdown'}
      >
        <svg className="pomo-progress-ring" width="280" height="280" viewBox="0 0 280 280">
          <circle
            className="ring-bg"
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="8"
          />
          <circle
            className="ring-progress"
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke={selectedSubject ? selectedSubject.color : 'var(--accent-primary)'}
            strokeWidth="8"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            transform="rotate(-90 140 140)"
          />
        </svg>

        <div className="pomo-clock-center">
          <span className={`pomo-time-digits ${hours > 0 ? 'hours-digits' : ''}`}>
            {timeFormatted}
          </span>
          <span className="pomo-status-tag">
            {isRunning ? 'COUNTDOWN IN PROGRESS' : 'COUNTDOWN TIMER'}
          </span>
          {!isRunning && <span className="click-to-edit-tag">✎ Click to adjust</span>}
        </div>
      </div>

      {/* Control Buttons */}
      <div className="pomo-controls-row">
        <button
          type="button"
          className="ctrl-action-btn secondary"
          onClick={handleReset}
          title="Reset timer"
        >
          <RefreshIcon size={18} />
        </button>

        <button
          type="button"
          className={`ctrl-action-btn primary ${isRunning ? 'running' : ''}`}
          onClick={() => {
            if (isExternal && extToggle) {
              extToggle()
              return
            }
            playStudyChime('tap')
            setLocalIsRunning(!localIsRunning)
          }}
        >
          {isRunning ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
          <span>{isRunning ? 'Pause' : 'Start Timer'}</span>
        </button>
      </div>

      {/* Log Elapsed Time Early (when paused with >= 1m completed) */}
      {!isRunning && elapsedMins >= 1 && (
        <div className="save-session-cta-wrap">
          <button
            type="button"
            className="save-session-btn"
            onClick={handleLocalLogEarly}
            title="Log elapsed countdown minutes and reset"
          >
            <CheckIcon size={15} />
            <span>
              Log {elapsedMins}m Elapsed to {selectedSubject ? selectedSubject.name : 'Subject'}
            </span>
          </button>
        </div>
      )}

      {/* Custom Duration Modal */}
      {isCustomModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsCustomModalOpen(false)}>
          <div
            className="modal-card time-setter-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            <div className="modal-header">
              <div className="modal-title-group">
                <SparklesIcon size={18} color="var(--accent-primary)" />
                <div>
                  <h3 className="modal-title">Set Countdown Duration</h3>
                  <p className="modal-subtitle">Pick preset or enter custom minutes/hours</p>
                </div>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setIsCustomModalOpen(false)}
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <div className="time-presets-section">
              <span className="sound-section-tag">QUICK TIMERS</span>
              <div className="time-chips-grid">
                {[15, 30, 45, 60, 90, 120, 180, 240].map((minsVal) => (
                  <button
                    key={minsVal}
                    type="button"
                    className={`time-chip-btn ${initialMinutes === minsVal ? 'selected' : ''}`}
                    onClick={() => {
                      handleSelectPreset(minsVal)
                      setIsCustomModalOpen(false)
                    }}
                  >
                    <span>{minsVal >= 60 ? `${minsVal / 60} Hours` : `${minsVal} Mins`}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="manual-time-section">
              <span className="sound-section-tag">CUSTOM DURATION</span>
              <div className="manual-input-row">
                <input
                  type="number"
                  min="1"
                  max="720"
                  step="any"
                  value={customInputVal}
                  onChange={(e) => setCustomInputVal(e.target.value)}
                  className="manual-time-input"
                  placeholder="Enter duration"
                  autoFocus
                />
                <div className="unit-toggle-cluster">
                  <button
                    type="button"
                    className={`unit-btn ${customUnit === 'minutes' ? 'active' : ''}`}
                    onClick={() => setCustomUnit('minutes')}
                  >
                    Minutes
                  </button>
                  <button
                    type="button"
                    className={`unit-btn ${customUnit === 'hours' ? 'active' : ''}`}
                    onClick={() => setCustomUnit('hours')}
                  >
                    Hours
                  </button>
                </div>
              </div>

              <button type="button" className="apply-time-btn" onClick={handleApplyCustom}>
                <CheckIcon size={16} />
                <span>Apply Countdown Duration</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
