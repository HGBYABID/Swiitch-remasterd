import {
  AmbientSoundPreferences,
  BuiltinThemeId,
  LayoutSettings,
  StreakSettings,
  SwitchPersonaConfig,
  ThemeConfig,
  ThemeId,
  TimerPreferences
} from './types'

export const DEFAULT_LAYOUT_SETTINGS: LayoutSettings = {
  sidebarPosition: 'left',
  sidebarStyle: 'full',
  density: 'comfortable',
  cornerStyle: 'balanced',
  fontScale: 'md',
  centerContentWidth: 'standard',
  showBottomPlayer: true
}

export const DEFAULT_TIMER_PREFERENCES: TimerPreferences = {
  autoStartBreaks: true,
  autoStartNextFocus: true,
  enableDesktopNotifications: true,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  strictFocusMode: false
}

export const DEFAULT_AMBIENT_PREFERENCES: AmbientSoundPreferences = {
  masterVolume: 0.6,
  channels: {
    brown: { enabled: false, volume: 0.65 },
    pink: { enabled: false, volume: 0.5 },
    rain: { enabled: false, volume: 0.7 },
    fireplace: { enabled: false, volume: 0.6 },
    binaural: { enabled: false, volume: 0.35 }
  }
}

export const DEFAULT_SWITCH_PERSONA_CONFIG: SwitchPersonaConfig = {
  hollowThemeId: 'vampiricNeon',
  hollowFocusMinutes: 50,
  hollowOpenCinema: false,
  hollowEqPreset: ''
}

export const DEFAULT_STREAK_SETTINGS: StreakSettings = {
  restDays: []
}

