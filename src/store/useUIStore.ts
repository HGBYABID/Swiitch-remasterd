import { create } from 'zustand'
import type { AppTab, OnlineMusicTrack, VideoPlayRequest } from '../types'

/**
 * Phase 1 of the App.tsx decomposition: transient UI state lives here.
 *
 * Persistence deliberately stays in App.tsx for now so the existing
 * localStorage/study-data keys and migration behaviour are untouched.
 */

export interface AppNotice {
  text: string
  tone: 'info' | 'success' | 'warn'
}

const VALID_TABS: readonly AppTab[] = [
  'dashboard',
  'pomodoro',
  'stopwatch',
  'timer',
  'forest',
  'tasks',
  'goals',
  'mindmaps',
  'analytics',
  'music',
  'namida',
  'videoplay',
  'remix',
  'cinematic',
  'hollow',
  'calculator',
  'ai'
]

function readSavedTab(): AppTab {
  try {
    const saved = localStorage.getItem('study_active_tab')
    if (saved && (VALID_TABS as readonly string[]).includes(saved)) {
      return saved as AppTab
    }
  } catch {
    // Ignore storage errors
  }
  return 'dashboard'
}

function readStoredFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

let videoPlayKey = 0
let noticeTimer: number | null = null

export type PreferencesTab = 'themes' | 'create' | 'layout' | 'data' | 'sync'

interface UIState {
  activeTab: AppTab
  videoPlayRequest: VideoPlayRequest | null
  isHollowMode: boolean
  isHollowLocked: boolean
  isLyricsOpen: boolean
  isOnboardingOpen: boolean
  isSwitchFlashing: boolean
  isThemeModalOpen: boolean
  preferencesTab: PreferencesTab
  isSubjectModalOpen: boolean
  isSoundSettingsOpen: boolean
  isMobileMoreOpen: boolean
  isMobilePlayerOpen: boolean
  appNotice: AppNotice | null

  setActiveTab: (tab: AppTab) => void
  setVideoPlayRequest: (request: VideoPlayRequest | null) => void
  openVideoPlay: (track: OnlineMusicTrack) => void
  setIsHollowMode: (value: boolean) => void
  setIsHollowLocked: (value: boolean) => void
  setIsLyricsOpen: (value: boolean) => void
  setIsOnboardingOpen: (value: boolean) => void
  setIsSwitchFlashing: (value: boolean) => void
  setIsThemeModalOpen: (value: boolean) => void
  openPreferences: (tab?: PreferencesTab) => void
  setIsSubjectModalOpen: (value: boolean) => void
  setIsSoundSettingsOpen: (value: boolean) => void
  setIsMobileMoreOpen: (value: boolean) => void
  setIsMobilePlayerOpen: (value: boolean) => void
  setAppNotice: (notice: AppNotice | null) => void
  showNotice: (text: string, tone?: AppNotice['tone']) => void
}

export const useUIStore = create<UIState>((set) => ({
  activeTab: readSavedTab(),
  videoPlayRequest: null,
  isHollowMode: readStoredFlag('study_hollow_mode'),
  isHollowLocked: readStoredFlag('study_hollow_locked'),
  setIsHollowLocked: (value: boolean) => {
    try {
      localStorage.setItem('study_hollow_locked', String(value))
    } catch {
      // Ignore storage errors; the in-memory state still updates.
    }
    set({ isHollowLocked: value })
  },
  isLyricsOpen: readStoredFlag('music_lyrics_open'),
  isOnboardingOpen: false,
  isSwitchFlashing: false,
  isThemeModalOpen: false,
  preferencesTab: 'themes',
  isSubjectModalOpen: false,
  isSoundSettingsOpen: false,
  isMobileMoreOpen: false,
  isMobilePlayerOpen: false,
  appNotice: null,

  setActiveTab: (tab) => set({ activeTab: tab, isMobileMoreOpen: false }),
  setVideoPlayRequest: (request) => set({ videoPlayRequest: request }),
  openVideoPlay: (track) => {
    videoPlayKey += 1
    set({
      videoPlayRequest: { key: videoPlayKey, track },
      activeTab: 'videoplay',
      isMobileMoreOpen: false
    })
  },
  setIsHollowMode: (value) => set({ isHollowMode: value }),
  setIsLyricsOpen: (value) => set({ isLyricsOpen: value }),
  setIsOnboardingOpen: (value) => set({ isOnboardingOpen: value }),
  setIsSwitchFlashing: (value) => set({ isSwitchFlashing: value }),
  setIsThemeModalOpen: (value) =>
    set((state) => ({
      isThemeModalOpen: value,
      preferencesTab: value ? state.preferencesTab : 'themes'
    })),
  openPreferences: (tab = 'themes') =>
    set({
      isThemeModalOpen: true,
      preferencesTab: tab,
      isMobileMoreOpen: false
    }),
  setIsSubjectModalOpen: (value) => set({ isSubjectModalOpen: value }),
  setIsSoundSettingsOpen: (value) => set({ isSoundSettingsOpen: value }),
  setIsMobileMoreOpen: (value) => set({ isMobileMoreOpen: value }),
  setIsMobilePlayerOpen: (value) => set({ isMobilePlayerOpen: value }),
  setAppNotice: (notice) => set({ appNotice: notice }),
  showNotice: (text, tone = 'info') => {
    if (noticeTimer !== null) window.clearTimeout(noticeTimer)
    set({ appNotice: { text, tone } })
    noticeTimer = window.setTimeout(() => {
      noticeTimer = null
      set({ appNotice: null })
    }, 4500)
  }
}))
