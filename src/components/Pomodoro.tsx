import { useState, useEffect, useRef } from 'react'
import { GoalItem, Subject, PlantedTree, TaskItem } from '../types'
import {
  PlayIcon,
  PauseIcon,
  RefreshIcon,
  SkipForwardIcon,
  BookOpenIcon,
  SparklesIcon,
  CloseIcon,
  CheckIcon
} from './Icons'
import { FocusTargetSelector } from './FocusTargetSelector'
import { TREE_CATALOG, isTreeUnlocked } from '../utils/forestMilestones'
import { playStudyChime } from '../utils/chimes'

interface PomodoroProps {
  selectedSubject: Subject | null
  onOpenSubjectManager: () => void
  onSessionComplete?: (
    durationMinutes: number,
    mode: 'pomodoro',
    treeSpecies: PlantedTree['species']
  ) => void
  focusDurationMinutes?: number
  shortBreakMinutes?: number
  longBreakMinutes?: number

  // Shared persistent props
  mode?: PomoMode
  activeFocusMinutes?: number
  timeLeft?: number
  isRunning?: boolean
  cycleCount?: number
  selectedTree?: PlantedTree['species']
  onToggle?: () => void
  onReset?: () => void
  onSkip?: () => void
  onSwitchMode?: (newMode: PomoMode) => void
  onChangeFocusMinutes?: (mins: number) => void
  onChangeSelectedTree?: (tree: PlantedTree['species']) => void
  onLogEarly?: () => void
  tasks?: TaskItem[]
  goals?: GoalItem[]
  activeTaskId?: string
  activeGoalId?: string
  onSelectTask?: (taskId: string) => void
  onSelectGoal?: (goalId: string) => void
  totalStudyMinutes?: number
  strictFocusMode?: boolean
  onToggleStrictFocus?: (enabled: boolean) => void
  onAbandonStrictSession?: (elapsedMinutes: number, treeSpecies: PlantedTree['species']) => void
}

type PomoMode = 'focus' | 'shortBreak' | 'longBreak'