export const THEMES: Record<BuiltinThemeId, ThemeConfig> = {
  obsidian: {
    id: 'obsidian',
    name: 'Paper & Ink',
    category: 'dark',
    bgPrimary: '#14161a',
    bgSurface: '#191c21',
    bgCard: '#1f232a',
    bgCardContrast: '#e8e4da',
    textPrimary: '#ece9e2',
    textSecondary: '#a8a49a',
    textContrast: '#14161a',
    accent: '#8aa4bf',
    accentMuted: 'rgba(138, 164, 191, 0.14)',
    accentGlow: 'rgba(138, 164, 191, 0.28)',
    border: 'rgba(236, 233, 226, 0.09)'
  },
  lime: {
    id: 'lime',
    name: 'Electric Lime',
    category: 'dark',
    bgPrimary: '#080a0f',
    bgSurface: '#0e121a',
    bgCard: '#131824',
    bgCardContrast: '#ffffff',
    textPrimary: '#f8fafc',
    textSecondary: '#94a3b8',
    textContrast: '#0b0f19',
    accent: '#c6ff00',
    accentMuted: 'rgba(198, 255, 0, 0.16)',
    accentGlow: 'rgba(198, 255, 0, 0.35)',
    border: 'rgba(255, 255, 255, 0.08)'
  },
  amber: {
    // Image 2 Style: Workspace Velvet Black with Vivid Solar Tangerine #ff782d
    id: 'amber',
    name: 'Amber',
    category: 'dark',
    bgPrimary: '#070709',
    bgSurface: '#0f0f13',
    bgCard: '#16161c',
    bgCardContrast: '#ff782d',
    textPrimary: '#ffffff',
    textSecondary: '#a1a1aa',
    textContrast: '#ffffff',
    accent: '#ff782d',
    accentMuted: 'rgba(255, 120, 45, 0.18)',
    accentGlow: 'rgba(255, 120, 45, 0.4)',
    border: 'rgba(255, 255, 255, 0.07)'
  },
  monochrome: {
    // Image 3 Style: iDraft Frosted Luxury Monochrome with Stark Noir/Porcelain
    id: 'monochrome',
    name: 'Monochrome',
    category: 'dark',
    bgPrimary: '#09090b',
    bgSurface: '#141417',
    bgCard: '#1c1c21',
    bgCardContrast: '#ffffff',
    textPrimary: '#fafafa',
    textSecondary: '#a1a1aa',
    textContrast: '#09090b',
    accent: '#ffffff',
    accentMuted: 'rgba(255, 255, 255, 0.15)',
    accentGlow: 'rgba(255, 255, 255, 0.25)',
    border: 'rgba(255, 255, 255, 0.1)'
  },
  matcha: {
    id: 'matcha',
    name: 'Emerald',
    category: 'dark',
    bgPrimary: '#060d09',
    bgSurface: '#0c1712',
    bgCard: '#12221b',
    bgCardContrast: '#34d399',
    textPrimary: '#f0fdf4',
    textSecondary: '#86efac',
    textContrast: '#060d09',
    accent: '#10b981',
    accentMuted: 'rgba(16, 185, 129, 0.18)',
    accentGlow: 'rgba(16, 185, 129, 0.35)',
    border: 'rgba(16, 185, 129, 0.18)'
  },
  nord: {
    id: 'nord',
    name: 'Nord',
    category: 'dark',
    bgPrimary: '#080d16',
    bgSurface: '#0f1726',
    bgCard: '#172236',
    bgCardContrast: '#38bdf8',
    textPrimary: '#f0f9ff',
    textSecondary: '#93c5fd',
    textContrast: '#080d16',
    accent: '#38bdf8',
    accentMuted: 'rgba(56, 189, 248, 0.18)',
    accentGlow: 'rgba(56, 189, 248, 0.35)',
    border: 'rgba(56, 189, 248, 0.16)'
  },
  academia: {
    id: 'academia',
    name: 'Sepia',
    category: 'dark',
    bgPrimary: '#0d0b09',
    bgSurface: '#161310',
    bgCard: '#211c18',
    bgCardContrast: '#d4a373',
    textPrimary: '#faf6f0',
    textSecondary: '#cbb69d',
    textContrast: '#0d0b09',
    accent: '#d4a373',
    accentMuted: 'rgba(212, 163, 115, 0.18)',
    accentGlow: 'rgba(212, 163, 115, 0.35)',
    border: 'rgba(212, 163, 115, 0.18)'
  },
  gothicVoid: {
    id: 'gothicVoid',
    name: 'Violet',
    category: 'dark',
    bgPrimary: '#05040a',
    bgSurface: '#0d0918',
    bgCard: '#150f26',
    bgCardContrast: '#c084fc',
    textPrimary: '#f5f3ff',
    textSecondary: '#a78bfa',
    textContrast: '#05040a',
    accent: '#a855f7',
    accentMuted: 'rgba(168, 85, 247, 0.18)',
    accentGlow: 'rgba(168, 85, 247, 0.45)',
    border: 'rgba(168, 85, 247, 0.22)'
  },
  gothicAbyss: {
    id: 'gothicAbyss',
    name: 'Cobalt',
    category: 'dark',
    bgPrimary: '#04060e',
    bgSurface: '#080d1d',
    bgCard: '#0e162d',
    bgCardContrast: '#60a5fa',
    textPrimary: '#f0f7ff',
    textSecondary: '#93c5fd',
    textContrast: '#04060e',
    accent: '#3b82f6',
    accentMuted: 'rgba(59, 130, 246, 0.18)',
    accentGlow: 'rgba(59, 130, 246, 0.45)',
    border: 'rgba(59, 130, 246, 0.2)'
  },
  gothicEclipse: {
    id: 'gothicEclipse',
    name: 'Indigo',
    category: 'dark',
    bgPrimary: '#06040d',
    bgSurface: '#0c081c',
    bgCard: '#16102c',
    bgCardContrast: '#818cf8',
    textPrimary: '#faf5ff',
    textSecondary: '#c4b5fd',
    textContrast: '#06040d',
    accent: '#6366f1',
    accentMuted: 'rgba(99, 102, 241, 0.2)',
    accentGlow: 'rgba(99, 102, 241, 0.45)',
    border: 'rgba(99, 102, 241, 0.22)'
  },
  vampiricNeon: {
    id: 'vampiricNeon',
    name: 'Orchid',
    category: 'dark',
    bgPrimary: '#04040a',
    bgSurface: '#0b0716',
    bgCard: '#140d28',
    bgCardContrast: '#f472b6',
    textPrimary: '#fdf4ff',
    textSecondary: '#e879f9',
    textContrast: '#04040a',
    accent: '#d946ef',
    accentMuted: 'rgba(217, 70, 239, 0.18)',
    accentGlow: 'rgba(217, 70, 239, 0.45)',
    border: 'rgba(217, 70, 239, 0.22)'
  },
  matrix: {
    id: 'matrix',
    name: 'Matrix',
    category: 'dark',
    bgPrimary: '#020703',
    bgSurface: '#051208',
    bgCard: '#091c0e',
    bgCardContrast: '#00ff66',
    textPrimary: '#e6ffe6',
    textSecondary: '#39d353',
    textContrast: '#00290e',
    accent: '#00ff66',
    accentMuted: 'rgba(0, 255, 102, 0.18)',
    accentGlow: 'rgba(0, 255, 102, 0.5)',
    border: 'rgba(0, 255, 102, 0.25)'
  },
  cyberpunk: {
    id: 'cyberpunk',
    name: 'Cyan',
    category: 'dark',
    bgPrimary: '#05050f',
    bgSurface: '#0c0c1f',
    bgCard: '#141432',
    bgCardContrast: '#00f0ff',
    textPrimary: '#f5f8ff',
    textSecondary: '#a5b4fc',
    textContrast: '#05050f',
    accent: '#00f0ff',
    accentMuted: 'rgba(0, 240, 255, 0.18)',
    accentGlow: 'rgba(0, 240, 255, 0.5)',
    border: 'rgba(0, 240, 255, 0.25)'
  },
  synthwave: {
    id: 'synthwave',
    name: 'Synthwave',
    category: 'dark',
    bgPrimary: '#090314',
    bgSurface: '#140826',
    bgCard: '#200d3b',
    bgCardContrast: '#ff2a85',
    textPrimary: '#fff0f8',
    textSecondary: '#f472b6',
    textContrast: '#090314',
    accent: '#ff2a85',
    accentMuted: 'rgba(255, 42, 133, 0.2)',
    accentGlow: 'rgba(255, 42, 133, 0.5)',
    border: 'rgba(255, 42, 133, 0.28)'
  }
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim()
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6)
  const num = parseInt(full, 16)
  if (Number.isNaN(num)) return [138, 164, 191]
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function isLightHex(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.56
}

