import { useEffect, useRef } from 'react'
import type { PlantedTree } from '../types'
import { useStudyStore } from '../store/useStudyStore'
import { useTimerStore, type PomodoroMode } from '../store/useTimerStore'
import { useUIStore } from '../store/useUIStore'
import { playStudyChime } from '../utils/chimes'
import { sendStudyNotification } from '../utils/notifications'

interface TimerCallbacks {
  onStudySessionComplete: (
    durationMins: number,
    mode: 'stopwatch' | 'timer'
  ) => void
  onPomodoroComplete: (
    durationMins: number,
    mode: 'pomodoro',
    treeSpecies: PlantedTree['species']
  ) => void
}

/**
 * Wall-clock driven, StrictMode-safe stopwatch, Pomodoro and countdown timers.
 *
 * All visible timer state lives in useTimerStore; this hook owns the interval
 * refs and completion side effects.
 */
export function useTimers(callbacks: TimerCallbacks) {
  const callbacksRef = useRef(callbacks)
  callbacksRef.current = callbacks

  const focusMinutes = useStudyStore((state) => state.focusMinutes)
  const setFocusMinutes = useStudyStore((state) => state.setFocusMinutes)
  const timerPreferences = useStudyStore((state) => state.timerPreferences)
  const subjects = useStudyStore((state) => state.subjects)
  const selectedSubjectId = useStudyStore((state) => state.selectedSubjectId)
  const activeTab = useUIStore((state) => state.activeTab)

  const currentSubject =
    subjects.find((subject) => subject.id === selectedSubjectId) ||
    subjects[0] ||
    null

  const swElapsedMs = useTimerStore((state) => state.swElapsedMs)
  const swIsRunning = useTimerStore((state) => state.swIsRunning)
  const swLaps = useTimerStore((state) => state.swLaps)
  const pomoMode = useTimerStore((state) => state.pomoMode)
  const pomoFocusMinutes = useTimerStore((state) => state.pomoFocusMinutes)
  const pomoTimeLeft = useTimerStore((state) => state.pomoTimeLeft)
  const pomoIsRunning = useTimerStore((state) => state.pomoIsRunning)
  const pomoCycleCount = useTimerStore((state) => state.pomoCycleCount)
  const pomoSelectedTree = useTimerStore((state) => state.pomoSelectedTree)
  const cdInitialMinutes = useTimerStore((state) => state.cdInitialMinutes)
  const cdSecondsRemaining = useTimerStore((state) => state.cdSecondsRemaining)
  const cdIsRunning = useTimerStore((state) => state.cdIsRunning)
  const setPomoSelectedTree = useTimerStore(
    (state) => state.setPomoSelectedTree
  )

  // Stopwatch refs
  const swStartTimeRef = useRef<number>(0)
  const swIntervalRef = useRef<number | null>(null)
  const swElapsedRef = useRef<number>(swElapsedMs)
  swElapsedRef.current = swElapsedMs

  // Pomodoro refs
  const pomoTimerRef = useRef<number | null>(null)
  const pomoEndTimeRef = useRef<number | null>(null)
  const pomoTimeLeftRef = useRef<number>(pomoTimeLeft)
  pomoTimeLeftRef.current = pomoTimeLeft
  const pomoCompletedRef = useRef<boolean>(false)
  const prevFocusSettingRef = useRef<number>(focusMinutes)
  const prevShortBreakRef = useRef<number>(timerPreferences.shortBreakMinutes)
  const prevLongBreakRef = useRef<number>(timerPreferences.longBreakMinutes)
  const pomoModeRef = useRef(pomoMode)
  pomoModeRef.current = pomoMode
  const pomoFocusMinutesRef = useRef(pomoFocusMinutes)
  pomoFocusMinutesRef.current = pomoFocusMinutes
  const pomoCycleCountRef = useRef(pomoCycleCount)
  pomoCycleCountRef.current = pomoCycleCount
  const pomoSelectedTreeRef = useRef(pomoSelectedTree)
  pomoSelectedTreeRef.current = pomoSelectedTree
  const timerPrefsRef = useRef(timerPreferences)
  timerPrefsRef.current = timerPreferences
  const currentSubjectRef = useRef(currentSubject)
  currentSubjectRef.current = currentSubject

  // Countdown refs
  const cdTimerRef = useRef<number | null>(null)
  const cdEndTimeRef = useRef<number | null>(null)
  const cdSecondsRef = useRef<number>(cdSecondsRemaining)
  cdSecondsRef.current = cdSecondsRemaining
  const cdInitialMinutesRef = useRef<number>(cdInitialMinutes)
  cdInitialMinutesRef.current = cdInitialMinutes
  const cdCompletedRef = useRef<boolean>(false)

  // Stopwatch interval
  useEffect(() => {
    const syncStopwatch = () => {
      useTimerStore
        .getState()
        .setSwElapsedMs(Date.now() - swStartTimeRef.current)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncStopwatch()
    }
    if (swIsRunning) {
      swStartTimeRef.current = Date.now() - swElapsedRef.current
      const intervalMs =
        activeTab === 'stopwatch' || activeTab === 'cinematic' ? 40 : 500
      swIntervalRef.current = window.setInterval(syncStopwatch, intervalMs)
      document.addEventListener('visibilitychange', onVisibility)
    } else if (swIntervalRef.current) {
      clearInterval(swIntervalRef.current)
    }
    return () => {
      if (swIntervalRef.current) clearInterval(swIntervalRef.current)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [swIsRunning, activeTab])

  // Keep the Pomodoro focus length in sync when the preference changes.
  useEffect(() => {
    const prevMins = prevFocusSettingRef.current
    if (prevMins === focusMinutes) return
    prevFocusSettingRef.current = focusMinutes
    const state = useTimerStore.getState()
    state.setPomoFocusMinutes(focusMinutes)
    if (
      !state.pomoIsRunning &&
      state.pomoMode === 'focus' &&
      pomoTimeLeftRef.current === prevMins * 60
    ) {
      const nextSecs = focusMinutes * 60
      pomoTimeLeftRef.current = nextSecs
      state.setPomoTimeLeft(nextSecs)
    }
  }, [focusMinutes, pomoIsRunning, pomoMode])

  // Sync break duration preferences if changed while idle in that break mode.
  useEffect(() => {
    const prevShort = prevShortBreakRef.current
    const prevLong = prevLongBreakRef.current
    prevShortBreakRef.current = timerPreferences.shortBreakMinutes
    prevLongBreakRef.current = timerPreferences.longBreakMinutes

    const state = useTimerStore.getState()
    if (
      !state.pomoIsRunning &&
      state.pomoMode === 'shortBreak' &&
      prevShort !== timerPreferences.shortBreakMinutes &&
      pomoTimeLeftRef.current === prevShort * 60
    ) {
      const nextSecs = timerPreferences.shortBreakMinutes * 60
      pomoTimeLeftRef.current = nextSecs
      state.setPomoTimeLeft(nextSecs)
    }
    if (
      !state.pomoIsRunning &&
      state.pomoMode === 'longBreak' &&
      prevLong !== timerPreferences.longBreakMinutes &&
      pomoTimeLeftRef.current === prevLong * 60
    ) {
      const nextSecs = timerPreferences.longBreakMinutes * 60
      pomoTimeLeftRef.current = nextSecs
      state.setPomoTimeLeft(nextSecs)
    }
  }, [
    timerPreferences.shortBreakMinutes,
    timerPreferences.longBreakMinutes,
    pomoIsRunning,
    pomoMode
  ])

  // Pomodoro interval (supports instant catch-up when phone wakes from sleep)
  useEffect(() => {
    const tickPomodoro = () => {
      const endMs = pomoEndTimeRef.current
      if (!endMs) return
      const rem = Math.max(0, Math.ceil((endMs - Date.now()) / 1000))
      if (rem !== pomoTimeLeftRef.current) {
        pomoTimeLeftRef.current = rem
        useTimerStore.getState().setPomoTimeLeft(rem)
      }

      if (rem <= 0 && !pomoCompletedRef.current) {
        pomoCompletedRef.current = true
        pomoEndTimeRef.current = null

        const activeMode = pomoModeRef.current
        const activeFocusMins = pomoFocusMinutesRef.current
        const prefs = timerPrefsRef.current
        const subName = currentSubjectRef.current?.name || 'General Focus'

        if (activeMode === 'focus') {
          playStudyChime('focusComplete')
          callbacksRef.current.onPomodoroComplete(
            activeFocusMins,
            'pomodoro',
            pomoSelectedTreeRef.current
          )
          const nextCycle = pomoCycleCountRef.current + 1
          useTimerStore.getState().setPomoCycleCount(nextCycle)

          const nextMode: PomodoroMode =
            nextCycle % 4 === 0 ? 'longBreak' : 'shortBreak'
          const nextSecs =
            (nextMode === 'longBreak'
              ? prefs.longBreakMinutes
              : prefs.shortBreakMinutes) * 60
          useTimerStore.getState().setPomoMode(nextMode)
          pomoTimeLeftRef.current = nextSecs
          useTimerStore.getState().setPomoTimeLeft(nextSecs)

          useUIStore
            .getState()
            .showNotice(
              `${activeFocusMins}m focus complete (${subName}). ${
                nextMode === 'longBreak' ? 'Long' : 'Short'
              } break ready!`,
              'success'
            )
          if (prefs.enableDesktopNotifications) {
            void sendStudyNotification(
              'Focus Sprint Complete',
              `${activeFocusMins}m ${subName} logged. Time for a ${
                nextMode === 'longBreak' ? 'long' : 'short'
              } break.`
            )
          }

          if (prefs.autoStartBreaks) {
            pomoCompletedRef.current = false
            pomoEndTimeRef.current = Date.now() + nextSecs * 1000
          } else {
            useTimerStore.getState().setPomoIsRunning(false)
          }
        } else {
          playStudyChime('breakComplete')
          const nextSecs = activeFocusMins * 60
          useTimerStore.getState().setPomoMode('focus')
          pomoTimeLeftRef.current = nextSecs
          useTimerStore.getState().setPomoTimeLeft(nextSecs)

          useUIStore
            .getState()
            .showNotice('Break finished — ready to focus!', 'info')
          if (prefs.enableDesktopNotifications) {
            void sendStudyNotification(
              'Break Complete',
              `Ready to start your next ${activeFocusMins}m sprint (${subName}).`
            )
          }

          if (prefs.autoStartNextFocus) {
            pomoCompletedRef.current = false
            pomoEndTimeRef.current = Date.now() + nextSecs * 1000
          } else {
            useTimerStore.getState().setPomoIsRunning(false)
          }
        }
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        tickPomodoro()
      }
    }

    if (pomoIsRunning) {
      pomoCompletedRef.current = false
      let initialEnd = Date.now() + pomoTimeLeftRef.current * 1000
      try {
        const raw = localStorage.getItem('switch_active_timers_v1')
        const parsed = raw ? JSON.parse(raw) : null
        if (typeof parsed?.pomoEndTimeMs === 'number' && parsed.pomoEndTimeMs > 0) {
          initialEnd = parsed.pomoEndTimeMs
        }
      } catch {
        // Ignore
      }
      pomoEndTimeRef.current = initialEnd
      tickPomodoro()
      pomoTimerRef.current = window.setInterval(tickPomodoro, 250)
      document.addEventListener('visibilitychange', onVisibility)
    } else {
      pomoEndTimeRef.current = null
      if (pomoTimerRef.current) clearInterval(pomoTimerRef.current)
    }
    return () => {
      if (pomoTimerRef.current) clearInterval(pomoTimerRef.current)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [pomoIsRunning])

  // Countdown interval (supports instant catch-up when phone wakes from sleep)
  useEffect(() => {
    const tickCountdown = () => {
      const endMs = cdEndTimeRef.current
      if (!endMs) return
      const rem = Math.max(0, Math.ceil((endMs - Date.now()) / 1000))
      if (rem !== cdSecondsRef.current) {
        cdSecondsRef.current = rem
        useTimerStore.getState().setCdSecondsRemaining(rem)
      }

      if (rem <= 0 && !cdCompletedRef.current) {
        cdCompletedRef.current = true
        cdEndTimeRef.current = null
        const mins = cdInitialMinutesRef.current
        const subName = currentSubjectRef.current?.name || 'General Focus'
        const prefs = timerPrefsRef.current

        playStudyChime('focusComplete')
        callbacksRef.current.onStudySessionComplete(mins, 'timer')
        useTimerStore.getState().setCdIsRunning(false)
        const resetSecs = mins * 60
        cdSecondsRef.current = resetSecs
        useTimerStore.getState().setCdSecondsRemaining(resetSecs)

        useUIStore
          .getState()
          .showNotice(`${mins}m countdown complete (${subName}).`, 'success')
        if (prefs.enableDesktopNotifications) {
          void sendStudyNotification(
            'Countdown Complete',
            `${mins}m ${subName} session logged.`
          )
        }
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        tickCountdown()
      }
    }

    if (cdIsRunning) {
      cdCompletedRef.current = false
      let initialEnd = Date.now() + cdSecondsRef.current * 1000
      try {
        const raw = localStorage.getItem('switch_active_timers_v1')
        const parsed = raw ? JSON.parse(raw) : null
        if (typeof parsed?.cdEndTimeMs === 'number' && parsed.cdEndTimeMs > 0) {
          initialEnd = parsed.cdEndTimeMs
        }
      } catch {
        // Ignore
      }
      cdEndTimeRef.current = initialEnd
      tickCountdown()
      cdTimerRef.current = window.setInterval(tickCountdown, 250)
      document.addEventListener('visibilitychange', onVisibility)
    } else {
      cdEndTimeRef.current = null
      if (cdTimerRef.current) clearInterval(cdTimerRef.current)
    }
    return () => {
      if (cdTimerRef.current) clearInterval(cdTimerRef.current)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [cdIsRunning])

  // Persist active timer snapshot including running wall-clock timestamps.
  useEffect(() => {
    const saveTimerSnapshot = () => {
      try {
        const snapshot = {
          swElapsedMs: swIsRunning
            ? Math.max(0, Date.now() - swStartTimeRef.current)
            : swElapsedRef.current,
          swStartedAtMs: swIsRunning ? swStartTimeRef.current : null,
          swLaps,
          pomoMode,
          pomoFocusMinutes,
          pomoTimeLeft,
          pomoIsRunning,
          pomoEndTimeMs: pomoIsRunning ? pomoEndTimeRef.current : null,
          pomoCycleCount,
          pomoSelectedTree,
          cdInitialMinutes,
          cdSecondsRemaining,
          cdIsRunning,
          cdEndTimeMs: cdIsRunning ? cdEndTimeRef.current : null
        }
        localStorage.setItem(
          'switch_active_timers_v1',
          JSON.stringify(snapshot)
        )
      } catch {
        // Ignore storage errors
      }
    }

    saveTimerSnapshot()
    window.addEventListener('beforeunload', saveTimerSnapshot)
    document.addEventListener('visibilitychange', saveTimerSnapshot)
    return () => {
      window.removeEventListener('beforeunload', saveTimerSnapshot)
      document.removeEventListener('visibilitychange', saveTimerSnapshot)
    }
  }, [
    swIsRunning,
    swLaps,
    pomoMode,
    pomoFocusMinutes,
    pomoTimeLeft,
    pomoIsRunning,
    pomoCycleCount,
    pomoSelectedTree,
    cdInitialMinutes,
    cdSecondsRemaining,
    cdIsRunning
  ])

  // Live window title sync (taskbar/titlebar countdown).
  const lastTitleRef = useRef<string>('')
  useEffect(() => {
    const subLabel = currentSubject?.name || 'Focus'
    let nextTitle = 'Switch - Study Workspace & Music Studio'

    if (pomoIsRunning) {
      const m = Math.floor(pomoTimeLeft / 60)
      const s = pomoTimeLeft % 60
      const clock = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      nextTitle =
        pomoMode === 'focus'
          ? `${clock} · ${subLabel} — Switch`
          : `${clock} · Break — Switch`
    } else if (swIsRunning) {
      const totalSecs = Math.floor(swElapsedMs / 1000)
      const m = Math.floor(totalSecs / 60)
      const s = totalSecs % 60
      const clock = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      nextTitle = `${clock} · ${subLabel} — Switch`
    } else if (cdIsRunning) {
      const m = Math.floor(cdSecondsRemaining / 60)
      const s = cdSecondsRemaining % 60
      const clock = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      nextTitle = `${clock} · Timer (${subLabel}) — Switch`
    }

    if (nextTitle !== lastTitleRef.current) {
      lastTitleRef.current = nextTitle
      document.title = nextTitle
      void window.api?.setWindowTitle?.(nextTitle)
    }
  }, [
    pomoIsRunning,
    pomoTimeLeft,
    pomoMode,
    swIsRunning,
    Math.floor(swElapsedMs / 1000),
    cdIsRunning,
    cdSecondsRemaining,
    currentSubject?.name
  ])

  const toggleSw = () => {
    playStudyChime('tap')
    useTimerStore.getState().setSwIsRunning((prev) => !prev)
  }

  const resetSw = () => {
    const state = useTimerStore.getState()
    state.setSwIsRunning(false)
    state.setSwElapsedMs(0)
    state.setSwLaps([])
  }

  const lapSw = () => {
    const state = useTimerStore.getState()
    if (!state.swIsRunning) return
    const prevTime = state.swLaps.length > 0 ? state.swLaps[0].time : 0
    const splitTime = state.swElapsedMs - prevTime
    state.setSwLaps((prev) => [
      {
        index: prev.length + 1,
        time: state.swElapsedMs,
        splitTime
      },
      ...prev
    ])
  }

  const saveSw = () => {
    const state = useTimerStore.getState()
    const mins = Math.round(state.swElapsedMs / 60000)
    if (mins >= 1) {
      callbacksRef.current.onStudySessionComplete(mins, 'stopwatch')
      playStudyChime('focusComplete')
      useUIStore
        .getState()
        .showNotice(
          `Logged ${mins}m stopwatch session to ${
            currentSubjectRef.current?.name || 'General Focus'
          }.`,
          'success'
        )
      resetSw()
    } else {
      useUIStore
        .getState()
        .showNotice(
          'Session is under 1 minute. Keep studying to log it.',
          'warn'
        )
    }
  }

  const togglePomo = () => {
    playStudyChime('tap')
    useTimerStore.getState().setPomoIsRunning((prev) => !prev)
  }

  const resetPomo = () => {
    const state = useTimerStore.getState()
    state.setPomoIsRunning(false)
    const secs =
      state.pomoMode === 'focus'
        ? state.pomoFocusMinutes * 60
        : state.pomoMode === 'shortBreak'
          ? timerPreferences.shortBreakMinutes * 60
          : timerPreferences.longBreakMinutes * 60
    pomoTimeLeftRef.current = secs
    state.setPomoTimeLeft(secs)
  }

  const skipPomo = () => {
    const state = useTimerStore.getState()
    state.setPomoIsRunning(false)
    if (state.pomoMode === 'focus') {
      const secs = timerPreferences.shortBreakMinutes * 60
      state.setPomoMode('shortBreak')
      pomoTimeLeftRef.current = secs
      state.setPomoTimeLeft(secs)
    } else {
      const secs = state.pomoFocusMinutes * 60
      state.setPomoMode('focus')
      pomoTimeLeftRef.current = secs
      state.setPomoTimeLeft(secs)
    }
  }

  const handleSwitchPomoMode = (newMode: PomodoroMode) => {
    const state = useTimerStore.getState()
    state.setPomoIsRunning(false)
    state.setPomoMode(newMode)
    const secs =
      newMode === 'focus'
        ? state.pomoFocusMinutes * 60
        : newMode === 'shortBreak'
          ? timerPreferences.shortBreakMinutes * 60
          : timerPreferences.longBreakMinutes * 60
    pomoTimeLeftRef.current = secs
    state.setPomoTimeLeft(secs)
  }

  const handleChangePomoFocusMinutes = (mins: number) => {
    const state = useTimerStore.getState()
    state.setPomoIsRunning(false)
    state.setPomoFocusMinutes(mins)
    setFocusMinutes(mins)
    if (state.pomoMode === 'focus') {
      const secs = mins * 60
      pomoTimeLeftRef.current = secs
      state.setPomoTimeLeft(secs)
    }
  }

  const logPomoEarly = () => {
    const state = useTimerStore.getState()
    if (state.pomoMode !== 'focus') return
    const elapsedMins = Math.floor(
      Math.max(0, state.pomoFocusMinutes * 60 - state.pomoTimeLeft) / 60
    )
    if (elapsedMins < 1) return
    playStudyChime('focusComplete')
    callbacksRef.current.onPomodoroComplete(
      elapsedMins,
      'pomodoro',
      state.pomoSelectedTree
    )
    useUIStore
      .getState()
      .showNotice(
        `Logged ${elapsedMins}m early to ${
          currentSubjectRef.current?.name || 'General Focus'
        }.`,
        'success'
      )
    resetPomo()
  }

  const toggleCd = () => {
    playStudyChime('tap')
    useTimerStore.getState().setCdIsRunning((prev) => !prev)
  }

  const resetCd = () => {
    const state = useTimerStore.getState()
    state.setCdIsRunning(false)
    const secs = state.cdInitialMinutes * 60
    cdSecondsRef.current = secs
    state.setCdSecondsRemaining(secs)
  }

  const handleSelectCdPreset = (mins: number) => {
    const state = useTimerStore.getState()
    state.setCdIsRunning(false)
    state.setCdInitialMinutes(mins)
    const secs = mins * 60
    cdSecondsRef.current = secs
    state.setCdSecondsRemaining(secs)
  }

  const logCdEarly = () => {
    const state = useTimerStore.getState()
    const elapsedMins = Math.floor(
      Math.max(0, state.cdInitialMinutes * 60 - state.cdSecondsRemaining) / 60
    )
    if (elapsedMins < 1) return
    playStudyChime('focusComplete')
    callbacksRef.current.onStudySessionComplete(elapsedMins, 'timer')
    useUIStore
      .getState()
      .showNotice(
        `Logged ${elapsedMins}m early to ${
          currentSubjectRef.current?.name || 'General Focus'
        }.`,
        'success'
      )
    resetCd()
  }

  return {
    swElapsedMs,
    swIsRunning,
    swLaps,
    pomoMode,
    pomoFocusMinutes,
    pomoTimeLeft,
    pomoIsRunning,
    pomoCycleCount,
    pomoSelectedTree,
    cdInitialMinutes,
    cdSecondsRemaining,
    cdIsRunning,
    toggleSw,
    resetSw,
    lapSw,
    saveSw,
    togglePomo,
    resetPomo,
    skipPomo,
    handleSwitchPomoMode,
    handleChangePomoFocusMinutes,
    logPomoEarly,
    toggleCd,
    resetCd,
    handleSelectCdPreset,
    logCdEarly,
    setPomoSelectedTree
  }
}
