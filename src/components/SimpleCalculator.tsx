import { useCallback, useEffect, useState } from 'react'

type Operator = '+' | '-' | '*' | '/'

type CalcKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | '.' | '+' | '-' | '*' | '/' | '=' | 'ac' | 'back' | 'sign' | 'percent'

interface CalcState {
  entry: string
  stored: number | null
  operator: Operator | null
  waiting: boolean
  trail: string
  error: boolean
}

const initialState: CalcState = {
  entry: '0',
  stored: null,
  operator: null,
  waiting: true,
  trail: '',
  error: false
}

const MAX_DIGITS = 12

const OPERATOR_LABELS: Record<Operator, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷'
}

function toEntry(value: number): string {
  return String(Number(value.toPrecision(12)))
}

function parseEntry(entry: string): number {
  const value = Number(entry)
  return Number.isFinite(value) ? value : 0
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return 'Error'
  const abs = Math.abs(value)
  if (abs !== 0 && (abs >= 1e12 || abs < 1e-9)) {
    return value.toExponential(6).replace(/(\.\d*?)0+e/, '$1e').replace(/\.e/, 'e')
  }
  const text = toEntry(value)
  if (text.includes('e')) return text
  const negative = text.startsWith('-')
  const [integer, decimal] = text.replace('-', '').split('.')
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${negative ? '-' : ''}${grouped}${decimal !== undefined ? `.${decimal}` : ''}`
}

function formatEntry(entry: string): string {
  if (entry === 'Error' || entry.includes('e')) return entry
  const negative = entry.startsWith('-')
  const [integer, decimal] = entry.replace('-', '').split('.')
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${negative ? '-' : ''}${grouped}${decimal !== undefined ? `.${decimal}` : ''}`
}

function apply(left: number, right: number, operator: Operator): number {
  switch (operator) {
    case '+':
      return left + right
    case '-':
      return left - right
    case '*':
      return left * right
    case '/':
      return left / right
  }
}

function reduce(state: CalcState, key: CalcKey): CalcState {
  if (key === 'ac') return initialState

  if (state.error) {
    if (/^\d$/.test(key)) return { ...initialState, entry: key, waiting: false }
    return initialState
  }

  if (/^\d$/.test(key)) {
    if (state.waiting) {
      return {
        ...state,
        entry: key,
        waiting: false,
        trail: state.operator ? state.trail : ''
      }
    }
    const digits = state.entry.replace('-', '').replace('.', '')
    if (digits.length >= MAX_DIGITS) return state
    const entry =
      state.entry === '0'
        ? key
        : state.entry === '-0'
          ? `-${key}`
          : `${state.entry}${key}`
    return { ...state, entry }
  }

  if (key === '.') {
    if (state.waiting) {
      return {
        ...state,
        entry: '0.',
        waiting: false,
        trail: state.operator ? state.trail : ''
      }
    }
    return state.entry.includes('.') ? state : { ...state, entry: `${state.entry}.` }
  }

  if (key === '+' || key === '-' || key === '*' || key === '/') {
    const value = parseEntry(state.entry)

    if (state.operator && state.stored !== null && !state.waiting) {
      const result = apply(state.stored, value, state.operator)
      if (!Number.isFinite(result)) {
        return { ...initialState, entry: 'Error', error: true, trail: 'Cannot divide by zero' }
      }
      return {
        entry: toEntry(result),
        stored: result,
        operator: key,
        waiting: true,
        trail: `${formatNumber(result)} ${OPERATOR_LABELS[key]}`,
        error: false
      }
    }

    if (state.operator && state.stored !== null) {
      return {
        ...state,
        operator: key,
        trail: `${formatNumber(state.stored)} ${OPERATOR_LABELS[key]}`
      }
    }

    return {
      ...state,
      stored: value,
      operator: key,
      waiting: true,
      trail: `${formatNumber(value)} ${OPERATOR_LABELS[key]}`
    }
  }

  if (key === '=') {
    if (!state.operator || state.stored === null) return state
    const value = state.waiting ? state.stored : parseEntry(state.entry)
    const result = apply(state.stored, value, state.operator)
    const trail = `${formatNumber(state.stored)} ${OPERATOR_LABELS[state.operator]} ${formatNumber(value)} =`
    if (!Number.isFinite(result)) {
      return { ...initialState, entry: 'Error', error: true, trail: 'Cannot divide by zero' }
    }
    return {
      entry: toEntry(result),
      stored: null,
      operator: null,
      waiting: true,
      trail,
      error: false
    }
  }

  if (key === 'percent') {
    return {
      ...state,
      entry: toEntry(parseEntry(state.entry) / 100),
      waiting: false,
      trail: state.operator ? state.trail : ''
    }
  }

  if (key === 'sign') {
    if (state.entry === '0') return state
    return {
      ...state,
      entry: state.entry.startsWith('-') ? state.entry.slice(1) : `-${state.entry}`,
      waiting: false,
      trail: state.operator ? state.trail : ''
    }
  }

  if (key === 'back') {
    if (state.waiting) return state
    const next = state.entry.length > 1 ? state.entry.slice(0, -1) : '0'
    return { ...state, entry: next === '-' ? '0' : next }
  }

  return state
}

