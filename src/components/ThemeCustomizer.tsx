import { useEffect, useRef, useState } from 'react'
import {
  LayoutSettings,
  StreakSettings,
  SwitchPersonaConfig,
  ThemeConfig,
  ThemeId,
  TimerPreferences,
  WorkspaceBackupPayload
} from '../types'
import {
  THEMES,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_STREAK_SETTINGS,
  DEFAULT_SWITCH_PERSONA_CONFIG,
  DEFAULT_TIMER_PREFERENCES,
  buildThemeConfig,
  findThemeById,
  getAllThemesList
} from '../themes'
import { EQ_PRESETS } from '../audioEngine'
import { validateWorkspaceBackup } from '../utils/backupValidation'
import {
  PaletteIcon,
  CloseIcon,
  CheckIcon,
  PlusIcon,
  TrashIcon,
  RefreshIcon,
  DownloadIcon,
  UploadIcon
} from './Icons'
import { SyncSettingsPanel } from './SyncSettingsPanel'
import type { PreferencesTab } from '../store/useUIStore'

interface ThemeCustomizerProps {
  isOpen: boolean
  onClose: () => void
  currentTheme: ThemeId
  customThemes: ThemeConfig[]
  onSelectTheme: (theme: ThemeId) => void
  onSaveCustomTheme: (theme: ThemeConfig) => void
  onDeleteCustomTheme: (themeId: string) => void
  layoutSettings: LayoutSettings
  onChangeLayoutSettings: (layout: LayoutSettings) => void
  focusMinutes: number
  onChangeFocusMinutes: (mins: number) => void
  dailyGoalHours: number
  onChangeDailyGoalHours: (hours: number) => void
  timerPreferences?: TimerPreferences
  onChangeTimerPreferences?: (prefs: TimerPreferences) => void
  userProfile?: { humanName: string; hollowName: string } | null
  onSaveUserProfile?: (profile: { humanName: string; hollowName: string }) => void
  switchPersonaConfig?: SwitchPersonaConfig
  onChangeSwitchPersonaConfig?: (cfg: SwitchPersonaConfig) => void
  streakSettings?: StreakSettings
  onChangeStreakSettings?: (settings: StreakSettings) => void
  onExportBackup?: () => Promise<void> | void
  onImportBackup?: (backup: WorkspaceBackupPayload, mode: 'replace' | 'merge') => void
  dataSummary?: {
    sessions: number
    trees: number
    tasks: number
    goals: number
    mindMaps: number
    notes: number
  }
  initialTab?: PreferencesTab
  onSyncNow?: (options?: { forceFull?: boolean; silent?: boolean }) => Promise<boolean>
  onPairWithServer?: (params: { serverUrl: string; pairCode: string }) => Promise<void>
  onAuthenticateAccount?: (params: {
    serverUrl: string
    username: string
    password: string
    isRegister?: boolean
  }) => Promise<void>
  onDisconnectSync?: () => Promise<void>
}

type CustomizerTab = PreferencesTab

interface DraftThemeColors {
  id: string | null
  name: string
  category: 'dark' | 'light'
  bgPrimary: string
  bgSurface: string
  bgCard: string
  accent: string
  textPrimary: string
  textSecondary: string
  borderHex: string
}

function toHex6(color: string, fallback: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(color.trim())) return color.trim()
  if (/^#[0-9a-fA-F]{3}$/.test(color.trim())) {
    const c = color.trim().slice(1)
    return `#${c[0]}${c[0]}${c[1]}${c[1]}${c[2]}${c[2]}`
  }
  return fallback
}

function makeDraftFromTheme(source: ThemeConfig, asNew: boolean): DraftThemeColors {
  return {
    id: asNew ? null : source.id,
    name: asNew ? `${source.name} Custom` : source.name,
    category: source.category,
    bgPrimary: toHex6(source.bgPrimary, '#0b0e14'),
    bgSurface: toHex6(source.bgSurface, '#111622'),
    bgCard: toHex6(source.bgCard, '#161c2c'),
    accent: toHex6(source.accent, '#3b82f6'),
    textPrimary: toHex6(source.textPrimary, '#f8fafc'),
    textSecondary: toHex6(source.textSecondary, '#94a3b8'),
    borderHex: source.category === 'light' ? '#cbd5e1' : '#334155'
  }
}