export function Pomodoro({
  selectedSubject,
  onOpenSubjectManager,
  onSessionComplete,
  focusDurationMinutes = 25,
  shortBreakMinutes = 5,
  longBreakMinutes = 15,
  mode: extMode,
  activeFocusMinutes: extFocusMins,
  timeLeft: extTimeLeft,
  isRunning: extIsRunning,
  cycleCount: extCycleCount,
  selectedTree: extSelectedTree,
  onToggle: extToggle,
  onReset: extReset,
  onSkip: extSkip,
  onSwitchMode: extSwitchMode,
  onChangeFocusMinutes: extChangeFocusMins,
  onChangeSelectedTree: extChangeTree,
  onLogEarly: extLogEarly,
  tasks = [],
  goals = [],
  activeTaskId = '',
  activeGoalId = '',
  onSelectTask,
  onSelectGoal,
  totalStudyMinutes = 0,
  strictFocusMode = false,
  onToggleStrictFocus,
  onAbandonStrictSession
}: PomodoroProps) {
  const isExternal = extTimeLeft !== undefined

  const [localMode, setLocalMode] = useState<PomoMode>('focus')
  const [localActiveFocusMinutes, setLocalActiveFocusMinutes] =
    useState<number>(focusDurationMinutes)
  const [localTimeLeft, setLocalTimeLeft] = useState<number>(focusDurationMinutes * 60)
  const [localIsRunning, setLocalIsRunning] = useState<boolean>(false)
  const [localCycleCount, setLocalCycleCount] = useState<number>(0)
  const [localSelectedTree, setLocalSelectedTree] = useState<PlantedTree['species']>('sakura')

  const mode = isExternal ? extMode || 'focus' : localMode
  const activeFocusMinutes = isExternal
    ? extFocusMins || focusDurationMinutes
    : localActiveFocusMinutes
  const timeLeft = isExternal ? extTimeLeft! : localTimeLeft
  const isRunning = isExternal ? !!extIsRunning : localIsRunning
  const cycleCount = isExternal ? extCycleCount || 0 : localCycleCount
  const selectedTree = isExternal ? extSelectedTree || 'sakura' : localSelectedTree

  // Custom Time Adjuster Modal State
  const [isTimeModalOpen, setIsTimeModalOpen] = useState<boolean>(false)
  const [customInputVal, setCustomInputVal] = useState<string>(String(activeFocusMinutes))
  const [customUnit, setCustomUnit] = useState<'minutes' | 'hours'>('minutes')
  const [pendingStrictAction, setPendingStrictAction] = useState<'reset' | 'skip' | null>(null)

  const totalTimeForMode =
    mode === 'focus'
      ? activeFocusMinutes * 60
      : mode === 'shortBreak'
        ? shortBreakMinutes * 60
        : longBreakMinutes * 60

  const timerRef = useRef<number | null>(null)
  const localEndTimeRef = useRef<number | null>(null)
  const localTimeLeftRef = useRef<number>(localTimeLeft)
  localTimeLeftRef.current = localTimeLeft
  const localCompletedRef = useRef<boolean>(false)
  const prevFocusDurationPropRef = useRef<number>(focusDurationMinutes)

  // Switch mode
  const switchMode = (newMode: PomoMode) => {
    if (isExternal && extSwitchMode) {
      extSwitchMode(newMode)
      return
    }
    setLocalIsRunning(false)
    setLocalMode(newMode)
    const nextSecs =
      newMode === 'focus'
        ? activeFocusMinutes * 60
        : newMode === 'shortBreak'
          ? shortBreakMinutes * 60
          : longBreakMinutes * 60
    localTimeLeftRef.current = nextSecs
    setLocalTimeLeft(nextSecs)
  }

  // Update timeLeft ONLY if the default focusDurationMinutes prop itself changes
  useEffect(() => {
    if (isExternal) return
    if (prevFocusDurationPropRef.current === focusDurationMinutes) return
    prevFocusDurationPropRef.current = focusDurationMinutes
    if (!localIsRunning && localMode === 'focus') {
      setLocalActiveFocusMinutes(focusDurationMinutes)
      localTimeLeftRef.current = focusDurationMinutes * 60
      setLocalTimeLeft(focusDurationMinutes * 60)
      setCustomInputVal(String(focusDurationMinutes))
    }
  }, [focusDurationMinutes, localMode, localIsRunning, isExternal])

  const handleComplete = () => {
    setLocalIsRunning(false)
    if (localMode === 'focus') {
      playStudyChime('focusComplete')
      if (onSessionComplete) onSessionComplete(activeFocusMinutes, 'pomodoro', selectedTree)
      const nextCycle = localCycleCount + 1
      setLocalCycleCount(nextCycle)
      if (nextCycle % 4 === 0) {
        switchMode('longBreak')
      } else {
        switchMode('shortBreak')
      }
    } else {
      playStudyChime('breakComplete')
      switchMode('focus')
    }
  }

  // Wall-clock interval (only runs if local standalone mode)
  useEffect(() => {
    if (isExternal) return
    if (localIsRunning) {
      localCompletedRef.current = false
      localEndTimeRef.current = Date.now() + localTimeLeftRef.current * 1000
      timerRef.current = window.setInterval(() => {
        const endMs = localEndTimeRef.current
        if (!endMs) return
        const rem = Math.max(0, Math.ceil((endMs - Date.now()) / 1000))
        if (rem !== localTimeLeftRef.current) {
          localTimeLeftRef.current = rem
          setLocalTimeLeft(rem)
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
  }, [localIsRunning, localMode, isExternal])

  const handleReset = () => {
    if (isExternal && extReset) {
      extReset()
      return
    }
    setLocalIsRunning(false)
    setLocalTimeLeft(totalTimeForMode)
  }

  const handleSkip = () => {
    if (isExternal && extSkip) {
      extSkip()
      return
    }
    if (mode === 'focus') {
      switchMode('shortBreak')
    } else {
      switchMode('focus')
    }
  }

  const handleApplyCustomTime = () => {
    const raw = parseFloat(customInputVal)
    if (isNaN(raw) || raw <= 0) return

    let totalMins = customUnit === 'hours' ? Math.round(raw * 60) : Math.round(raw)
    totalMins = Math.max(1, Math.min(720, totalMins)) // 1 min to 12 hours

    if (isExternal && extChangeFocusMins) {
      extChangeFocusMins(totalMins)
    } else {
      setLocalActiveFocusMinutes(totalMins)
      setLocalIsRunning(false)
      if (mode === 'focus') {
        setLocalTimeLeft(totalMins * 60)
      }
    }
    setIsTimeModalOpen(false)
  }

  // Formatting hh:mm:ss or mm:ss
  const hours = Math.floor(timeLeft / 3600)
  const mins = Math.floor((timeLeft % 3600) / 60)
  const secs = timeLeft % 60
  const timeFormatted =
    hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`

  // Progress for circle (0 to 1)
  const progress = 1 - timeLeft / totalTimeForMode
  const circleRadius = 110
  const circumference = 2 * Math.PI * circleRadius
  const strokeDashoffset = circumference - progress * circumference

  const elapsedFocusSecs = mode === 'focus' ? Math.max(0, activeFocusMinutes * 60 - timeLeft) : 0
  const elapsedFocusMins = Math.floor(elapsedFocusSecs / 60)
  const totalStudyHours = totalStudyMinutes / 60

  const handleGuardedReset = () => {
    if (strictFocusMode && mode === 'focus' && elapsedFocusSecs >= 60) {
      setPendingStrictAction('reset')
      return
    }
    handleReset()
  }

  const handleGuardedSkip = () => {
    if (strictFocusMode && mode === 'focus' && elapsedFocusSecs >= 60) {
      setPendingStrictAction('skip')
      return
    }
    handleSkip()
  }

  const confirmStrictAbandon = () => {
    if (onAbandonStrictSession) {
      onAbandonStrictSession(Math.max(1, elapsedFocusMins), selectedTree)
    }
    if (pendingStrictAction === 'skip') {
      handleSkip()
    } else {
      handleReset()
    }
    setPendingStrictAction(null)
  }

  const handleLocalLogEarly = () => {
    if (isExternal && extLogEarly) {
      extLogEarly()
      return
    }
    if (elapsedFocusMins < 1) return
    playStudyChime('focusComplete')
    if (onSessionComplete) onSessionComplete(elapsedFocusMins, 'pomodoro', selectedTree)
    handleReset()
  }

  return (
    <div className="study-tab-pane pomodoro-container">
      {/* Mode Navigation Buttons */}
      <div className="pomo-mode-selector">
        <button
          type="button"
          className={`pomo-mode-btn ${mode === 'focus' ? 'active' : ''}`}
          onClick={() => switchMode('focus')}
        >
          <span>Focus Time</span>
          <span className="pomo-btn-time">{activeFocusMinutes}m</span>
        </button>
        <button
          type="button"
          className={`pomo-mode-btn ${mode === 'shortBreak' ? 'active' : ''}`}
          onClick={() => switchMode('shortBreak')}
        >
          <span>Short Break</span>
          <span className="pomo-btn-time">{shortBreakMinutes}m</span>
        </button>
        <button
          type="button"
          className={`pomo-mode-btn ${mode === 'longBreak' ? 'active' : ''}`}
          onClick={() => switchMode('longBreak')}
        >
          <span>Long Break</span>
          <span className="pomo-btn-time">{longBreakMinutes}m</span>
        </button>
      </div>

      {/* Subject Badge */}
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

      {/* Circular Timer Display - Clickable to set any minutes or hours */}
      <div
        className="pomo-clock-stage"
        onClick={() => {
          if (!isRunning) {
            setCustomInputVal(String(activeFocusMinutes))
            setCustomUnit('minutes')
            setIsTimeModalOpen(true)
          }
        }}
        title={isRunning ? 'Timer running' : 'Click circle to set custom focus time'}
        style={{ cursor: isRunning ? 'default' : 'pointer' }}
      >
        <svg className="pomo-progress-ring" width="280" height="280" viewBox="0 0 280 280">
          <circle
            className="ring-bg"
            cx="140"
            cy="140"
            r={circleRadius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="8"
          />
          <circle
            className="ring-progress"
            cx="140"
            cy="140"
            r={circleRadius}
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
            {mode === 'focus' ? (isRunning ? 'IN DEEP FOCUS' : 'READY TO FOCUS') : 'RECHARGE BREAK'}
          </span>

          {!isRunning && mode === 'focus' && (
            <span className="click-to-edit-tag">✎ Click to set time</span>
          )}

          <div className="cycle-indicators">
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`cycle-dot ${
                  cycleCount % 4 > idx
                    ? 'completed'
                    : cycleCount % 4 === idx && isRunning
                      ? 'active'
                      : ''
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Control Buttons */}
      <div className="pomo-controls-row">
        <button
          type="button"
          className="ctrl-action-btn secondary"
          onClick={handleGuardedReset}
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
          <span>{isRunning ? 'Pause' : 'Start Focus'}</span>
        </button>

        <button
          type="button"
          className="ctrl-action-btn secondary"
          onClick={handleGuardedSkip}
          title="Skip to next session"
        >
          <SkipForwardIcon size={18} />
        </button>
      </div>

      {pendingStrictAction && (
        <div
          style={{
            marginTop: '12px',
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            fontSize: '12px',
            color: '#fca5a5'
          }}
        >
          <span>Strict Focus is active. Stopping now will plant a withered tree.</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '4px 10px', fontSize: '11px' }}
              onClick={() => setPendingStrictAction(null)}
            >
              Keep Focusing
            </button>
            <button
              type="button"
              className="btn-primary"
              style={{
                padding: '4px 10px',
                fontSize: '11px',
                background: '#ef4444',
                borderColor: '#ef4444',
                color: '#ffffff'
              }}
              onClick={confirmStrictAbandon}
            >
              Abandon &amp; Wither
            </button>
          </div>
        </div>
      )}

      {/* Log Early Action (when paused mid-focus with >= 1m elapsed) */}
      {mode === 'focus' && !isRunning && elapsedFocusMins >= 1 && (
        <div className="save-session-cta-wrap">
          <button
            type="button"
            className="save-session-btn"
            onClick={handleLocalLogEarly}
            title="Log completed focus minutes so far and reset timer"
          >
            <CheckIcon size={15} />
            <span>
              Log {elapsedFocusMins}m Elapsed to {selectedSubject ? selectedSubject.name : 'Subject'}
            </span>
          </button>
        </div>
      )}

      {/* Tree Plant Selection Pill & Strict Mode (Forest Gamification) */}
      {mode === 'focus' && (
        <div className="tree-plant-selector">
          <div
            className="tree-plant-header"
            style={{ justifyContent: 'space-between', width: '100%' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <SparklesIcon size={14} color="var(--accent-primary)" />
              <span>Tree Growing This Session:</span>
            </span>
            {onToggleStrictFocus && (
              <button
                type="button"
                className={`tree-pill ${strictFocusMode ? 'active' : ''}`}
                style={{ fontSize: '11px', padding: '3px 10px' }}
                onClick={() => onToggleStrictFocus(!strictFocusMode)}
                title="When enabled, abandoning a sprint after 1m withers the tree"
              >
                Strict Focus: {strictFocusMode ? 'ON' : 'OFF'}
              </button>
            )}
          </div>
          <div className="tree-species-pills">
            {TREE_CATALOG.map((t) => {
              const unlocked = isTreeUnlocked(t.species, totalStudyHours)
              return (
                <button
                  key={t.species}
                  type="button"
                  disabled={!unlocked}
                  className={`tree-pill ${selectedTree === t.species ? 'active' : ''}`}
                  style={!unlocked ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
                  title={unlocked ? t.name : `Unlocks at ${t.unlockHours}h total focus`}
                  onClick={() => {
                    if (!unlocked) return
                    if (isExternal && extChangeTree) {
                      extChangeTree(t.species)
                    } else {
                      setLocalSelectedTree(t.species)
                    }
                  }}
                >
                  <span>{t.name}</span>
                  {!unlocked && (
                    <span style={{ fontSize: '10px', opacity: 0.8 }}> · {t.unlockHours}h</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Custom Time Setter Modal (Triggered by clicking circle) */}
      {isTimeModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsTimeModalOpen(false)}>
          <div
            className="modal-card time-setter-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            <div className="modal-header">
              <div className="modal-title-group">
                <SparklesIcon size={18} color="var(--accent-primary)" />
                <div>
                  <h3 className="modal-title">Set Custom Pomodoro Time</h3>
                  <p className="modal-subtitle">Choose preset or enter any minutes/hours</p>
                </div>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setIsTimeModalOpen(false)}
              >
                <CloseIcon size={16} />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="time-presets-section">
              <span className="sound-section-tag">POPULAR PRESETS</span>
              <div className="time-chips-grid">
                {[
                  { label: '15m', mins: 15 },
                  { label: '25m', mins: 25 },
                  { label: '30m', mins: 30 },
                  { label: '45m', mins: 45 },
                  { label: '50m', mins: 50 },
                  { label: '1 Hour', mins: 60 },
                  { label: '1.5 Hours', mins: 90 },
                  { label: '2 Hours', mins: 120 },
                  { label: '3 Hours', mins: 180 }
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className={`time-chip-btn ${activeFocusMinutes === item.mins ? 'selected' : ''}`}
                    onClick={() => {
                      if (isExternal && extChangeFocusMins) {
                        extChangeFocusMins(item.mins)
                      } else {
                        setLocalActiveFocusMinutes(item.mins)
                        setLocalIsRunning(false)
                        if (mode === 'focus') setLocalTimeLeft(item.mins * 60)
                      }
                      setIsTimeModalOpen(false)
                    }}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Manual Custom Input (Minutes or Hours) */}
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

              <button type="button" className="apply-time-btn" onClick={handleApplyCustomTime}>
                <CheckIcon size={16} />
                <span>Apply Focus Duration</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
