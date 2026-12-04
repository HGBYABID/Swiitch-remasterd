import { useState } from 'react'
import { SparklesIcon, FlameIcon, ArrowUpRightIcon } from './Icons'

interface OnboardingModalProps {
  isOpen: boolean
  onComplete: (humanName: string, hollowName: string, dailyGoalHours?: number) => void
}

export function OnboardingModal({ isOpen, onComplete }: OnboardingModalProps) {
  const [humanName, setHumanName] = useState('')
  const [hollowName, setHollowName] = useState('')
  const [dailyGoal, setDailyGoal] = useState<number>(3)
  const [error, setError] = useState('')

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedHuman = humanName.trim()
    const trimmedHollow = hollowName.trim()

    if (!trimmedHuman) {
      setError('Please enter your Human study name (or pick a preset)')
      return
    }
    if (!trimmedHollow) {
      setError('Please enter your Hollow persona name (or pick a preset)')
      return
    }

    onComplete(trimmedHuman, trimmedHollow, dailyGoal)
  }

  return (
    <div className="modal-backdrop onboarding-backdrop">
      <div className="modal-card onboarding-card">
        <div className="onboarding-brand-badge">
          <SparklesIcon size={18} color="var(--accent-primary)" />
          <span>SWITCH SETUP</span>
        </div>

        <h2 className="onboarding-title">Set Up Your Profiles</h2>
        <p className="onboarding-subtitle">
          Switch supports two focus personas: calm daily study (<strong>Human</strong>) and high-intensity lock-in (<strong>Hollow</strong>).
        </p>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '5px 10px', fontSize: '11px' }}
            onClick={() => {
              setHumanName('Scholar')
              setHollowName('Deep Focus')
              setError('')
            }}
          >
            Preset: Scholar / Deep Focus
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '5px 10px', fontSize: '11px' }}
            onClick={() => {
              setHumanName('Ichigo')
              setHollowName('Zangetsu')
              setError('')
            }}
          >
            Preset: Ichigo / Zangetsu
          </button>
        </div>

        <form onSubmit={handleSubmit} className="onboarding-form">
          <div className="input-field-group">
            <label className="field-label">
              <span className="label-icon-dot human-dot" />
              <span>Human Name</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Abid"
              value={humanName}
              onChange={(e) => {
                setHumanName(e.target.value)
                if (error) setError('')
              }}
              className="onboarding-input"
              autoFocus
            />
            <span className="field-hint">Used during regular study sessions.</span>
          </div>

          <div className="input-field-group">
            <label className="field-label">
              <FlameIcon size={14} color="#ff1a40" />
              <span>Hollow Name</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Zangetsu / Hyperfocus"
              value={hollowName}
              onChange={(e) => {
                setHollowName(e.target.value)
                if (error) setError('')
              }}
              className="onboarding-input hollow-input"
            />
            <span className="field-hint">Activated when you flip the Switch for intense sprints.</span>
          </div>

          <div className="input-field-group">
            <label className="field-label">
              <span>Daily Focus Target ({dailyGoal}h / day)</span>
            </label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[1, 2, 3, 4, 6, 8].map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  className={dailyGoal === hrs ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '5px 10px', fontSize: '12px' }}
                  onClick={() => setDailyGoal(hrs)}
                >
                  {hrs}h
                </button>
              ))}
            </div>
          </div>

          {error && <p className="onboarding-error-msg">{error}</p>}

          <button type="submit" className="onboarding-submit-btn">
            <span>Open Workspace</span>
            <ArrowUpRightIcon size={16} />
          </button>
        </form>
      </div>
    </div>
  )
}