export function ThemeCustomizer({
  isOpen,
  onClose,
  currentTheme,
  customThemes,
  onSelectTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  layoutSettings,
  onChangeLayoutSettings,
  focusMinutes,
  onChangeFocusMinutes,
  dailyGoalHours,
  onChangeDailyGoalHours,
  timerPreferences = DEFAULT_TIMER_PREFERENCES,
  onChangeTimerPreferences,
  userProfile,
  onSaveUserProfile,
  switchPersonaConfig = DEFAULT_SWITCH_PERSONA_CONFIG,
  onChangeSwitchPersonaConfig,
  streakSettings = DEFAULT_STREAK_SETTINGS,
  onChangeStreakSettings,
  onExportBackup,
  onImportBackup,
  dataSummary,
  initialTab = 'themes',
  onSyncNow,
  onPairWithServer,
  onAuthenticateAccount,
  onDisconnectSync
}: ThemeCustomizerProps) {
  const [activeTab, setActiveTab] = useState<CustomizerTab>(initialTab)
  const [draft, setDraft] = useState<DraftThemeColors>(() =>
    makeDraftFromTheme(findThemeById(currentTheme, customThemes), true)
  )
  const [humanNameEdit, setHumanNameEdit] = useState(userProfile?.humanName || '')
  const [hollowNameEdit, setHollowNameEdit] = useState(userProfile?.hollowName || '')
  const [profileSavedMsg, setProfileSavedMsg] = useState(false)
  const [pendingBackup, setPendingBackup] = useState<WorkspaceBackupPayload | null>(null)
  const [backupStatus, setBackupStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const backupInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab || 'themes')
      setPendingBackup(null)
      setBackupStatus(null)
      setHumanNameEdit(userProfile?.humanName || '')
      setHollowNameEdit(userProfile?.hollowName || '')
      setProfileSavedMsg(false)
    }
  }, [isOpen, initialTab, userProfile])

  if (!isOpen) return null

  const allThemes = getAllThemesList(customThemes)

  const handleOpenCreateFrom = (baseTheme?: ThemeConfig, editExisting = false) => {
    const base = baseTheme || findThemeById(currentTheme, customThemes)
    setDraft(makeDraftFromTheme(base, !editExisting))
    setActiveTab('create')
  }

  const handleSwitchDraftMode = (mode: 'dark' | 'light') => {
    if (mode === 'light') {
      setDraft((prev) => ({
        ...prev,
        category: 'light',
        bgPrimary: '#f6f7f9',
        bgSurface: '#ffffff',
        bgCard: '#ffffff',
        textPrimary: '#111827',
        textSecondary: '#4b5563',
        borderHex: '#cbd5e1'
      }))
    } else {
      setDraft((prev) => ({
        ...prev,
        category: 'dark',
        bgPrimary: '#0b0e14',
        bgSurface: '#111520',
        bgCard: '#171c2b',
        textPrimary: '#f8fafc',
        textSecondary: '#94a3b8',
        borderHex: '#334155'
      }))
    }
  }

  const handleSaveTheme = () => {
    const id = draft.id || `custom_${Date.now().toString(36)}`
    const built = buildThemeConfig({
      id,
      name: draft.name.trim() || 'My Theme',
      category: draft.category,
      bgPrimary: draft.bgPrimary,
      bgSurface: draft.bgSurface,
      bgCard: draft.bgCard,
      textPrimary: draft.textPrimary,
      textSecondary: draft.textSecondary,
      accent: draft.accent,
      borderHex: draft.borderHex
    })
    onSaveCustomTheme(built)
    onSelectTheme(built.id)
    setActiveTab('themes')
  }

  const previewBuilt = buildThemeConfig({
    id: draft.id || 'preview',
    name: draft.name,
    category: draft.category,
    bgPrimary: draft.bgPrimary,
    bgSurface: draft.bgSurface,
    bgCard: draft.bgCard,
    textPrimary: draft.textPrimary,
    textSecondary: draft.textSecondary,
    accent: draft.accent,
    borderHex: draft.borderHex
  })

  const updateLayout = <K extends keyof LayoutSettings>(key: K, value: LayoutSettings[K]) => {
    onChangeLayoutSettings({ ...layoutSettings, [key]: value })
  }

  const updateTimerPref = <K extends keyof TimerPreferences>(
    key: K,
    value: TimerPreferences[K]
  ) => {
    if (onChangeTimerPreferences) {
      onChangeTimerPreferences({ ...timerPreferences, [key]: value })
    }
  }

  const handleSelectBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    // Parse-bomb guard: the runtime validator bounds the parsed object graph,
    // but a huge file should never reach JSON.parse or the FileReader at all.
    if (file.size > 20 * 1024 * 1024) {
      setPendingBackup(null)
      setBackupStatus({ type: 'err', text: 'Backup files must be 20 MB or smaller.' })
      return
    }

    const reader = new FileReader()
    reader.onerror = () => {
      setPendingBackup(null)
      setBackupStatus({ type: 'err', text: 'Could not read the backup file.' })
    }
    reader.onload = () => {
      let parsed: unknown
      try {
        parsed = JSON.parse(String(reader.result || ''))
      } catch {
        setPendingBackup(null)
        setBackupStatus({ type: 'err', text: 'Could not parse JSON file.' })
        return
      }

      const result = validateWorkspaceBackup(parsed)
      if (!result.ok) {
        setPendingBackup(null)
        setBackupStatus({ type: 'err', text: result.error })
        return
      }

      setPendingBackup(result.payload)
      setBackupStatus(null)
    }
    reader.readAsText(file)
  }

  const colorFields: Array<{
    key: keyof Omit<DraftThemeColors, 'id' | 'name' | 'category'>
    label: string
  }> = [
    { key: 'bgPrimary', label: 'Workspace Background' },
    { key: 'bgSurface', label: 'Sidebar & Topbar' },
    { key: 'bgCard', label: 'Card Surface' },
    { key: 'accent', label: 'Primary Accent' },
    { key: 'textPrimary', label: 'Primary Text' },
    { key: 'textSecondary', label: 'Muted Text' },
    { key: 'borderHex', label: 'Border Color' }
  ]

  return (
    <div className="modal-backdrop theme-modal-backdrop" onClick={onClose}>
      <div className="modal-card theme-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="theme-modal-icon-badge">
              <PaletteIcon size={18} color="var(--accent-primary)" />
            </div>
            <div>
              <h2 className="modal-title">Preferences & Appearance</h2>
              <p className="modal-subtitle">
                Choose or create color themes, customize workspace layout, and set focus defaults
              </p>
            </div>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="theme-tabs-bar">
          <button
            type="button"
            className={`theme-tab-btn ${activeTab === 'themes' ? 'active' : ''}`}
            onClick={() => setActiveTab('themes')}
          >
            Themes ({allThemes.length})
          </button>
          <button
            type="button"
            className={`theme-tab-btn ${activeTab === 'create' ? 'active' : ''}`}
            onClick={() => setActiveTab('create')}
          >
            {draft.id ? 'Edit Custom Theme' : 'Create Theme'}
          </button>
          <button
            type="button"
            className={`theme-tab-btn ${activeTab === 'layout' ? 'active' : ''}`}
            onClick={() => setActiveTab('layout')}
          >
            Layout & Timers
          </button>
          <button
            type="button"
            className={`theme-tab-btn ${activeTab === 'data' ? 'active' : ''}`}
            onClick={() => setActiveTab('data')}
          >
            Data & Backups
          </button>
          <button
            type="button"
            className={`theme-tab-btn ${activeTab === 'sync' ? 'active' : ''}`}
            onClick={() => setActiveTab('sync')}
          >
            Device Sync
          </button>
        </div>

        <div className="theme-customizer-body">
          {activeTab === 'themes' && (
            <>
              {customThemes.length > 0 && (
                <div className="theme-section">
                  <div className="theme-section-row">
                    <div>
                      <span className="theme-group-heading">Your Custom Themes</span>
                      <span className="theme-section-sub">
                        Saved locally and editable anytime
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary theme-new-btn"
                      onClick={() => handleOpenCreateFrom(THEMES.obsidian, false)}
                    >
                      <PlusIcon size={14} />
                      <span>New Theme</span>
                    </button>
                  </div>

                  <div className="theme-visual-cards-grid">
                    {customThemes.map((theme) => {
                      const isSelected = currentTheme === theme.id
                      return (
                        <div
                          key={theme.id}
                          className={`theme-visual-card ${isSelected ? 'active-theme' : ''}`}
                          onClick={() => onSelectTheme(theme.id)}
                        >
                          <div
                            className="theme-mini-viewport"
                            style={{
                              backgroundColor: theme.bgPrimary,
                              borderColor: theme.border
                            }}
                          >
                            <div
                              className="mini-sidebar"
                              style={{
                                backgroundColor: theme.bgSurface,
                                borderRight: `1px solid ${theme.border}`
                              }}
                            >
                              <div className="mini-dot" style={{ backgroundColor: theme.accent }} />
                              <div className="mini-line" style={{ backgroundColor: theme.textSecondary }} />
                              <div className="mini-line" style={{ backgroundColor: theme.textSecondary }} />
                            </div>
                            <div className="mini-main">
                              <div
                                className="mini-card"
                                style={{
                                  backgroundColor: theme.bgCard,
                                  borderColor: theme.border
                                }}
                              >
                                <div className="mini-badge" style={{ backgroundColor: theme.accent }} />
                                <div className="mini-card-text" style={{ backgroundColor: theme.textPrimary }} />
                              </div>
                            </div>
                            {isSelected && (
                              <div
                                className="theme-check-overlay"
                                style={{ backgroundColor: theme.accent }}
                              >
                                <CheckIcon size={12} color={theme.textContrast} />
                              </div>
                            )}
                          </div>

                          <div className="theme-card-footer">
                            <div className="theme-card-top-meta">
                              <span className="theme-title-text">{theme.name}</span>
                              <div
                                className="theme-custom-actions"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  className="theme-mini-link"
                                  onClick={() => handleOpenCreateFrom(theme, true)}
                                  title="Edit theme colors"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="theme-mini-link danger"
                                  onClick={() => onDeleteCustomTheme(theme.id)}
                                  title="Delete theme"
                                >
                                  <TrashIcon size={12} />
                                </button>
                              </div>
                            </div>
                            <div className="theme-color-swatches-row">
                              <span className="theme-color-dot" style={{ backgroundColor: theme.accent }} />
                              <span className="theme-color-dot" style={{ backgroundColor: theme.bgCard }} />
                              <span className="theme-color-dot" style={{ backgroundColor: theme.bgSurface }} />
                              <span className="theme-color-dot" style={{ backgroundColor: theme.bgPrimary }} />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="theme-section">
                <div className="theme-section-row">
                  <div>
                    <span className="theme-group-heading">Built-in Palettes</span>
                    <span className="theme-section-sub">
                      Click to apply, or customize any palette as your own
                    </span>
                  </div>
                  {customThemes.length === 0 && (
                    <button
                      type="button"
                      className="btn-primary theme-new-btn"
                      onClick={() => handleOpenCreateFrom(THEMES.obsidian, false)}
                    >
                      <PlusIcon size={14} />
                      <span>Create Custom Theme</span>
                    </button>
                  )}
                </div>

                <div className="theme-visual-cards-grid">
                  {Object.values(THEMES).map((theme) => {
                    const isSelected = currentTheme === theme.id

                    return (
                      <div
                        key={theme.id}
                        className={`theme-visual-card ${isSelected ? 'active-theme' : ''}`}
                        onClick={() => onSelectTheme(theme.id)}
                      >
                        <div
                          className="theme-mini-viewport"
                          style={{
                            backgroundColor: theme.bgPrimary,
                            borderColor: theme.border
                          }}
                        >
                          <div
                            className="mini-sidebar"
                            style={{
                              backgroundColor: theme.bgSurface,
                              borderRight: `1px solid ${theme.border}`
                            }}
                          >
                            <div className="mini-dot" style={{ backgroundColor: theme.accent }} />
                            <div className="mini-line" style={{ backgroundColor: theme.textSecondary }} />
                            <div className="mini-line" style={{ backgroundColor: theme.textSecondary }} />
                          </div>

                          <div className="mini-main">
                            <div
                              className="mini-card"
                              style={{
                                backgroundColor: theme.bgCard,
                                borderColor: theme.border
                              }}
                            >
                              <div className="mini-badge" style={{ backgroundColor: theme.accent }} />
                              <div className="mini-card-text" style={{ backgroundColor: theme.textPrimary }} />
                            </div>
                          </div>

                          {isSelected && (
                            <div
                              className="theme-check-overlay"
                              style={{ backgroundColor: theme.accent }}
                            >
                              <CheckIcon size={12} color={theme.textContrast} />
                            </div>
                          )}
                        </div>

                        <div className="theme-card-footer">
                          <div className="theme-card-top-meta">
                            <span className="theme-title-text">{theme.name}</span>
                            <button
                              type="button"
                              className="theme-mini-link"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenCreateFrom(theme, false)
                              }}
                              title="Duplicate and customize this theme"
                            >
                              Customize
                            </button>
                          </div>
                          <div className="theme-color-swatches-row">
                            <span className="theme-color-dot" style={{ backgroundColor: theme.accent }} />
                            <span className="theme-color-dot" style={{ backgroundColor: theme.bgCard }} />
                            <span className="theme-color-dot" style={{ backgroundColor: theme.bgSurface }} />
                            <span className="theme-color-dot" style={{ backgroundColor: theme.bgPrimary }} />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </>
          )}

          {activeTab === 'create' && (
            <div className="theme-builder-wrap">
              <div className="theme-builder-top-row">
                <div className="builder-name-field">
                  <label className="builder-label">Theme Name</label>
                  <input
                    type="text"
                    className="builder-text-input"
                    value={draft.name}
                    onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="My Custom Theme"
                    maxLength={40}
                  />
                </div>

                <div className="builder-mode-field">
                  <label className="builder-label">Base Mode</label>
                  <div className="builder-segmented">
                    <button
                      type="button"
                      className={draft.category === 'dark' ? 'active' : ''}
                      onClick={() => handleSwitchDraftMode('dark')}
                    >
                      Dark
                    </button>
                    <button
                      type="button"
                      className={draft.category === 'light' ? 'active' : ''}
                      onClick={() => handleSwitchDraftMode('light')}
                    >
                      Light
                    </button>
                  </div>
                </div>
              </div>

              <div className="theme-builder-split">
                <div className="theme-color-controls-grid">
                  {colorFields.map((field) => (
                    <label key={field.key} className="color-picker-row">
                      <span className="color-picker-label">{field.label}</span>
                      <div className="color-picker-inputs">
                        <input
                          type="color"
                          value={toHex6(draft[field.key], '#3b82f6')}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="color-native-swatch"
                        />
                        <input
                          type="text"
                          value={draft[field.key]}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="color-hex-input"
                          maxLength={9}
                        />
                      </div>
                    </label>
                  ))}
                </div>

                <div className="theme-live-preview-pane">
                  <span className="builder-label">Live Preview</span>
                  <div
                    className="builder-preview-shell"
                    style={{
                      backgroundColor: previewBuilt.bgPrimary,
                      borderColor: previewBuilt.border,
                      color: previewBuilt.textPrimary,
                      flexDirection: layoutSettings.sidebarPosition === 'right' ? 'row-reverse' : 'row'
                    }}
                  >
                    <div
                      className="preview-rail"
                      style={{
                        backgroundColor: previewBuilt.bgSurface,
                        borderRight:
                          layoutSettings.sidebarPosition === 'left'
                            ? `1px solid ${previewBuilt.border}`
                            : 'none',
                        borderLeft:
                          layoutSettings.sidebarPosition === 'right'
                            ? `1px solid ${previewBuilt.border}`
                            : 'none'
                      }}
                    >
                      <div
                        className="preview-nav-pill"
                        style={{
                          backgroundColor: previewBuilt.bgCard,
                          borderColor: previewBuilt.border,
                          color: previewBuilt.textPrimary
                        }}
                      >
                        Overview
                      </div>
                      <div
                        className="preview-nav-muted"
                        style={{ color: previewBuilt.textSecondary }}
                      >
                        Library
                      </div>
                      <div
                        className="preview-nav-muted"
                        style={{ color: previewBuilt.textSecondary }}
                      >
                        Cinema
                      </div>
                    </div>

                    <div className="preview-body">
                      <div
                        className="preview-header"
                        style={{
                          backgroundColor: previewBuilt.bgSurface,
                          borderBottom: `1px solid ${previewBuilt.border}`
                        }}
                      >
                        <span style={{ fontSize: '11px', fontWeight: 600 }}>Switch</span>
                        <span
                          className="preview-cta"
                          style={{
                            backgroundColor: previewBuilt.accent,
                            color: previewBuilt.textContrast
                          }}
                        >
                          Start Focus
                        </span>
                      </div>

                      <div className="preview-content">
                        <div
                          className="preview-card"
                          style={{
                            backgroundColor: previewBuilt.bgCard,
                            borderColor: previewBuilt.border
                          }}
                        >
                          <div style={{ fontSize: '12px', fontWeight: 700 }}>25:00</div>
                          <div style={{ fontSize: '10px', color: previewBuilt.textSecondary }}>
                            Active study block
                          </div>
                        </div>
                        <div
                          className="preview-card"
                          style={{
                            backgroundColor: previewBuilt.bgCard,
                            borderColor: previewBuilt.border
                          }}
                        >
                          <div
                            style={{
                              height: '5px',
                              width: '72%',
                              borderRadius: '3px',
                              backgroundColor: previewBuilt.accent
                            }}
                          />
                          <div style={{ fontSize: '10px', color: previewBuilt.textSecondary }}>
                            Goal progress
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="theme-builder-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setActiveTab('themes')}
                >
                  Cancel
                </button>
                <button type="button" className="btn-primary" onClick={handleSaveTheme}>
                  Save & Apply Theme
                </button>
              </div>
            </div>
          )}

          {activeTab === 'layout' && (
            <div className="theme-preferences-section">
              <div className="theme-section-row">
                <div>
                  <span className="theme-group-heading">Workspace Layout</span>
                  <span className="theme-section-sub">
                    Adjust sidebar side, density, rounded corners, and workspace width
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-secondary theme-new-btn"
                  onClick={() => onChangeLayoutSettings(DEFAULT_LAYOUT_SETTINGS)}
                >
                  <RefreshIcon size={13} />
                  <span>Reset Layout</span>
                </button>
              </div>

              <div className="layout-options-grid">
                <div className="layout-option-card">
                  <span className="layout-opt-label">Sidebar Position</span>
                  <div className="layout-opt-pills">
                    {(['left', 'right'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        className={layoutSettings.sidebarPosition === pos ? 'active' : ''}
                        onClick={() => updateLayout('sidebarPosition', pos)}
                      >
                        {pos === 'left' ? 'Left' : 'Right'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="layout-option-card">
                  <span className="layout-opt-label">Sidebar Mode</span>
                  <div className="layout-opt-pills">
                    {(['full', 'compact'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={layoutSettings.sidebarStyle === st ? 'active' : ''}
                        onClick={() => updateLayout('sidebarStyle', st)}
                      >
                        {st === 'full' ? 'Labels' : 'Icons Only'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="layout-option-card">
                  <span className="layout-opt-label">Workspace Width</span>
                  <div className="layout-opt-pills">
                    {(['standard', 'wide', 'full'] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        className={layoutSettings.centerContentWidth === w ? 'active' : ''}
                        onClick={() => updateLayout('centerContentWidth', w)}
                      >
                        {w === 'standard' ? 'Standard' : w === 'wide' ? 'Wide' : 'Full'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="layout-option-card">
                  <span className="layout-opt-label">Spacing Density</span>
                  <div className="layout-opt-pills">
                    {(['comfortable', 'compact'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={layoutSettings.density === d ? 'active' : ''}
                        onClick={() => updateLayout('density', d)}
                      >
                        {d === 'comfortable' ? 'Comfortable' : 'Compact'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="layout-option-card">
                  <span className="layout-opt-label">Corner Radius</span>
                  <div className="layout-opt-pills">
                    {(['sharp', 'balanced', 'rounded'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        className={layoutSettings.cornerStyle === r ? 'active' : ''}
                        onClick={() => updateLayout('cornerStyle', r)}
                      >
                        {r === 'sharp' ? 'Sharp' : r === 'balanced' ? 'Balanced' : 'Soft'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="layout-option-card">
                  <span className="layout-opt-label">Text Scale</span>
                  <div className="layout-opt-pills">
                    {(['sm', 'md', 'lg'] as const).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        className={layoutSettings.fontScale === sc ? 'active' : ''}
                        onClick={() => updateLayout('fontScale', sc)}
                      >
                        {sc === 'sm' ? 'Small' : sc === 'md' ? 'Default' : 'Large'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="layout-option-card">
                  <span className="layout-opt-label">Bottom Audio Bar</span>
                  <div className="layout-opt-pills">
                    <button
                      type="button"
                      className={layoutSettings.showBottomPlayer ? 'active' : ''}
                      onClick={() => updateLayout('showBottomPlayer', true)}
                    >
                      Visible
                    </button>
                    <button
                      type="button"
                      className={!layoutSettings.showBottomPlayer ? 'active' : ''}
                      onClick={() => updateLayout('showBottomPlayer', false)}
                    >
                      Hidden
                    </button>
                  </div>
                </div>
              </div>

              <div className="theme-pref-card">
                <div className="pref-meta-row">
                  <div>
                    <span className="theme-pref-title">Default Pomodoro Duration</span>
                    <span className="theme-pref-desc">Starting duration for Pomodoro timers</span>
                  </div>
                  <span className="pref-time-active-badge">{focusMinutes} mins</span>
                </div>

                <div className="default-pomodoro-pills-row">
                  {[15, 20, 25, 30, 45, 50, 60, 90].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className={`pomo-default-pill ${focusMinutes === mins ? 'active' : ''}`}
                      onClick={() => onChangeFocusMinutes(mins)}
                    >
                      <span>{mins}m</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="theme-pref-card">
                <div className="pref-meta-row">
                  <div>
                    <span className="theme-pref-title">Daily Study Goal</span>
                    <span className="theme-pref-desc">Target study hours per day</span>
                  </div>
                  <span className="pref-time-active-badge">{dailyGoalHours} hrs / day</span>
                </div>

                <div className="theme-goal-slider-wrap">
                  <input
                    type="range"
                    min="1"
                    max="16"
                    step="0.5"
                    value={dailyGoalHours}
                    onChange={(e) => onChangeDailyGoalHours(parseFloat(e.target.value))}
                    className="sound-range-input"
                  />
                  <div className="goal-ticks-row">
                    <span>1h</span>
                    <span>4h</span>
                    <span>8h</span>
                    <span>12h</span>
                    <span>16h</span>
                  </div>
                </div>
              </div>

              {onChangeTimerPreferences && (
                <div className="theme-pref-card">
                  <div className="pref-meta-row">
                    <div>
                      <span className="theme-pref-title">Break Durations & Automation</span>
                      <span className="theme-pref-desc">
                        Configure short/long breaks, auto-advance behavior, and desktop alerts
                      </span>
                    </div>
                  </div>

                  <div className="layout-options-grid" style={{ marginTop: '12px' }}>
                    <div className="layout-option-card">
                      <span className="layout-opt-label">Short Break</span>
                      <div className="layout-opt-pills">
                        {[3, 5, 10, 15].map((m) => (
                          <button
                            key={m}
                            type="button"
                            className={timerPreferences.shortBreakMinutes === m ? 'active' : ''}
                            onClick={() => updateTimerPref('shortBreakMinutes', m)}
                          >
                            {m}m
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="layout-option-card">
                      <span className="layout-opt-label">Long Break</span>
                      <div className="layout-opt-pills">
                        {[10, 15, 20, 30].map((m) => (
                          <button
                            key={m}
                            type="button"
                            className={timerPreferences.longBreakMinutes === m ? 'active' : ''}
                            onClick={() => updateTimerPref('longBreakMinutes', m)}
                          >
                            {m}m
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="layout-option-card">
                      <span className="layout-opt-label">Auto-Start Breaks</span>
                      <div className="layout-opt-pills">
                        <button
                          type="button"
                          className={timerPreferences.autoStartBreaks ? 'active' : ''}
                          onClick={() => updateTimerPref('autoStartBreaks', true)}
                        >
                          Auto
                        </button>
                        <button
                          type="button"
                          className={!timerPreferences.autoStartBreaks ? 'active' : ''}
                          onClick={() => updateTimerPref('autoStartBreaks', false)}
                        >
                          Wait for Me
                        </button>
                      </div>
                    </div>

                    <div className="layout-option-card">
                      <span className="layout-opt-label">Auto-Start Next Focus</span>
                      <div className="layout-opt-pills">
                        <button
                          type="button"
                          className={timerPreferences.autoStartNextFocus ? 'active' : ''}
                          onClick={() => updateTimerPref('autoStartNextFocus', true)}
                        >
                          Auto
                        </button>
                        <button
                          type="button"
                          className={!timerPreferences.autoStartNextFocus ? 'active' : ''}
                          onClick={() => updateTimerPref('autoStartNextFocus', false)}
                        >
                          Wait for Me
                        </button>
                      </div>
                    </div>

                    <div className="layout-option-card">
                      <span className="layout-opt-label">Desktop Notifications</span>
                      <div className="layout-opt-pills">
                        <button
                          type="button"
                          className={timerPreferences.enableDesktopNotifications ? 'active' : ''}
                          onClick={() => updateTimerPref('enableDesktopNotifications', true)}
                        >
                          Enabled
                        </button>
                        <button
                          type="button"
                          className={!timerPreferences.enableDesktopNotifications ? 'active' : ''}
                          onClick={() => updateTimerPref('enableDesktopNotifications', false)}
                        >
                          Muted
                        </button>
                      </div>
                    </div>

                    <div className="layout-option-card">
                      <span className="layout-opt-label">Strict Focus Stakes</span>
                      <div className="layout-opt-pills">
                        <button
                          type="button"
                          className={timerPreferences.strictFocusMode ? 'active' : ''}
                          onClick={() => updateTimerPref('strictFocusMode', true)}
                        >
                          Strict
                        </button>
                        <button
                          type="button"
                          className={!timerPreferences.strictFocusMode ? 'active' : ''}
                          onClick={() => updateTimerPref('strictFocusMode', false)}
                        >
                          Casual
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {onChangeStreakSettings && (
                <div className="theme-pref-card">
                  <div className="pref-meta-row">
                    <div>
                      <span className="theme-pref-title">Streak Protection &amp; Rest Days</span>
                      <span className="theme-pref-desc">
                        Scheduled rest days preserve your streak; earn +1 Streak Shield every 7 study days
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '12px' }}>
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dayLabel, dayIdx) => {
                      const isRest = (streakSettings.restDays || []).includes(dayIdx)
                      return (
                        <button
                          key={dayLabel}
                          type="button"
                          className={`pomo-default-pill ${isRest ? 'active' : ''}`}
                          onClick={() => {
                            const cur = streakSettings.restDays || []
                            const next = isRest
                              ? cur.filter((d) => d !== dayIdx)
                              : [...cur, dayIdx].sort((a, b) => a - b)
                            onChangeStreakSettings({ ...streakSettings, restDays: next })
                          }}
                        >
                          <span>{dayLabel}</span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="pref-meta-row" style={{ marginTop: '14px' }}>
                    <span className="layout-opt-label">Weekly Focus Goal (hours)</span>
                    <select
                      value={streakSettings.weeklyGoalHours ?? ''}
                      onChange={(e) =>
                        onChangeStreakSettings({
                          ...streakSettings,
                          weeklyGoalHours: e.target.value ? Number(e.target.value) : undefined
                        })
                      }
                      className="builder-text-input"
                      style={{ width: 'auto', height: '30px', fontSize: '12px' }}
                    >
                      <option value="">Auto (from Daily Goal)</option>
                      {[5, 10, 15, 20, 25, 30, 40, 50].map((h) => (
                        <option key={h} value={h}>
                          {h} hrs / week
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {(onSaveUserProfile || onChangeSwitchPersonaConfig) && (
                <div className="theme-pref-card">
                  <div className="pref-meta-row">
                    <div>
                      <span className="theme-pref-title">Persona &amp; The Switch Rules</span>
                      <span className="theme-pref-desc">
                        Edit your Human/Hollow names and customize what Hollow Mode activates
                      </span>
                    </div>
                  </div>

                  {onSaveUserProfile && (
                    <div className="layout-options-grid" style={{ marginTop: '12px' }}>
                      <div className="layout-option-card">
                        <span className="layout-opt-label">Human Name</span>
                        <input
                          type="text"
                          className="builder-text-input"
                          value={humanNameEdit}
                          onChange={(e) => {
                            setHumanNameEdit(e.target.value)
                            setProfileSavedMsg(false)
                          }}
                          placeholder="Human name"
                        />
                      </div>
                      <div className="layout-option-card">
                        <span className="layout-opt-label">Hollow Name</span>
                        <input
                          type="text"
                          className="builder-text-input"
                          value={hollowNameEdit}
                          onChange={(e) => {
                            setHollowNameEdit(e.target.value)
                            setProfileSavedMsg(false)
                          }}
                          placeholder="Hollow name"
                        />
                      </div>
                      <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '6px 14px', fontSize: '12px' }}
                          disabled={!humanNameEdit.trim() || !hollowNameEdit.trim()}
                          onClick={() => {
                            onSaveUserProfile({
                              humanName: humanNameEdit.trim(),
                              hollowName: hollowNameEdit.trim()
                            })
                            setProfileSavedMsg(true)
                          }}
                        >
                          Save Persona Names
                        </button>
                        {profileSavedMsg && (
                          <span style={{ fontSize: '12px', color: '#6ee7b7' }}>Saved!</span>
                        )}
                      </div>
                    </div>
                  )}

                  {onChangeSwitchPersonaConfig && (
                    <div className="layout-options-grid" style={{ marginTop: '12px' }}>
                      <div className="layout-option-card">
                        <span className="layout-opt-label">Hollow Theme Override</span>
                        <select
                          className="builder-text-input"
                          value={switchPersonaConfig.hollowThemeId}
                          onChange={(e) =>
                            onChangeSwitchPersonaConfig({
                              ...switchPersonaConfig,
                              hollowThemeId: e.target.value
                            })
                          }
                        >
                          <option value="">Keep Current Theme</option>
                          {allThemes.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="layout-option-card">
                        <span className="layout-opt-label">Hollow Sprint Duration</span>
                        <select
                          className="builder-text-input"
                          value={switchPersonaConfig.hollowFocusMinutes ?? ''}
                          onChange={(e) =>
                            onChangeSwitchPersonaConfig({
                              ...switchPersonaConfig,
                              hollowFocusMinutes: e.target.value ? Number(e.target.value) : null
                            })
                          }
                        >
                          <option value="">Keep Current Duration</option>
                          {[25, 45, 50, 60, 90].map((m) => (
                            <option key={m} value={m}>
                              {m} minutes
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="layout-option-card">
                        <span className="layout-opt-label">Hollow EQ Preset</span>
                        <select
                          className="builder-text-input"
                          value={switchPersonaConfig.hollowEqPreset}
                          onChange={(e) =>
                            onChangeSwitchPersonaConfig({
                              ...switchPersonaConfig,
                              hollowEqPreset: e.target.value
                            })
                          }
                        >
                          <option value="">Keep Current EQ</option>
                          {EQ_PRESETS.map((p) => (
                            <option key={p.name} value={p.name}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="layout-option-card">
                        <span className="layout-opt-label">Auto-Open Cinema in Hollow</span>
                        <div className="layout-opt-pills">
                          <button
                            type="button"
                            className={switchPersonaConfig.hollowOpenCinema ? 'active' : ''}
                            onClick={() =>
                              onChangeSwitchPersonaConfig({
                                ...switchPersonaConfig,
                                hollowOpenCinema: true
                              })
                            }
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            className={!switchPersonaConfig.hollowOpenCinema ? 'active' : ''}
                            onClick={() =>
                              onChangeSwitchPersonaConfig({
                                ...switchPersonaConfig,
                                hollowOpenCinema: false
                              })
                            }
                          >
                            Stay in Tab
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'data' && (
            <div className="theme-preferences-section">
              <div className="theme-section-row">
                <div>
                  <span className="theme-group-heading">Workspace Backup & Restore</span>
                  <span className="theme-section-sub">
                    Export all sessions, forest trees, tasks, goals, mind maps, and themes as JSON
                  </span>
                </div>
              </div>

              {dataSummary && (
                <div className="theme-pref-card">
                  <div className="pref-meta-row">
                    <span className="theme-pref-title">Current Local Workspace</span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '10px',
                      marginTop: '10px',
                      fontSize: '12px',
                      color: 'var(--text-muted)'
                    }}
                  >
                    <span className="pref-time-active-badge">{dataSummary.sessions} sessions</span>
                    <span className="pref-time-active-badge">{dataSummary.trees} trees</span>
                    <span className="pref-time-active-badge">{dataSummary.tasks} tasks</span>
                    <span className="pref-time-active-badge">{dataSummary.goals} goals</span>
                    <span className="pref-time-active-badge">{dataSummary.mindMaps} mind maps</span>
                    <span className="pref-time-active-badge">{dataSummary.notes} notes</span>
                  </div>
                </div>
              )}

              <div className="layout-options-grid">
                <div className="layout-option-card">
                  <span className="layout-opt-label">Export Full Backup (.json)</span>
                  <span className="theme-section-sub" style={{ marginBottom: '6px' }}>
                    Save a portable snapshot of your entire Switch workspace.
                  </span>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      if (onExportBackup) void onExportBackup()
                    }}
                  >
                    <DownloadIcon size={14} />
                    <span>Export Backup JSON</span>
                  </button>
                </div>

                <div className="layout-option-card">
                  <span className="layout-opt-label">Import / Restore Backup</span>
                  <span className="theme-section-sub" style={{ marginBottom: '6px' }}>
                    Load a previously exported Switch `.json` backup to merge or restore.
                  </span>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={handleSelectBackupFile}
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => backupInputRef.current?.click()}
                  >
                    <UploadIcon size={14} />
                    <span>Choose Backup File</span>
                  </button>
                </div>
              </div>

              {backupStatus && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    background:
                      backupStatus.type === 'err'
                        ? 'rgba(239, 68, 68, 0.12)'
                        : 'rgba(16, 185, 129, 0.12)',
                    border:
                      backupStatus.type === 'err'
                        ? '1px solid rgba(239, 68, 68, 0.35)'
                        : '1px solid rgba(16, 185, 129, 0.35)',
                    color: backupStatus.type === 'err' ? '#fca5a5' : '#6ee7b7'
                  }}
                >
                  {backupStatus.text}
                </div>
              )}

              {pendingBackup && (
                <div className="theme-pref-card" style={{ borderColor: 'var(--accent-primary)' }}>
                  <div className="pref-meta-row">
                    <div>
                      <span className="theme-pref-title">Backup Preview Ready</span>
                      <span className="theme-section-sub">
                        Exported{' '}
                        {pendingBackup.exportedAt
                          ? new Date(pendingBackup.exportedAt).toLocaleString()
                          : 'Unknown date'}
                      </span>
                    </div>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px',
                      marginTop: '10px',
                      fontSize: '12px'
                    }}
                  >
                    <span className="pref-time-active-badge">
                      {pendingBackup.data.sessions?.length || 0} sessions
                    </span>
                    <span className="pref-time-active-badge">
                      {pendingBackup.data.plantedTrees?.length || 0} trees
                    </span>
                    <span className="pref-time-active-badge">
                      {pendingBackup.data.tasks?.length || 0} tasks
                    </span>
                    <span className="pref-time-active-badge">
                      {pendingBackup.data.goals?.length || 0} goals
                    </span>
                    <span className="pref-time-active-badge">
                      {pendingBackup.data.mindMaps?.length || 0} mind maps
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px',
                      marginTop: '14px'
                    }}
                  >
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        if (onImportBackup) {
                          onImportBackup(pendingBackup, 'merge')
                          setPendingBackup(null)
                          setBackupStatus({
                            type: 'ok',
                            text: 'Backup merged into your workspace.'
                          })
                        }
                      }}
                    >
                      <CheckIcon size={14} />
                      <span>Merge with Current</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        if (onImportBackup) {
                          onImportBackup(pendingBackup, 'replace')
                          setPendingBackup(null)
                          setBackupStatus({
                            type: 'ok',
                            text: 'Workspace restored from backup.'
                          })
                        }
                      }}
                    >
                      <span>Replace Current Data</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setPendingBackup(null)}
                    >
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {activeTab === 'sync' &&
            onSyncNow &&
            onPairWithServer &&
            onAuthenticateAccount &&
            onDisconnectSync && (
              <SyncSettingsPanel
                onSyncNow={onSyncNow}
                onPairWithServer={onPairWithServer}
                onAuthenticateAccount={onAuthenticateAccount}
                onDisconnectSync={onDisconnectSync}
              />
            )}
        </div>
      </div>
    </div>
  )
}