export function buildThemeConfig(input: {
  id: string
  name: string
  category: 'dark' | 'light'
  bgPrimary: string
  bgSurface: string
  bgCard: string
  textPrimary: string
  textSecondary: string
  accent: string
  borderHex?: string
  borderRaw?: string
}): ThemeConfig {
  const border =
    input.borderRaw ||
    (input.borderHex
      ? hexToRgba(input.borderHex, input.category === 'light' ? 0.22 : 0.16)
      : input.category === 'light'
        ? 'rgba(15, 23, 42, 0.12)'
        : 'rgba(255, 255, 255, 0.09)')

  return {
    id: input.id,
    name: input.name.trim() || 'Custom Theme',
    category: input.category,
    isCustom: true,
    bgPrimary: input.bgPrimary,
    bgSurface: input.bgSurface,
    bgCard: input.bgCard,
    bgCardContrast: input.accent,
    textPrimary: input.textPrimary,
    textSecondary: input.textSecondary,
    textContrast: isLightHex(input.accent) ? '#0b0f17' : '#ffffff',
    accent: input.accent,
    accentMuted: hexToRgba(input.accent, 0.18),
    accentGlow: hexToRgba(input.accent, 0.36),
    border
  }
}

export function getAllThemesList(customThemes: ThemeConfig[] = []): ThemeConfig[] {
  return [...Object.values(THEMES), ...customThemes]
}

export function findThemeById(themeId: ThemeId, customThemes: ThemeConfig[] = []): ThemeConfig {
  if (themeId in THEMES) {
    return THEMES[themeId as BuiltinThemeId]
  }
  const foundCustom = customThemes.find((t) => t.id === themeId)
  return foundCustom || THEMES.obsidian
}

export function applyTheme(themeId: ThemeId, customThemes: ThemeConfig[] = []) {
  const theme = findThemeById(themeId, customThemes)
  const root = document.documentElement

  root.style.setProperty('--bg-dark', theme.bgPrimary)
  root.style.setProperty('--bg-surface', theme.bgSurface)
  root.style.setProperty('--bg-card', theme.bgCard)
  root.style.setProperty('--bg-card-contrast', theme.bgCardContrast)
  root.style.setProperty('--text-main', theme.textPrimary)
  root.style.setProperty('--text-muted', theme.textSecondary)
  root.style.setProperty('--text-contrast', theme.textContrast)
  root.style.setProperty('--accent-primary', theme.accent)
  root.style.setProperty('--accent-glow', theme.accentGlow)
  root.style.setProperty('--accent-muted', theme.accentMuted)
  root.style.setProperty('--accent-soft', hexToRgba(theme.accent, 0.07))
  root.style.setProperty('--accent-soft-strong', hexToRgba(theme.accent, 0.12))
  root.style.setProperty('--accent-border', hexToRgba(theme.accent, 0.26))
  root.style.setProperty('--accent-strong', hexToRgba(theme.accent, 0.5))
  root.style.setProperty('--border-subtle', theme.border)

  if (theme.category === 'light') {
    root.classList.add('light-theme')
    root.classList.remove('dark-theme')
  } else {
    root.classList.add('dark-theme')
    root.classList.remove('light-theme')
  }

  if (typeof document !== 'undefined') {
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', theme.bgPrimary)
    }
  }
}

export function applyLayout(layout: LayoutSettings) {
  const root = document.documentElement

  const radiusMap = {
    sharp: { xs: '2px', sm: '4px', md: '4px', lg: '6px', xl: '6px' },
    balanced: { xs: '4px', sm: '6px', md: '6px', lg: '8px', xl: '10px' },
    rounded: { xs: '6px', sm: '8px', md: '10px', lg: '14px', xl: '16px' }
  }[layout.cornerStyle || 'balanced']

  root.style.setProperty('--radius-xs', radiusMap.xs)
  root.style.setProperty('--radius-sm', radiusMap.sm)
  root.style.setProperty('--radius-md', radiusMap.md)
  root.style.setProperty('--radius-lg', radiusMap.lg)
  root.style.setProperty('--radius-xl', radiusMap.xl)

  const maxW =
    layout.centerContentWidth === 'full'
      ? '100%'
      : layout.centerContentWidth === 'wide'
        ? '1360px'
        : '1080px'
  root.style.setProperty('--content-max-width', maxW)

  const fontSizePx = layout.fontScale === 'sm' ? '13px' : layout.fontScale === 'lg' ? '15px' : '14px'
  root.style.setProperty('--base-font-size', fontSizePx)

  root.classList.toggle('layout-sidebar-right', layout.sidebarPosition === 'right')
  root.classList.toggle('layout-sidebar-compact', layout.sidebarStyle === 'compact')
  root.classList.toggle('layout-density-compact', layout.density === 'compact')
  root.classList.toggle('layout-hide-player', !layout.showBottomPlayer)
}