interface KeySpec {
  key: CalcKey
  label: string
  tone?: 'op' | 'util' | 'equals'
}

const KEYS: KeySpec[] = [
  { key: 'ac', label: 'AC', tone: 'util' },
  { key: 'sign', label: '±', tone: 'util' },
  { key: 'percent', label: '%', tone: 'util' },
  { key: '/', label: '÷', tone: 'op' },
  { key: '7', label: '7' },
  { key: '8', label: '8' },
  { key: '9', label: '9' },
  { key: '*', label: '×', tone: 'op' },
  { key: '4', label: '4' },
  { key: '5', label: '5' },
  { key: '6', label: '6' },
  { key: '-', label: '−', tone: 'op' },
  { key: '1', label: '1' },
  { key: '2', label: '2' },
  { key: '3', label: '3' },
  { key: '+', label: '+', tone: 'op' },
  { key: '0', label: '0' },
  { key: '.', label: '.' },
  { key: 'back', label: '⌫', tone: 'util' },
  { key: '=', label: '=', tone: 'equals' }
]

export function SimpleCalculator() {
  const [state, setState] = useState<CalcState>(initialState)

  const press = useCallback((key: CalcKey) => {
    setState((previous) => reduce(previous, key))
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      const keyMap: Record<string, CalcKey> = {
        Enter: '=',
        '=': '=',
        Escape: 'ac',
        Delete: 'ac',
        Backspace: 'back',
        '+': '+',
        '-': '-',
        '*': '*',
        x: '*',
        X: '*',
        '/': '/',
        '.': '.',
        ',': '.',
        '%': 'percent',
        c: 'ac',
        C: 'ac'
      }

      const mapped = keyMap[event.key] || (/^\d$/.test(event.key) ? (event.key as CalcKey) : null)
      if (!mapped) return
      event.preventDefault()
      press(mapped)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [press])

  const ariaLabels: Partial<Record<CalcKey, string>> = {
    ac: 'Clear',
    back: 'Backspace',
    sign: 'Change sign',
    percent: 'Percent',
    '/': 'Divide',
    '*': 'Multiply',
    '-': 'Subtract',
    '+': 'Add',
    '=': 'Equals',
    '.': 'Decimal point'
  }

  return (
    <div className="simple-calc-shell">
      <div className="simple-calc-card">
        <div className="simple-calc-head">
          <h2>Calculator</h2>
          <p>Basic arithmetic. The keyboard works too.</p>
        </div>

        <div className="simple-calc-screen" aria-live="polite">
          <div className="simple-calc-trail">{state.trail || '\u00a0'}</div>
          <div className="simple-calc-entry">{formatEntry(state.entry)}</div>
        </div>

        <div className="simple-calc-pad">
          {KEYS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`simple-calc-key${item.tone ? ` ${item.tone}` : ''}`}
              onClick={() => press(item.key)}
              aria-label={ariaLabels[item.key] || item.label}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
