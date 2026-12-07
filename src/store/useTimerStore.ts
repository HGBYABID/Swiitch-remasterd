import { create } from 'zustand'
import type { PlantedTree } from '../types'

export type PomodoroMode = 'focus' | 'shortBreak' | 'longBreak'

export interface StopwatchLap {
  index: number
  time: number
  splitTime: number
}

type Setter<T> = (value: T | ((prev: T) => T)) => void

function resolveUpdate<T>(value: T | ((prev: T) => T), prev: T): T {
  return typeof value === 'function' ? (value as (prev: T) => T)(prev) : value
}

function readSnapshot(): Record<string, any> | null {
  try {
    const raw = localStorage.getItem('switch_active_timers_v1')
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function readFocusMinutes(): number {
  try {
    const saved = localStorage.getItem('study_focus_minutes')
    const parsed = saved ? parseInt(saved, 10) : 25
    return Number.isFinite(parsed) ? parsed : 25
  } catch {
    return 25
  }
}

const snapshot = readSnapshot()
const initialFocusMinutes = readFocusMinutes()

interface TimerState {
  // Stopwatch
  swElapsedMs: number
  swIsRunning: boolean
  swLaps: StopwatchLap[]

  // Pomodoro
  pomoMode: PomodoroMode
  pomoFocusMinutes: number
  pomoTimeLeft: number
  pomoIsRunning: boolean
  pomoCycleCount: number
  pomoSelectedTree: PlantedTree['species']

  // Countdown
  cdInitialMinutes: number
  cdSecondsRemaining: number
  cdIsRunning: boolean

  setSwElapsedMs: Setter<number>
  setSwIsRunning: Setter<boolean>
  setSwLaps: Setter<StopwatchLap[]>
  setPomoMode: Setter<PomodoroMode>
  setPomoFocusMinutes: Setter<number>
  setPomoTimeLeft: Setter<number>
  setPomoIsRunning: Setter<boolean>
  setPomoCycleCount: Setter<number>
  setPomoSelectedTree: Setter<PlantedTree['species']>
  setCdInitialMinutes: Setter<number>
  setCdSecondsRemaining: Setter<number>
  setCdIsRunning: Setter<boolean>
}

export const useTimerStore = create<TimerState>((set) => ({
  swElapsedMs:
    typeof snapshot?.swElapsedMs === 'number'
      ? Math.max(0, snapshot.swElapsedMs)
      : 0,
  swIsRunning: false,
  swLaps: Array.isArray(snapshot?.swLaps) ? snapshot.swLaps : [],

  pomoMode:
    snapshot?.pomoMode === 'shortBreak' || snapshot?.pomoMode === 'longBreak'
      ? snapshot.pomoMode
      : 'focus',
  pomoFocusMinutes:
    typeof snapshot?.pomoFocusMinutes === 'number' &&
    snapshot.pomoFocusMinutes > 0
      ? snapshot.pomoFocusMinutes
      : initialFocusMinutes,
  pomoTimeLeft:
    typeof snapshot?.pomoTimeLeft === 'number' && snapshot.pomoTimeLeft > 0
      ? snapshot.pomoTimeLeft
      : initialFocusMinutes * 60,
  pomoIsRunning: false,
  pomoCycleCount:
    typeof snapshot?.pomoCycleCount === 'number'
      ? snapshot.pomoCycleCount
      : 0,
  pomoSelectedTree: snapshot?.pomoSelectedTree || 'sakura',

  cdInitialMinutes:
    typeof snapshot?.cdInitialMinutes === 'number' &&
    snapshot.cdInitialMinutes > 0
      ? snapshot.cdInitialMinutes
      : 30,
  cdSecondsRemaining:
    typeof snapshot?.cdSecondsRemaining === 'number' &&
    snapshot.cdSecondsRemaining > 0
      ? snapshot.cdSecondsRemaining
      : 30 * 60,
  cdIsRunning: false,

  setSwElapsedMs: (value) =>
    set((state) => ({
      swElapsedMs: resolveUpdate(value, state.swElapsedMs)
    })),
  setSwIsRunning: (value) =>
    set((state) => ({
      swIsRunning: resolveUpdate(value, state.swIsRunning)
    })),
  setSwLaps: (value) =>
    set((state) => ({ swLaps: resolveUpdate(value, state.swLaps) })),
  setPomoMode: (value) =>
    set((state) => ({ pomoMode: resolveUpdate(value, state.pomoMode) })),
  setPomoFocusMinutes: (value) =>
    set((state) => ({
      pomoFocusMinutes: resolveUpdate(value, state.pomoFocusMinutes)
    })),
  setPomoTimeLeft: (value) =>
    set((state) => ({
      pomoTimeLeft: resolveUpdate(value, state.pomoTimeLeft)
    })),
  setPomoIsRunning: (value) =>
    set((state) => ({
      pomoIsRunning: resolveUpdate(value, state.pomoIsRunning)
    })),
  setPomoCycleCount: (value) =>
    set((state) => ({
      pomoCycleCount: resolveUpdate(value, state.pomoCycleCount)
    })),
  setPomoSelectedTree: (value) =>
    set((state) => ({
      pomoSelectedTree: resolveUpdate(value, state.pomoSelectedTree)
    })),
  setCdInitialMinutes: (value) =>
    set((state) => ({
      cdInitialMinutes: resolveUpdate(value, state.cdInitialMinutes)
    })),
  setCdSecondsRemaining: (value) =>
    set((state) => ({
      cdSecondsRemaining: resolveUpdate(value, state.cdSecondsRemaining)
    })),
  setCdIsRunning: (value) =>
    set((state) => ({
      cdIsRunning: resolveUpdate(value, state.cdIsRunning)
    }))
}))
