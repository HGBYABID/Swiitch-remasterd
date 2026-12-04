import React, { useState, useEffect, useRef } from 'react'
import {
  MathEvaluator,
  AngleMode,
  CASIO_CONSTANTS,
  toFraction,
  primeFactorization,
  solveQuadratic,
  solveCubic,
  solveLinear2x2,
  solveLinear3x3,
  matrixDeterminant,
  matrixInverse,
  matrixTranspose,
  matrixMultiply,
  vectorDot,
  vectorCross,
  vectorMagnitude,
  vectorAngle
} from '../utils/mathEvaluator'
import {
  PlayIcon,
  PauseIcon,
  RefreshIcon,
  TrashIcon,
  EyeIcon,
  EyeOffIcon,
  CloseIcon,
  HistoryIcon,
  CubeIcon,
  DownloadIcon,
  CheckIcon,
  PlusIcon
} from './Icons'

export type CasioMode =
  'COMP' | 'CMPLX' | 'BASE-N' | 'MATRIX' | 'VECTOR' | 'EQUA' | 'TABLE' | 'CONST'
export type DisplayFormat = 'NORM' | 'SCI' | 'ENG'

export interface HistoryItem {
  id: string
  expr: string
  result: string
  timestamp: number
  mode: CasioMode
}

export interface FunctionCurve {
  id: string
  expr: string
  color: string
  visible: boolean
  name: string
}

const STORAGE_KEY_HISTORY = 'switch_casio_history_log_v3'
const STORAGE_KEY_SIM_VIS = 'switch_calc_simulations_visible'

export const ScientificCalculator: React.FC<{ isHollow?: boolean }> = React.memo(
  function ScientificCalculator({ isHollow = false }) {
    // ==========================================
    // 1. Core Calculator State (Zero fake/default numbers)
    // ==========================================
    const [formula, setFormula] = useState<string>('')
    const [liveResult, setLiveResult] = useState<string>('')
    const [exactFraction, setExactFraction] = useState<string | null>(null)
    const [showExact, setShowExact] = useState<boolean>(false)
    const [angleMode, setAngleMode] = useState<AngleMode>('deg')
    const [activeMode, setActiveMode] = useState<CasioMode>('COMP')
    const [displayFormat, setDisplayFormat] = useState<DisplayFormat>('NORM')
    const [lastAnswer, setLastAnswer] = useState<number>(0)
    const [isShift, setIsShift] = useState<boolean>(false)
    const [isAlpha, setIsAlpha] = useState<boolean>(false)
    const [memoryVal, setMemoryVal] = useState<number>(0)
    const [hasMemory, setHasMemory] = useState<boolean>(false)
    const [isModeMenuOpen, setIsModeMenuOpen] = useState<boolean>(false)

    // Variables storage (Casio A, B, C, D, E, F, X, Y, M)
    const [calcVars, setCalcVars] = useState<Record<string, number>>({
      a: 0,
      b: 0,
      c: 0,
      d: 0,
      e: 0,
      f: 0,
      x: 0,
      y: 0,
      m: 0
    })

    // ==========================================
    // 2. Calculation History State (Strictly persistent & empty by default)
    // ==========================================
    const [history, setHistory] = useState<HistoryItem[]>(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_HISTORY)
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed)) return parsed
        }
      } catch (err) {
        console.error('Failed to load history:', err)
      }
      return [] // Strictly empty by default! Never fake numbers
    })
    const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false)
    const [historySearch, setHistorySearch] = useState<string>('')
    const [copiedId, setCopiedId] = useState<string | null>(null)

    // Save history immediately whenever it changes
    useEffect(() => {
      try {
        localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(history))
      } catch (err) {
        console.error('Failed to save history log:', err)
      }
    }, [history])

    // Keyboard shortcut for Escape key to close modals
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsHistoryOpen(false)
          setIsModeMenuOpen(false)
        }
      }
      window.addEventListener('keydown', handleKeyDown)
      return () => window.removeEventListener('keydown', handleKeyDown)
    }, [])

    // ==========================================
    // 3. Simulations Toggle & Configuration
    // ==========================================
    const [showSimulations, setShowSimulations] = useState<boolean>(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_SIM_VIS)
        return saved !== null ? saved === 'true' : true
      } catch {
        return true
      }
    })

    const toggleSimulations = () => {
      setShowSimulations((prev) => {
        const next = !prev
        try {
          localStorage.setItem(STORAGE_KEY_SIM_VIS, String(next))
        } catch {
          // ignore
        }
        return next
      })
    }

    const [simTab, setSimTab] = useState<'3d' | '2d-wave' | '2d-graph'>('3d')

    // ==========================================
    // 4. Live Evaluation Logic (Clean & Real-time)
    // ==========================================
    useEffect(() => {
      if (!formula.trim()) {
        setLiveResult('')
        setExactFraction(null)
        return
      }
      try {
        const val = MathEvaluator.evaluate(formula, { angleMode, vars: calcVars })
        if (isNaN(val)) {
          setLiveResult('Undefined')
          setExactFraction(null)
        } else if (!isFinite(val)) {
          setLiveResult(val > 0 ? 'Infinity' : '-Infinity')
          setExactFraction(null)
        } else {
          // Exact fraction check
          const frac = toFraction(val)
          setExactFraction(frac && frac.den > 1 ? frac.str : null)

          if (displayFormat === 'SCI') {
            setLiveResult(val.toExponential(6))
          } else if (displayFormat === 'ENG') {
            const exp = Math.floor(Math.log10(Math.abs(val || 1)) / 3) * 3
            const mantissa = val / Math.pow(10, exp)
            setLiveResult(`${parseFloat(mantissa.toFixed(4))}×10^${exp}`)
          } else {
            const rounded = Math.abs(val) < 1e-12 ? 0 : parseFloat(val.toFixed(8))
            setLiveResult(String(rounded))
          }
        }
      } catch {
        setLiveResult('Syntax Error')
        setExactFraction(null)
      }
    }, [formula, angleMode, displayFormat, calcVars])

    // ==========================================
    // 5. Button Press Handlers
    // ==========================================
    const handleAppend = (text: string) => {
      setFormula((prev) => prev + text)
    }

    const handleClear = () => {
      setFormula('')
      setLiveResult('')
      setExactFraction(null)
      setShowExact(false)
    }

    const handleDelete = () => {
      setFormula((prev) => prev.slice(0, -1))
    }

    const handleEvaluate = () => {
      if (!formula.trim()) return
      try {
        const val = MathEvaluator.evaluate(formula, { angleMode, vars: calcVars })
        if (isNaN(val)) {
          setLiveResult('Math Error')
          return
        }
        const formatted =
          displayFormat === 'SCI' ? val.toExponential(6) : String(parseFloat(val.toFixed(8)))

        setLastAnswer(val)
        setFormula(formatted)

        // Save to calculation logs persistently
        const newItem: HistoryItem = {
          id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          expr: formula,
          result: formatted,
          timestamp: Date.now(),
          mode: activeMode
        }
        setHistory((prev) => [newItem, ...prev.slice(0, 99)]) // Keep up to 100 entries
      } catch {
        setLiveResult('Syntax Error')
      }
    }

    // Toggle S<=>D (Decimal vs Exact Fraction / Prime factorization)
    const handleToggleExact = () => {
      if (!liveResult || isNaN(Number(liveResult))) return
      const num = Number(liveResult)
      if (Number.isInteger(num) && num > 1 && num < 1e9) {
        // Show prime factorization (FACT)
        const fact = primeFactorization(num)
        setFormula(fact)
      } else if (exactFraction) {
        setShowExact((prev) => !prev)
      }
    }

    // Casio Memory Operations
    const handleMemoryOp = (op: 'M+' | 'M-' | 'MR' | 'MC') => {
      try {
        const currentVal = MathEvaluator.evaluate(formula || liveResult || '0', {
          angleMode,
          vars: calcVars
        })
        if (op === 'MC') {
          setMemoryVal(0)
          setHasMemory(false)
        } else if (op === 'MR') {
          setFormula(String(memoryVal))
        } else if (op === 'M+') {
          if (!isNaN(currentVal)) {
            const next = memoryVal + currentVal
            setMemoryVal(next)
            setHasMemory(true)
            setCalcVars((v) => ({ ...v, m: next }))
          }
        } else if (op === 'M-') {
          if (!isNaN(currentVal)) {
            const next = memoryVal - currentVal
            setMemoryVal(next)
            setHasMemory(true)
            setCalcVars((v) => ({ ...v, m: next }))
          }
        }
      } catch {
        // ignore
      }
    }

    // Casio Dual Action Button Handler
    const handleKeyClick = (primary: string, shiftAction?: string, alphaAction?: string) => {
      if (isShift && shiftAction) {
        handleAppend(shiftAction)
        setIsShift(false)
        return
      }
      if (isAlpha && alphaAction) {
        handleAppend(alphaAction)
        setIsAlpha(false)
        return
      }
      setIsShift(false)
      setIsAlpha(false)
      handleAppend(primary)
    }

    // Export history logs as file
    const handleExportLogs = async () => {
      if (history.length === 0) return
      const text = history
        .map(
          (h) => `[${new Date(h.timestamp).toLocaleString()}] [${h.mode}] ${h.expr} = ${h.result}`
        )
        .join('\n')
      const defaultName = `calculator_history_${Date.now()}.txt`
      if (window.api?.saveTextFile) {
        await window.api.saveTextFile(defaultName, text)
        return
      }
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = defaultName
      a.click()
      URL.revokeObjectURL(url)
    }

    // ==========================================
    // 6. 3D Simulation Engine (HTML5 Canvas Vector Pipeline)
    // ==========================================
    const canvas3dRef = useRef<HTMLCanvasElement | null>(null)
    const [sim3dModel, setSim3dModel] = useState<
      'ripple' | 'saddle' | 'superposition' | 'soliton' | 'torus'
    >('ripple')
    const [sim3dRunning, setSim3dRunning] = useState<boolean>(true)
    const [sim3dSpeed, setSim3dSpeed] = useState<number>(2.0)
    const [sim3dAmplitude, setSim3dAmplitude] = useState<number>(1.8)
    const [sim3dResolution, setSim3dResolution] = useState<number>(24) // Grid steps
    const [sim3dColorTheme, setSim3dColorTheme] = useState<'cyan' | 'lime' | 'coral' | 'violet'>(
      'cyan'
    )
    const [sim3dRotX, setSim3dRotX] = useState<number>(0.7) // Pitch
    const [sim3dRotY, setSim3dRotY] = useState<number>(0.8) // Yaw
    const [sim3dZoom, setSim3dZoom] = useState<number>(1.0)
    const is3dDraggingRef = useRef<boolean>(false)
    const drag3dStartRef = useRef<{ x: number; y: number; rotX: number; rotY: number }>({
      x: 0,
      y: 0,
      rotX: 0.7,
      rotY: 0.8
    })

    const themeColors: Record<string, { stroke: string; glow: string }> = {
      cyan: { stroke: '#06b6d4', glow: 'rgba(6, 182, 212, 0.4)' },
      lime: { stroke: '#84cc16', glow: 'rgba(132, 204, 22, 0.4)' },
      coral: { stroke: '#f43f5e', glow: 'rgba(244, 63, 94, 0.4)' },
      violet: { stroke: '#a855f7', glow: 'rgba(168, 85, 247, 0.4)' }
    }

    // 3D Rendering Animation Loop
    useEffect(() => {
      if (!showSimulations || simTab !== '3d') return
      const canvas = canvas3dRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      let animationFrameId: number
      let time = 0

      const render = () => {
        if (!canvas) return
        const width = canvas.width
        const height = canvas.height
        ctx.clearRect(0, 0, width, height)

        if (sim3dRunning) {
          time += 0.016 * sim3dSpeed
        }

        const cols = sim3dResolution
        const rows = sim3dResolution
        const range = 6.0
        const step = (range * 2) / cols

        // Camera projections
        const cosX = Math.cos(sim3dRotX)
        const sinX = Math.sin(sim3dRotX)
        const cosY = Math.cos(sim3dRotY)
        const sinY = Math.sin(sim3dRotY)

        const fov = 340 * sim3dZoom
        const cameraDist = 18

        const project = (x: number, y: number, z: number) => {
          // Rotate around Y axis (Yaw)
          const x1 = x * cosY + z * sinY
          const y1 = y
          const z1 = -x * sinY + z * cosY

          // Rotate around X axis (Pitch)
          const x2 = x1
          const y2 = y1 * cosX - z1 * sinX
          const z2 = y1 * sinX + z1 * cosX + cameraDist

          if (z2 <= 0.1) return null
          const px = width / 2 + (x2 * fov) / z2
          const py = height / 2 - (y2 * fov) / z2
          return { px, py, depth: z2 }
        }

        // Draw coordinate axes
        const origin = project(0, 0, 0)
        const xAxis = project(5, 0, 0)
        const yAxis = project(0, 5, 0)
        const zAxis = project(0, 0, 5)

        if (origin && xAxis && yAxis && zAxis) {
          ctx.lineWidth = 1.2
          // X axis (Red)
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.6)'
          ctx.beginPath()
          ctx.moveTo(origin.px, origin.py)
          ctx.lineTo(xAxis.px, xAxis.py)
          ctx.stroke()
          ctx.fillStyle = '#ef4444'
          ctx.font = '10px monospace'
          ctx.fillText('+X', xAxis.px + 4, xAxis.py)

          // Y axis (Green / Vertical)
          ctx.strokeStyle = 'rgba(34, 197, 94, 0.6)'
          ctx.beginPath()
          ctx.moveTo(origin.px, origin.py)
          ctx.lineTo(yAxis.px, yAxis.py)
          ctx.stroke()
          ctx.fillStyle = '#22c55e'
          ctx.fillText('+Z', yAxis.px, yAxis.py - 4)

          // Z axis (Blue / Depth)
          ctx.strokeStyle = 'rgba(59, 130, 246, 0.6)'
          ctx.beginPath()
          ctx.moveTo(origin.px, origin.py)
          ctx.lineTo(zAxis.px, zAxis.py)
          ctx.stroke()
          ctx.fillStyle = '#3b82f6'
          ctx.fillText('+Y', zAxis.px + 4, zAxis.py)
        }

        // Compute 3D Mesh Vertices
        const grid: Array<Array<{ px: number; py: number; depth: number } | null>> = []
        for (let i = 0; i <= cols; i++) {
          grid[i] = []
          const x = -range + i * step
          for (let j = 0; j <= rows; j++) {
            const y = -range + j * step
            let zVal = 0

            if (sim3dModel === 'ripple') {
              const r = Math.sqrt(x * x + y * y)
              zVal = (sim3dAmplitude * Math.sin(2.2 * r - time * 3)) / (1 + 0.35 * r)
            } else if (sim3dModel === 'saddle') {
              zVal = ((x * x - y * y) / 10) * (sim3dAmplitude * 0.7)
            } else if (sim3dModel === 'superposition') {
              zVal =
                sim3dAmplitude * 0.6 * (Math.sin(1.2 * x - time * 2) + Math.cos(1.2 * y - time * 2))
            } else if (sim3dModel === 'soliton') {
              const r2 = x * x + y * y
              zVal = sim3dAmplitude * 1.5 * Math.exp(-r2 / 6) * Math.cos(time * 3)
            } else if (sim3dModel === 'torus') {
              const R = 3.5
              const r = Math.sqrt(x * x + y * y)
              const diff = r - R
              const inside = 2.2 * 2.2 - diff * diff
              zVal = inside > 0 ? Math.sqrt(inside) * Math.sin(time + x * 0.5) : 0
            }

            // In 3D graphics, Y is vertical, so we map zVal to Y, and y to Z
            grid[i][j] = project(x, zVal, y)
          }
        }

        // Render Wireframe Mesh
        const theme = themeColors[sim3dColorTheme]
        ctx.strokeStyle = theme.stroke
        ctx.lineWidth = 1.0
        ctx.shadowColor = theme.glow
        ctx.shadowBlur = 4

        // Draw horizontal lines
        for (let i = 0; i <= cols; i++) {
          ctx.beginPath()
          let started = false
          for (let j = 0; j <= rows; j++) {
            const p = grid[i][j]
            if (p) {
              if (!started) {
                ctx.moveTo(p.px, p.py)
                started = true
              } else {
                ctx.lineTo(p.px, p.py)
              }
            }
          }
          ctx.stroke()
        }

        // Draw vertical lines
        for (let j = 0; j <= rows; j++) {
          ctx.beginPath()
          let started = false
          for (let i = 0; i <= cols; i++) {
            const p = grid[i][j]
            if (p) {
              if (!started) {
                ctx.moveTo(p.px, p.py)
                started = true
              } else {
                ctx.lineTo(p.px, p.py)
              }
            }
          }
          ctx.stroke()
        }

        ctx.shadowBlur = 0
        animationFrameId = requestAnimationFrame(render)
      }

      animationFrameId = requestAnimationFrame(render)
      return () => cancelAnimationFrame(animationFrameId)
    }, [
      showSimulations,
      simTab,
      sim3dModel,
      sim3dRunning,
      sim3dSpeed,
      sim3dAmplitude,
      sim3dResolution,
      sim3dColorTheme,
      sim3dRotX,
      sim3dRotY,
      sim3dZoom
    ])

    // Mouse drag handlers for 3D Camera Orbit
    const handle3dMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
      is3dDraggingRef.current = true
      drag3dStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        rotX: sim3dRotX,
        rotY: sim3dRotY
      }
    }

    const handle3dMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!is3dDraggingRef.current) return
      const dx = e.clientX - drag3dStartRef.current.x
      const dy = e.clientY - drag3dStartRef.current.y
      setSim3dRotY(drag3dStartRef.current.rotY + dx * 0.008)
      setSim3dRotX(Math.max(-1.5, Math.min(1.5, drag3dStartRef.current.rotX + dy * 0.008)))
    }

    const handle3dMouseUp = () => {
      is3dDraggingRef.current = false
    }

    const handle3dWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault()
      setSim3dZoom((prev) => Math.max(0.4, Math.min(2.5, prev - e.deltaY * 0.001)))
    }

    // ==========================================
    // 7. 2D Harmonic Wave & Unit Circle Phasor Simulation
    // ==========================================
    const canvas2dWaveRef = useRef<HTMLCanvasElement | null>(null)
    const [simWaveMode, setSimWaveMode] = useState<
      'sine' | 'cosine' | 'standing' | 'superposition'
    >('sine')
    const [simWaveFreq, setSimWaveFreq] = useState<number>(1.2)
    const [simWaveAmp, setSimWaveAmp] = useState<number>(1.8)
    const [simWaveSpeed, setSimWaveSpeed] = useState<number>(2.0)
    const [simWaveRunning, setSimWaveRunning] = useState<boolean>(true)

    useEffect(() => {
      if (!showSimulations || simTab !== '2d-wave') return
      const canvas = canvas2dWaveRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      let animationFrameId: number
      let time = 0

      const render = () => {
        if (!canvas) return
        const width = canvas.width
        const height = canvas.height
        ctx.clearRect(0, 0, width, height)

        if (simWaveRunning) {
          time += 0.016 * simWaveSpeed
        }

        // Layout: Left area is Unit Circle; Right area is Propagating Wave
        const circleCenterX = 90
        const circleCenterY = height / 2
        const circleRadius = 55

        // Background subtle grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)'
        ctx.lineWidth = 1
        for (let x = 0; x < width; x += 30) {
          ctx.beginPath()
          ctx.moveTo(x, 0)
          ctx.lineTo(x, height)
          ctx.stroke()
        }
        for (let y = 0; y < height; y += 30) {
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.lineTo(width, y)
          ctx.stroke()
        }

        // Center line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)'
        ctx.beginPath()
        ctx.moveTo(0, circleCenterY)
        ctx.lineTo(width, circleCenterY)
        ctx.stroke()

        // 1. Draw Unit Circle
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(circleCenterX, circleCenterY, circleRadius, 0, Math.PI * 2)
        ctx.stroke()

        // Unit circle axes
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
        ctx.beginPath()
        ctx.moveTo(circleCenterX - circleRadius - 10, circleCenterY)
        ctx.lineTo(circleCenterX + circleRadius + 10, circleCenterY)
        ctx.moveTo(circleCenterX, circleCenterY - circleRadius - 10)
        ctx.lineTo(circleCenterX, circleCenterY + circleRadius + 10)
        ctx.stroke()

        // Phasor Vector Angle
        const omega = simWaveFreq * 2.0
        const theta = (omega * time) % (Math.PI * 2)
        const phasorX = circleCenterX + circleRadius * Math.cos(theta)
        const phasorY = circleCenterY - circleRadius * Math.sin(theta)

        // Phasor arm
        ctx.strokeStyle = '#38bdf8'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.moveTo(circleCenterX, circleCenterY)
        ctx.lineTo(phasorX, phasorY)
        ctx.stroke()

        // Phasor head dot
        ctx.fillStyle = '#06b6d4'
        ctx.beginPath()
        ctx.arc(phasorX, phasorY, 4, 0, Math.PI * 2)
        ctx.fill()

        // Projection lines
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.5)'
        ctx.setLineDash([3, 3])
        ctx.beginPath()
        ctx.moveTo(phasorX, phasorY)
        ctx.lineTo(circleCenterX, phasorY) // Sin component
        ctx.stroke()

        ctx.strokeStyle = 'rgba(16, 185, 129, 0.5)'
        ctx.beginPath()
        ctx.moveTo(phasorX, phasorY)
        ctx.lineTo(phasorX, circleCenterY) // Cos component
        ctx.stroke()

        // Horizontal connecting guide to wave origin
        const waveStartX = 175
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.4)'
        ctx.beginPath()
        ctx.moveTo(phasorX, phasorY)
        ctx.lineTo(waveStartX, phasorY)
        ctx.stroke()
        ctx.setLineDash([])

        // 2. Propagating Wave Curve
        ctx.strokeStyle = '#06b6d4'
        ctx.lineWidth = 2.5
        ctx.shadowColor = 'rgba(6, 182, 212, 0.5)'
        ctx.shadowBlur = 6
        ctx.beginPath()

        const waveWidth = width - waveStartX
        const k = 0.025 * simWaveFreq
        const amplitudePixels = circleRadius * (simWaveAmp / 2)

        for (let x = 0; x <= waveWidth; x += 2) {
          const actualX = waveStartX + x
          let yOffset = 0

          if (simWaveMode === 'sine') {
            yOffset = amplitudePixels * Math.sin(k * x - omega * time)
          } else if (simWaveMode === 'cosine') {
            yOffset = amplitudePixels * Math.cos(k * x - omega * time)
          } else if (simWaveMode === 'standing') {
            yOffset = amplitudePixels * Math.sin(k * x * 1.5) * Math.cos(omega * time)
          } else if (simWaveMode === 'superposition') {
            yOffset =
              0.55 * amplitudePixels * Math.sin(k * x - omega * time) +
              0.45 * amplitudePixels * Math.sin(k * x * 2 - omega * time * 1.5)
          }

          const plotY = circleCenterY - yOffset
          if (x === 0) ctx.moveTo(actualX, plotY)
          else ctx.lineTo(actualX, plotY)
        }
        ctx.stroke()
        ctx.shadowBlur = 0

        // Particle indicators on wave
        for (let p = 0; p < waveWidth; p += 60) {
          const actualX = waveStartX + p
          const yOffset = amplitudePixels * Math.sin(k * p - omega * time)
          const plotY = circleCenterY - yOffset
          ctx.fillStyle = '#f43f5e'
          ctx.beginPath()
          ctx.arc(actualX, plotY, 3.5, 0, Math.PI * 2)
          ctx.fill()
        }

        // Info labels
        ctx.fillStyle = '#94a3b8'
        ctx.font = '10px monospace'
        const deg = Math.round((theta * 180) / Math.PI)
        ctx.fillText(`θ = ${deg}°`, 16, 22)
        ctx.fillText(`sin(θ) = ${Math.sin(theta).toFixed(3)}`, 16, 36)
        ctx.fillText(`cos(θ) = ${Math.cos(theta).toFixed(3)}`, 16, 50)

        animationFrameId = requestAnimationFrame(render)
      }

      animationFrameId = requestAnimationFrame(render)
      return () => cancelAnimationFrame(animationFrameId)
    }, [
      showSimulations,
      simTab,
      simWaveMode,
      simWaveFreq,
      simWaveAmp,
      simWaveSpeed,
      simWaveRunning
    ])

    // ==========================================
    // 8. 2D Function Graph Plotter (Starts completely empty)
    // ==========================================
    const canvas2dGraphRef = useRef<HTMLCanvasElement | null>(null)
    const [curves, setCurves] = useState<FunctionCurve[]>([]) // Strictly empty by default!
    const [graphScale, setGraphScale] = useState<number>(45) // px per unit
    const [graphCenterX, setGraphCenterX] = useState<number>(0)
    const [graphCenterY, setGraphCenterY] = useState<number>(0)
    const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(null)
    const [newCurveExpr, setNewCurveExpr] = useState<string>('')
    const isGraphDraggingRef = useRef<boolean>(false)
    const dragGraphStartRef = useRef<{ x: number; y: number; originX: number; originY: number }>({
      x: 0,
      y: 0,
      originX: 0,
      originY: 0
    })

    // Plot current formula into graph
    const handlePlotCurrentFormula = () => {
      if (!formula.trim()) return
      const colors = ['#06b6d4', '#f43f5e', '#a855f7', '#eab308', '#10b981', '#38bdf8']
      const color = colors[curves.length % colors.length]
      setCurves((prev) => [
        ...prev,
        {
          id: String(Date.now()),
          expr: formula,
          color,
          visible: true,
          name: `f${prev.length + 1}(x)`
        }
      ])
      setSimTab('2d-graph')
    }

    const handleAddNewCurve = () => {
      if (!newCurveExpr.trim()) return
      const colors = ['#06b6d4', '#f43f5e', '#a855f7', '#eab308', '#10b981', '#38bdf8']
      const color = colors[curves.length % colors.length]
      setCurves((prev) => [
        ...prev,
        {
          id: String(Date.now()),
          expr: newCurveExpr,
          color,
          visible: true,
          name: `f${prev.length + 1}(x)`
        }
      ])
      setNewCurveExpr('')
    }

    // Render 2D Cartesian Function Curves
    useEffect(() => {
      if (!showSimulations || simTab !== '2d-graph') return
      const canvas = canvas2dGraphRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const width = canvas.width
      const height = canvas.height
      ctx.clearRect(0, 0, width, height)

      const originX = width / 2 + graphCenterX
      const originY = height / 2 + graphCenterY

      // Grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)'
      ctx.lineWidth = 1

      const xMin = Math.floor(-originX / graphScale) - 1
      const xMax = Math.ceil((width - originX) / graphScale) + 1
      for (let x = xMin; x <= xMax; x++) {
        const px = originX + x * graphScale
        ctx.beginPath()
        ctx.moveTo(px, 0)
        ctx.lineTo(px, height)
        ctx.stroke()
      }

      const yMin = Math.floor(-(height - originY) / graphScale) - 1
      const yMax = Math.ceil(originY / graphScale) + 1
      for (let y = yMin; y <= yMax; y++) {
        const py = originY - y * graphScale
        ctx.beginPath()
        ctx.moveTo(0, py)
        ctx.lineTo(width, py)
        ctx.stroke()
      }

      // Main Axes
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)'
      ctx.lineWidth = 1.5
      // X Axis
      ctx.beginPath()
      ctx.moveTo(0, originY)
      ctx.lineTo(width, originY)
      ctx.stroke()
      // Y Axis
      ctx.beginPath()
      ctx.moveTo(originX, 0)
      ctx.lineTo(originX, height)
      ctx.stroke()

      // Axis Numbers
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
      ctx.font = '9px monospace'
      for (let x = xMin; x <= xMax; x++) {
        if (x === 0) continue
        const px = originX + x * graphScale
        ctx.fillText(String(x), px - 4, originY + 12)
      }
      for (let y = yMin; y <= yMax; y++) {
        if (y === 0) continue
        const py = originY - y * graphScale
        ctx.fillText(String(y), originX + 5, py + 3)
      }

      // Plot each active curve
      curves.forEach((c) => {
        if (!c.visible) return
        ctx.strokeStyle = c.color
        ctx.lineWidth = 2.2
        ctx.beginPath()
        let isStarted = false

        for (let px = 0; px < width; px += 2) {
          const mathX = (px - originX) / graphScale
          try {
            const mathY = MathEvaluator.evaluate(c.expr, { x: mathX, angleMode })
            if (isNaN(mathY) || !isFinite(mathY)) {
              isStarted = false
              continue
            }
            const py = originY - mathY * graphScale
            if (py < -500 || py > height + 500) {
              isStarted = false
              continue
            }
            if (!isStarted) {
              ctx.moveTo(px, py)
              isStarted = true
            } else {
              ctx.lineTo(px, py)
            }
          } catch {
            isStarted = false
          }
        }
        ctx.stroke()
      })
    }, [showSimulations, simTab, curves, graphScale, graphCenterX, graphCenterY, angleMode])

    // ==========================================
    // 9. Casio Equation Solver State (EQUA Mode)
    // ==========================================
    const [eqnSubMode, setEqnSubMode] = useState<'quad' | 'cubic' | 'lin2' | 'lin3'>('quad')
    // Quadratic: ax² + bx + c = 0
    const [quadA, setQuadA] = useState<string>('1')
    const [quadB, setQuadB] = useState<string>('-5')
    const [quadC, setQuadC] = useState<string>('6')
    const [quadResult, setQuadResult] = useState<any>(null)

    // Cubic: ax³ + bx² + cx + d = 0
    const [cubA, setCubA] = useState<string>('1')
    const [cubB, setCubB] = useState<string>('0')
    const [cubC, setCubC] = useState<string>('-4')
    const [cubD, setCubD] = useState<string>('0')
    const [cubResult, setCubResult] = useState<any>(null)

    // 2x2: a1 x + b1 y = c1; a2 x + b2 y = c2
    const [lin2A1, setLin2A1] = useState<string>('2')
    const [lin2B1, setLin2B1] = useState<string>('3')
    const [lin2C1, setLin2C1] = useState<string>('8')
    const [lin2A2, setLin2A2] = useState<string>('1')
    const [lin2B2, setLin2B2] = useState<string>('-1')
    const [lin2C2, setLin2C2] = useState<string>('1')
    const [lin2Result, setLin2Result] = useState<any>(null)

    // 3x3: a1*x + b1*y + c1*z = d1
    const [lin3A1, setLin3A1] = useState<string>('1')
    const [lin3B1, setLin3B1] = useState<string>('1')
    const [lin3C1, setLin3C1] = useState<string>('1')
    const [lin3D1, setLin3D1] = useState<string>('6')
    const [lin3A2, setLin3A2] = useState<string>('2')
    const [lin3B2, setLin3B2] = useState<string>('-1')
    const [lin3C2, setLin3C2] = useState<string>('1')
    const [lin3D2, setLin3D2] = useState<string>('3')
    const [lin3A3, setLin3A3] = useState<string>('1')
    const [lin3B3, setLin3B3] = useState<string>('2')
    const [lin3C3, setLin3C3] = useState<string>('-1')
    const [lin3D3, setLin3D3] = useState<string>('2')
    const [lin3Result, setLin3Result] = useState<any>(null)

    const handleSolveQuadratic = () => {
      const a = parseFloat(quadA)
      const b = parseFloat(quadB)
      const c = parseFloat(quadC)
      const res = solveQuadratic(a, b, c)
      setQuadResult(res)
    }

    const handleSolveCubic = () => {
      const a = parseFloat(cubA)
      const b = parseFloat(cubB)
      const c = parseFloat(cubC)
      const d = parseFloat(cubD)
      const res = solveCubic(a, b, c, d)
      setCubResult(res)
    }

    const handleSolveLin2 = () => {
      const res = solveLinear2x2(
        parseFloat(lin2A1),
        parseFloat(lin2B1),
        parseFloat(lin2C1),
        parseFloat(lin2A2),
        parseFloat(lin2B2),
        parseFloat(lin2C2)
      )
      setLin2Result(res)
    }

    const handleSolveLin3 = () => {
      const m = [
        [parseFloat(lin3A1), parseFloat(lin3B1), parseFloat(lin3C1)],
        [parseFloat(lin3A2), parseFloat(lin3B2), parseFloat(lin3C2)],
        [parseFloat(lin3A3), parseFloat(lin3B3), parseFloat(lin3C3)]
      ]
      const d = [parseFloat(lin3D1), parseFloat(lin3D2), parseFloat(lin3D3)]
      const res = solveLinear3x3(m, d)
      setLin3Result(res)
    }

    // ==========================================
    // 10. Casio Matrix Operations State (MATRIX Mode)
    // ==========================================
    const [matA, setMatA] = useState<number[][]>([
      [1, 2],
      [3, 4]
    ])
    const [matB, setMatB] = useState<number[][]>([
      [2, 0],
      [1, 2]
    ])
    const [matResult, setMatResult] = useState<string>('')

    const handleMatDet = () => {
      const det = matrixDeterminant(matA)
      setMatResult(`det(MatA) = ${det}`)
    }

    const handleMatInv = () => {
      const inv = matrixInverse(matA)
      if (!inv) {
        setMatResult('MatA has no inverse (det = 0)')
        return
      }
      setMatResult(`MatA⁻¹ =\n${inv.map((row) => row.join('\t')).join('\n')}`)
    }

    const handleMatTranspose = () => {
      const t = matrixTranspose(matA)
      setMatResult(`MatAᵀ =\n${t.map((row) => row.join('\t')).join('\n')}`)
    }

    const handleMatMultiply = () => {
      const prod = matrixMultiply(matA, matB)
      if (!prod) {
        setMatResult('Matrix multiplication dimension error')
        return
      }
      setMatResult(`MatA × MatB =\n${prod.map((row) => row.join('\t')).join('\n')}`)
    }

    // ==========================================
    // 11. Casio Vector Operations State (VECTOR Mode)
    // ==========================================
    const [vecU, setVecU] = useState<number[]>([1, 2, 3])
    const [vecV, setVecV] = useState<number[]>([4, 5, 6])
    const [vecResult, setVecResult] = useState<string>('')

    const handleVecDot = () => {
      const dot = vectorDot(vecU, vecV)
      setVecResult(`u · v = ${dot}`)
    }

    const handleVecCross = () => {
      const cross = vectorCross(vecU, vecV)
      setVecResult(`u × v = [${cross.join(', ')}]`)
    }

    const handleVecMag = () => {
      const magU = vectorMagnitude(vecU)
      const magV = vectorMagnitude(vecV)
      setVecResult(`|u| = ${magU}, |v| = ${magV}`)
    }

    const handleVecAngle = () => {
      const ang = vectorAngle(vecU, vecV, angleMode)
      setVecResult(`Angle θ = ${ang}°`)
    }

    // ==========================================
    // 12. Casio Base-N State (BASE-N Mode)
    // ==========================================
    const [baseNVal, setBaseNVal] = useState<string>('42')
    const [baseNMode, setBaseNMode] = useState<'DEC' | 'HEX' | 'BIN' | 'OCT'>('DEC')

    const getBaseNConversions = () => {
      let dec = 0
      try {
        if (baseNMode === 'DEC') dec = parseInt(baseNVal, 10)
        else if (baseNMode === 'HEX') dec = parseInt(baseNVal, 16)
        else if (baseNMode === 'BIN') dec = parseInt(baseNVal, 2)
        else if (baseNMode === 'OCT') dec = parseInt(baseNVal, 8)
      } catch {
        dec = 0
      }
      if (isNaN(dec)) dec = 0

      return {
        dec: dec.toString(10),
        hex: dec.toString(16).toUpperCase(),
        bin: dec.toString(2),
        oct: dec.toString(8)
      }
    }

    // ==========================================
    // 13. Casio Table Generator (TABLE Mode)
    // ==========================================
    const [tableExpr, setTableExpr] = useState<string>('x^2 - 2')
    const [tableStart, setTableStart] = useState<number>(-3)
    const [tableEnd, setTableEnd] = useState<number>(3)
    const [tableStep, setTableStep] = useState<number>(1)
    const [tableRows, setTableRows] = useState<Array<{ x: number; y: number }>>([])

    const handleGenerateTable = () => {
      const rows: Array<{ x: number; y: number }> = []
      const step = tableStep === 0 ? 1 : Math.abs(tableStep)
      for (let x = tableStart; x <= tableEnd + 1e-9; x += step) {
        const y = MathEvaluator.evaluate(tableExpr, { x, angleMode })
        rows.push({ x: parseFloat(x.toFixed(4)), y: parseFloat(y.toFixed(4)) })
      }
      setTableRows(rows)
    }

    // Filtered history list
    const filteredHistory = history.filter(
      (h) =>
        h.expr.toLowerCase().includes(historySearch.toLowerCase()) ||
        h.result.toLowerCase().includes(historySearch.toLowerCase())
    )

    // Copy to clipboard helper
    const handleCopy = (text: string, id: string) => {
      navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1500)
    }

    return (
      <div className={`scicalc-root-view ${isHollow ? 'hollow-bg' : ''}`}>
        {/* Top Header Bar */}
        <div className="scicalc-top-bar">
          <div className="scicalc-title-group">
            <h2 className="scicalc-title">Scientific Calculator</h2>
            <span className="scicalc-subtitle">
              Expressions, equations, matrices, constants, and 2D/3D plotter
            </span>
          </div>

          <div className="scicalc-actions-row">
            <button
              type="button"
              className={`casio-action-btn ${showSimulations ? 'active' : ''}`}
              onClick={toggleSimulations}
              title={showSimulations ? 'Hide 2D/3D Plots' : 'Show 2D/3D Plots'}
            >
              {showSimulations ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
              <span>{showSimulations ? 'Hide Plotter' : 'Show Plotter'}</span>
            </button>

            <button
              type="button"
              className="casio-action-btn history-btn"
              onClick={() => setIsHistoryOpen(true)}
              title="Open Calculation Logs"
            >
              <HistoryIcon size={15} />
              <span>History</span>
              {history.length > 0 && <span className="casio-badge-count">{history.length}</span>}
            </button>
          </div>
        </div>

        {/* Main Workspace Layout */}
        <div className={`scicalc-layout-grid ${showSimulations ? 'view-dual' : 'view-calculator'}`}>
          <div className="casio-calculator-card">
            <div className="casio-lcd-screen">
              {/* LCD Status Indicators Header */}
              <div className="lcd-status-bar">
                <div className="status-indicators-left">
                  <span className={`lcd-indicator ${isShift ? 'active shift' : ''}`}>S</span>
                  <span className={`lcd-indicator ${isAlpha ? 'active alpha' : ''}`}>A</span>
                  <span className={`lcd-indicator ${hasMemory ? 'active' : ''}`}>M</span>
                  <span className="lcd-indicator active mode-badge">[{activeMode}]</span>
                  <button
                    type="button"
                    className="lcd-mode-toggle"
                    onClick={() =>
                      setAngleMode((prev) =>
                        prev === 'deg' ? 'rad' : prev === 'rad' ? 'grad' : 'deg'
                      )
                    }
                    title="Click to toggle DEG/RAD/GRAD"
                  >
                    {angleMode.toUpperCase()}
                  </button>
                </div>

                <div className="status-indicators-right">
                  <span className="lcd-indicator format-badge">[{displayFormat}]</span>
                  {exactFraction && (
                    <button
                      type="button"
                      className={`lcd-fraction-badge ${showExact ? 'exact-active' : ''}`}
                      onClick={handleToggleExact}
                      title="S<=>D Fraction Toggle"
                    >
                      S⇔D
                    </button>
                  )}
                </div>
              </div>

              {/* Natural Input Formula Display */}
              <div className="lcd-formula-line">
                <input
                  type="text"
                  className="lcd-formula-input"
                  value={formula}
                  onChange={(e) => setFormula(e.target.value)}
                  placeholder="0"
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>

              {/* Natural Result Line */}
              <div className="lcd-result-line">
                {liveResult && (
                  <span className="lcd-result-val">
                    {showExact && exactFraction ? exactFraction : liveResult}
                  </span>
                )}
              </div>
            </div>

            {/* Quick Action Navigation Bar */}
            <div className="casio-screen-toolbar">
              <button
                type="button"
                className={`casio-mini-btn ${isShift ? 'active-shift' : ''}`}
                onClick={() => setIsShift(!isShift)}
              >
                SHIFT
              </button>
              <button
                type="button"
                className={`casio-mini-btn ${isAlpha ? 'active-alpha' : ''}`}
                onClick={() => setIsAlpha(!isAlpha)}
              >
                ALPHA
              </button>
              <button
                type="button"
                className="casio-mini-btn"
                onClick={() => setIsModeMenuOpen(!isModeMenuOpen)}
              >
                MENU
              </button>
              <button
                type="button"
                className="casio-mini-btn"
                onClick={handleToggleExact}
                title="Toggle Fraction / Decimal (S<=>D)"
              >
                S⇔D
              </button>
              {showSimulations && (
                <button
                  type="button"
                  className="casio-mini-btn plot-btn"
                  onClick={handlePlotCurrentFormula}
                  title="Plot current formula into 2D graph"
                >
                  PLOT
                </button>
              )}
            </div>

            {/* Mode Menu Selector Modal/Flyout */}
            {isModeMenuOpen && (
              <div className="casio-mode-menu-overlay">
                <div className="mode-menu-card">
                  <div className="mode-menu-header">
                    <h4>Select Casio Mode</h4>
                    <button
                      type="button"
                      className="icon-only-btn"
                      onClick={() => setIsModeMenuOpen(false)}
                    >
                      <CloseIcon size={14} />
                    </button>
                  </div>
                  <div className="mode-grid">
                    {[
                      { mode: 'COMP', label: '1: Calculate', desc: 'General Computations' },
                      { mode: 'CMPLX', label: '2: Complex', desc: 'a + bi, Polar & Arg' },
                      { mode: 'BASE-N', label: '3: Base-N', desc: 'HEX, DEC, BIN, OCT' },
                      { mode: 'MATRIX', label: '4: Matrix', desc: 'Determinant & Inverse' },
                      { mode: 'VECTOR', label: '5: Vector', desc: 'Dot & Cross Products' },
                      { mode: 'EQUA', label: '6: Equation', desc: 'Quadratic, Cubic, Linear' },
                      { mode: 'TABLE', label: '7: Table', desc: 'f(x) Value Generator' },
                      { mode: 'CONST', label: '8: Constants', desc: '40+ Physical Constants' }
                    ].map((item) => (
                      <button
                        key={item.mode}
                        type="button"
                        className={`mode-select-item ${activeMode === item.mode ? 'selected' : ''}`}
                        onClick={() => {
                          setActiveMode(item.mode as CasioMode)
                          setIsModeMenuOpen(false)
                        }}
                      >
                        <span className="mode-item-title">{item.label}</span>
                        <span className="mode-item-desc">{item.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Casio Advanced Mode Workspaces (Overlays within Calculator) */}
            {activeMode === 'EQUA' && (
              <div className="casio-module-panel">
                <div className="module-tab-header">
                  <span className="module-title">Equation Solver (EQN)</span>
                  <div className="module-subtabs">
                    <button
                      type="button"
                      className={`module-subtab ${eqnSubMode === 'quad' ? 'active' : ''}`}
                      onClick={() => setEqnSubMode('quad')}
                    >
                      ax²+bx+c=0
                    </button>
                    <button
                      type="button"
                      className={`module-subtab ${eqnSubMode === 'cubic' ? 'active' : ''}`}
                      onClick={() => setEqnSubMode('cubic')}
                    >
                      ax³+bx²+cx+d=0
                    </button>
                    <button
                      type="button"
                      className={`module-subtab ${eqnSubMode === 'lin2' ? 'active' : ''}`}
                      onClick={() => setEqnSubMode('lin2')}
                    >
                      Simultaneous 2x2
                    </button>
                    <button
                      type="button"
                      className={`module-subtab ${eqnSubMode === 'lin3' ? 'active' : ''}`}
                      onClick={() => setEqnSubMode('lin3')}
                    >
                      Simultaneous 3x3
                    </button>
                  </div>
                </div>

                {eqnSubMode === 'quad' && (
                  <div className="eqn-form">
                    <div className="eqn-inputs-row">
                      <label>
                        a:{' '}
                        <input
                          type="number"
                          value={quadA}
                          onChange={(e) => setQuadA(e.target.value)}
                        />
                      </label>
                      <label>
                        b:{' '}
                        <input
                          type="number"
                          value={quadB}
                          onChange={(e) => setQuadB(e.target.value)}
                        />
                      </label>
                      <label>
                        c:{' '}
                        <input
                          type="number"
                          value={quadC}
                          onChange={(e) => setQuadC(e.target.value)}
                        />
                      </label>
                      <button
                        type="button"
                        className="casio-solve-btn"
                        onClick={handleSolveQuadratic}
                      >
                        Solve
                      </button>
                    </div>
                    {quadResult && (
                      <div className="eqn-result-box">
                        <div>
                          <strong>x₁:</strong> {quadResult.x1.str}
                        </div>
                        <div>
                          <strong>x₂:</strong> {quadResult.x2.str}
                        </div>
                        <div>
                          <strong>Vertex:</strong> ({quadResult.vertex.x}, {quadResult.vertex.y}) [
                          {quadResult.extremaType}]
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {eqnSubMode === 'cubic' && (
                  <div className="eqn-form">
                    <div className="eqn-inputs-row">
                      <label>
                        a:{' '}
                        <input
                          type="number"
                          value={cubA}
                          onChange={(e) => setCubA(e.target.value)}
                        />
                      </label>
                      <label>
                        b:{' '}
                        <input
                          type="number"
                          value={cubB}
                          onChange={(e) => setCubB(e.target.value)}
                        />
                      </label>
                      <label>
                        c:{' '}
                        <input
                          type="number"
                          value={cubC}
                          onChange={(e) => setCubC(e.target.value)}
                        />
                      </label>
                      <label>
                        d:{' '}
                        <input
                          type="number"
                          value={cubD}
                          onChange={(e) => setCubD(e.target.value)}
                        />
                      </label>
                      <button type="button" className="casio-solve-btn" onClick={handleSolveCubic}>
                        Solve
                      </button>
                    </div>
                    {cubResult && (
                      <div className="eqn-result-box">
                        {cubResult.roots.map((r: any, idx: number) => (
                          <div key={idx}>
                            <strong>x{idx + 1}:</strong> {r.str}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {eqnSubMode === 'lin2' && (
                  <div className="eqn-form">
                    <div className="eqn-inputs-row">
                      <span>Eq 1:</span>
                      <input
                        type="number"
                        value={lin2A1}
                        onChange={(e) => setLin2A1(e.target.value)}
                        placeholder="a1"
                      />
                      x +
                      <input
                        type="number"
                        value={lin2B1}
                        onChange={(e) => setLin2B1(e.target.value)}
                        placeholder="b1"
                      />
                      y =
                      <input
                        type="number"
                        value={lin2C1}
                        onChange={(e) => setLin2C1(e.target.value)}
                        placeholder="c1"
                      />
                    </div>
                    <div className="eqn-inputs-row">
                      <span>Eq 2:</span>
                      <input
                        type="number"
                        value={lin2A2}
                        onChange={(e) => setLin2A2(e.target.value)}
                        placeholder="a2"
                      />
                      x +
                      <input
                        type="number"
                        value={lin2B2}
                        onChange={(e) => setLin2B2(e.target.value)}
                        placeholder="b2"
                      />
                      y =
                      <input
                        type="number"
                        value={lin2C2}
                        onChange={(e) => setLin2C2(e.target.value)}
                        placeholder="c2"
                      />
                      <button type="button" className="casio-solve-btn" onClick={handleSolveLin2}>
                        Solve
                      </button>
                    </div>
                    {lin2Result && (
                      <div className="eqn-result-box">
                        <div>
                          <strong>x:</strong> {lin2Result.x}
                        </div>
                        <div>
                          <strong>y:</strong> {lin2Result.y}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {eqnSubMode === 'lin3' && (
                  <div className="eqn-form">
                    <div className="eqn-inputs-row">
                      <span>Eq 1:</span>
                      <input
                        type="number"
                        value={lin3A1}
                        onChange={(e) => setLin3A1(e.target.value)}
                      />
                      x +
                      <input
                        type="number"
                        value={lin3B1}
                        onChange={(e) => setLin3B1(e.target.value)}
                      />
                      y +
                      <input
                        type="number"
                        value={lin3C1}
                        onChange={(e) => setLin3C1(e.target.value)}
                      />
                      z =
                      <input
                        type="number"
                        value={lin3D1}
                        onChange={(e) => setLin3D1(e.target.value)}
                      />
                    </div>
                    <div className="eqn-inputs-row">
                      <span>Eq 2:</span>
                      <input
                        type="number"
                        value={lin3A2}
                        onChange={(e) => setLin3A2(e.target.value)}
                      />
                      x +
                      <input
                        type="number"
                        value={lin3B2}
                        onChange={(e) => setLin3B2(e.target.value)}
                      />
                      y +
                      <input
                        type="number"
                        value={lin3C2}
                        onChange={(e) => setLin3C2(e.target.value)}
                      />
                      z =
                      <input
                        type="number"
                        value={lin3D2}
                        onChange={(e) => setLin3D2(e.target.value)}
                      />
                    </div>
                    <div className="eqn-inputs-row">
                      <span>Eq 3:</span>
                      <input
                        type="number"
                        value={lin3A3}
                        onChange={(e) => setLin3A3(e.target.value)}
                      />
                      x +
                      <input
                        type="number"
                        value={lin3B3}
                        onChange={(e) => setLin3B3(e.target.value)}
                      />
                      y +
                      <input
                        type="number"
                        value={lin3C3}
                        onChange={(e) => setLin3C3(e.target.value)}
                      />
                      z =
                      <input
                        type="number"
                        value={lin3D3}
                        onChange={(e) => setLin3D3(e.target.value)}
                      />
                      <button type="button" className="casio-solve-btn" onClick={handleSolveLin3}>
                        Solve
                      </button>
                    </div>
                    {lin3Result && (
                      <div className="eqn-result-box">
                        <div>
                          <strong>x:</strong> {lin3Result.x}
                        </div>
                        <div>
                          <strong>y:</strong> {lin3Result.y}
                        </div>
                        <div>
                          <strong>z:</strong> {lin3Result.z}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeMode === 'MATRIX' && (
              <div className="casio-module-panel">
                <div className="module-tab-header">
                  <span className="module-title">Matrix Operations (2x2)</span>
                  <div className="module-subtabs">
                    <button type="button" className="module-subtab active" onClick={handleMatDet}>
                      det(A)
                    </button>
                    <button type="button" className="module-subtab active" onClick={handleMatInv}>
                      inv(A)
                    </button>
                    <button
                      type="button"
                      className="module-subtab active"
                      onClick={handleMatTranspose}
                    >
                      Aᵀ
                    </button>
                    <button
                      type="button"
                      className="module-subtab active"
                      onClick={handleMatMultiply}
                    >
                      A × B
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
                  <div className="matrix-editor">
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8' }}>
                      MatA (2x2):
                    </span>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '4px',
                        marginTop: '4px'
                      }}
                    >
                      <input
                        type="number"
                        value={matA[0][0]}
                        onChange={(e) =>
                          setMatA([[parseFloat(e.target.value) || 0, matA[0][1]], matA[1]])
                        }
                        style={{ width: '45px' }}
                      />
                      <input
                        type="number"
                        value={matA[0][1]}
                        onChange={(e) =>
                          setMatA([[matA[0][0], parseFloat(e.target.value) || 0], matA[1]])
                        }
                        style={{ width: '45px' }}
                      />
                      <input
                        type="number"
                        value={matA[1][0]}
                        onChange={(e) =>
                          setMatA([matA[0], [parseFloat(e.target.value) || 0, matA[1][1]]])
                        }
                        style={{ width: '45px' }}
                      />
                      <input
                        type="number"
                        value={matA[1][1]}
                        onChange={(e) =>
                          setMatA([matA[0], [matA[1][0], parseFloat(e.target.value) || 0]])
                        }
                        style={{ width: '45px' }}
                      />
                    </div>
                  </div>
                  <div className="matrix-editor">
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8' }}>
                      MatB (2x2):
                    </span>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '4px',
                        marginTop: '4px'
                      }}
                    >
                      <input
                        type="number"
                        value={matB[0][0]}
                        onChange={(e) =>
                          setMatB([[parseFloat(e.target.value) || 0, matB[0][1]], matB[1]])
                        }
                        style={{ width: '45px' }}
                      />
                      <input
                        type="number"
                        value={matB[0][1]}
                        onChange={(e) =>
                          setMatB([[matB[0][0], parseFloat(e.target.value) || 0], matB[1]])
                        }
                        style={{ width: '45px' }}
                      />
                      <input
                        type="number"
                        value={matB[1][0]}
                        onChange={(e) =>
                          setMatB([matB[0], [parseFloat(e.target.value) || 0, matB[1][1]]])
                        }
                        style={{ width: '45px' }}
                      />
                      <input
                        type="number"
                        value={matB[1][1]}
                        onChange={(e) =>
                          setMatB([matB[0], [matB[1][0], parseFloat(e.target.value) || 0]])
                        }
                        style={{ width: '45px' }}
                      />
                    </div>
                  </div>
                </div>
                {matResult && (
                  <div className="eqn-result-box" style={{ whiteSpace: 'pre' }}>
                    {matResult}
                  </div>
                )}
              </div>
            )}

            {activeMode === 'VECTOR' && (
              <div className="casio-module-panel">
                <div className="module-tab-header">
                  <span className="module-title">3D Vector Operations</span>
                  <div className="module-subtabs">
                    <button type="button" className="module-subtab active" onClick={handleVecDot}>
                      u · v
                    </button>
                    <button type="button" className="module-subtab active" onClick={handleVecCross}>
                      u × v
                    </button>
                    <button type="button" className="module-subtab active" onClick={handleVecMag}>
                      |u|, |v|
                    </button>
                    <button type="button" className="module-subtab active" onClick={handleVecAngle}>
                      Angle θ
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}
                  >
                    <span>Vector u: [</span>
                    <input
                      type="number"
                      value={vecU[0]}
                      onChange={(e) => setVecU([parseFloat(e.target.value) || 0, vecU[1], vecU[2]])}
                      style={{ width: '45px' }}
                    />
                    <input
                      type="number"
                      value={vecU[1]}
                      onChange={(e) => setVecU([vecU[0], parseFloat(e.target.value) || 0, vecU[2]])}
                      style={{ width: '45px' }}
                    />
                    <input
                      type="number"
                      value={vecU[2]}
                      onChange={(e) => setVecU([vecU[0], vecU[1], parseFloat(e.target.value) || 0])}
                      style={{ width: '45px' }}
                    />
                    <span>]</span>
                  </div>
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}
                  >
                    <span>Vector v: [</span>
                    <input
                      type="number"
                      value={vecV[0]}
                      onChange={(e) => setVecV([parseFloat(e.target.value) || 0, vecV[1], vecV[2]])}
                      style={{ width: '45px' }}
                    />
                    <input
                      type="number"
                      value={vecV[1]}
                      onChange={(e) => setVecV([vecV[0], parseFloat(e.target.value) || 0, vecV[2]])}
                      style={{ width: '45px' }}
                    />
                    <input
                      type="number"
                      value={vecV[2]}
                      onChange={(e) => setVecV([vecV[0], vecV[1], parseFloat(e.target.value) || 0])}
                      style={{ width: '45px' }}
                    />
                    <span>]</span>
                  </div>
                </div>
                {vecResult && <div className="eqn-result-box">{vecResult}</div>}
              </div>
            )}

            {activeMode === 'BASE-N' && (
              <div className="casio-module-panel">
                <div className="module-tab-header">
                  <span className="module-title">Base-N Real-Time Converter</span>
                  <div className="module-subtabs">
                    {(['DEC', 'HEX', 'BIN', 'OCT'] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        className={`module-subtab ${baseNMode === b ? 'active' : ''}`}
                        onClick={() => setBaseNMode(b)}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="base-n-input-wrap">
                  <input
                    type="text"
                    className="base-n-input"
                    value={baseNVal}
                    onChange={(e) => setBaseNVal(e.target.value)}
                    placeholder="Enter value..."
                  />
                </div>
                <div className="base-n-grid">
                  {Object.entries(getBaseNConversions()).map(([k, v]) => (
                    <div key={k} className="base-n-card" onClick={() => setFormula(v)}>
                      <span className="base-n-tag">{k.toUpperCase()}</span>
                      <span className="base-n-val">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeMode === 'TABLE' && (
              <div className="casio-module-panel">
                <div className="module-tab-header">
                  <span className="module-title">Function Value Table Generator</span>
                </div>
                <div className="table-inputs-row">
                  <label>
                    f(x):{' '}
                    <input
                      type="text"
                      value={tableExpr}
                      onChange={(e) => setTableExpr(e.target.value)}
                    />
                  </label>
                  <label>
                    Start:{' '}
                    <input
                      type="number"
                      value={tableStart}
                      onChange={(e) => setTableStart(parseFloat(e.target.value))}
                    />
                  </label>
                  <label>
                    End:{' '}
                    <input
                      type="number"
                      value={tableEnd}
                      onChange={(e) => setTableEnd(parseFloat(e.target.value))}
                    />
                  </label>
                  <label>
                    Step:{' '}
                    <input
                      type="number"
                      value={tableStep}
                      onChange={(e) => setTableStep(parseFloat(e.target.value))}
                    />
                  </label>
                  <button type="button" className="casio-solve-btn" onClick={handleGenerateTable}>
                    Generate
                  </button>
                </div>
                {tableRows.length > 0 && (
                  <div className="table-scroll-box">
                    <table className="casio-table">
                      <thead>
                        <tr>
                          <th>x</th>
                          <th>f(x)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tableRows.map((r, i) => (
                          <tr key={i}>
                            <td>{r.x}</td>
                            <td>{r.y}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeMode === 'CONST' && (
              <div className="casio-module-panel constants-panel">
                <div className="module-tab-header">
                  <span className="module-title">Scientific Constants (40+)</span>
                </div>
                <div className="constants-grid-scroll">
                  {CASIO_CONSTANTS.map((c) => (
                    <button
                      key={c.symbol}
                      type="button"
                      className="const-card"
                      onClick={() => handleAppend(c.symbol)}
                      title={`Insert ${c.name} (${c.value} ${c.unit})`}
                    >
                      <span className="const-sym">{c.symbol}</span>
                      <span className="const-name">{c.name}</span>
                      <span className="const-val">{c.value.toExponential(4)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ==========================================
                CASIO AUTHENTIC KEYPAD MATRIX (991EX Layout)
                ========================================== */}
            <div className="casio-keypad-matrix">
              {/* Row 1: Scientific Functions */}
              <div className="casio-key-row">
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('/', ' / ')}
                >
                  <span className="key-sub shift">a b/c</span>
                  <span className="key-main">x/y</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('sqrt(', 'cbrt(')}
                >
                  <span className="key-sub shift">³√</span>
                  <span className="key-main">√</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('^2', '^3')}
                >
                  <span className="key-sub shift">x³</span>
                  <span className="key-main">x²</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('^', '^(1/')}
                >
                  <span className="key-sub shift">ʸ√x</span>
                  <span className="key-main">xʸ</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('log(', '10^(')}
                >
                  <span className="key-sub shift">10ˣ</span>
                  <span className="key-main">log</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('ln(', 'exp(')}
                >
                  <span className="key-sub shift">eˣ</span>
                  <span className="key-main">ln</span>
                </button>
              </div>

              {/* Row 2: Trig & Hyperbolic Functions */}
              <div className="casio-key-row">
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('(-', '')}
                >
                  <span className="key-sub alpha">A</span>
                  <span className="key-main">(-)</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('°', '')}
                >
                  <span className="key-sub alpha">B</span>
                  <span className="key-main">° ' "</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('sinh(', 'asinh(')}
                >
                  <span className="key-sub shift">hyp⁻¹</span>
                  <span className="key-main">hyp</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('sin(', 'asin(')}
                >
                  <span className="key-sub shift">sin⁻¹</span>
                  <span className="key-main">sin</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('cos(', 'acos(')}
                >
                  <span className="key-sub shift">cos⁻¹</span>
                  <span className="key-main">cos</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('tan(', 'atan(')}
                >
                  <span className="key-sub shift">tan⁻¹</span>
                  <span className="key-main">tan</span>
                </button>
              </div>

              {/* Row 3: Memory, Storage & Calculus */}
              <div className="casio-key-row">
                <button type="button" className="casio-key fn" onClick={() => handleMemoryOp('M+')}>
                  <span className="key-sub shift">M-</span>
                  <span className="key-main">M+</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => {
                    setDisplayFormat((f) => (f === 'ENG' ? 'NORM' : 'ENG'))
                  }}
                >
                  <span className="key-sub shift">←ENG</span>
                  <span className="key-main">ENG</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('(', '%')}
                >
                  <span className="key-sub shift">%</span>
                  <span className="key-main">(</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick(')', ',')}
                >
                  <span className="key-sub shift">,</span>
                  <span className="key-main">)</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('x', 'pi', 'x')}
                >
                  <span className="key-sub shift">π</span>
                  <span className="key-sub alpha">x</span>
                  <span className="key-main">x</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleKeyClick('!', 'nPr')}
                >
                  <span className="key-sub shift">nPr</span>
                  <span className="key-main">x!</span>
                </button>
              </div>

              {/* Row 4: Numeric 7-8-9, DEL, AC */}
              <div className="casio-key-row num-row">
                <button type="button" className="casio-key num" onClick={() => handleAppend('7')}>
                  7
                </button>
                <button type="button" className="casio-key num" onClick={() => handleAppend('8')}>
                  8
                </button>
                <button type="button" className="casio-key num" onClick={() => handleAppend('9')}>
                  9
                </button>
                <button type="button" className="casio-key action-del" onClick={handleDelete}>
                  DEL
                </button>
                <button type="button" className="casio-key action-ac" onClick={handleClear}>
                  AC
                </button>
              </div>

              {/* Row 5: Numeric 4-5-6, Mult, Div */}
              <div className="casio-key-row num-row">
                <button type="button" className="casio-key num" onClick={() => handleAppend('4')}>
                  4
                </button>
                <button type="button" className="casio-key num" onClick={() => handleAppend('5')}>
                  5
                </button>
                <button type="button" className="casio-key num" onClick={() => handleAppend('6')}>
                  6
                </button>
                <button type="button" className="casio-key op" onClick={() => handleAppend(' * ')}>
                  ×
                </button>
                <button type="button" className="casio-key op" onClick={() => handleAppend(' / ')}>
                  ÷
                </button>
              </div>

              {/* Row 6: Numeric 1-2-3, Add, Sub */}
              <div className="casio-key-row num-row">
                <button type="button" className="casio-key num" onClick={() => handleAppend('1')}>
                  1
                </button>
                <button type="button" className="casio-key num" onClick={() => handleAppend('2')}>
                  2
                </button>
                <button type="button" className="casio-key num" onClick={() => handleAppend('3')}>
                  3
                </button>
                <button type="button" className="casio-key op" onClick={() => handleAppend(' + ')}>
                  +
                </button>
                <button type="button" className="casio-key op" onClick={() => handleAppend(' - ')}>
                  -
                </button>
              </div>

              {/* Row 7: Zero, Point, Exp, Ans, Equals */}
              <div className="casio-key-row num-row">
                <button type="button" className="casio-key num" onClick={() => handleAppend('0')}>
                  0
                </button>
                <button type="button" className="casio-key num" onClick={() => handleAppend('.')}>
                  .
                </button>
                <button type="button" className="casio-key fn" onClick={() => handleAppend('*10^')}>
                  <span className="key-sub shift">π</span>
                  <span className="key-main">×10ˣ</span>
                </button>
                <button
                  type="button"
                  className="casio-key fn"
                  onClick={() => handleAppend(String(lastAnswer))}
                >
                  Ans
                </button>
                <button type="button" className="casio-key action-equals" onClick={handleEvaluate}>
                  =
                </button>
              </div>
            </div>
          </div>

          {/* =========================================================================
              RIGHT COLUMN: 3D & 2D SIMULATIONS STUDIO (Toggleable Hide/Show)
              ========================================================================= */}
          {showSimulations && (
            <div className="scicalc-simulations-card">
              {/* Studio Header Tabs */}
              <div className="sim-studio-header">
                <div className="sim-tabs-row">
                  <button
                    type="button"
                    className={`sim-tab-btn ${simTab === '3d' ? 'active' : ''}`}
                    onClick={() => setSimTab('3d')}
                  >
                    <CubeIcon size={14} />
                    <span>3D Surface</span>
                  </button>
                  <button
                    type="button"
                    className={`sim-tab-btn ${simTab === '2d-wave' ? 'active' : ''}`}
                    onClick={() => setSimTab('2d-wave')}
                  >
                    <span>2D Wave</span>
                  </button>
                  <button
                    type="button"
                    className={`sim-tab-btn ${simTab === '2d-graph' ? 'active' : ''}`}
                    onClick={() => setSimTab('2d-graph')}
                  >
                    <span>2D Graph</span>
                  </button>
                </div>
              </div>

              {/* 3D Surface Viewport */}
              {simTab === '3d' && (
                <div className="sim-viewport-container">
                  <div className="sim-viewport-toolbar">
                    <div className="sim-toolbar-left">
                      <select
                        className="sim-model-select"
                        value={sim3dModel}
                        onChange={(e) => setSim3dModel(e.target.value as any)}
                      >
                        <option value="ripple">Radial Ripple: z = A·sin(ωr - vt)</option>
                        <option value="saddle">Saddle Surface: z = (x² - y²)/4</option>
                        <option value="superposition">Superposition: sin(kx) + cos(ky)</option>
                        <option value="soliton">Gaussian Soliton Pulse</option>
                        <option value="torus">Parametric Torus</option>
                      </select>

                      <select
                        className="sim-model-select"
                        value={sim3dColorTheme}
                        onChange={(e) => setSim3dColorTheme(e.target.value as any)}
                      >
                        <option value="cyan">Ocean Blue</option>
                        <option value="lime">Emerald</option>
                        <option value="coral">Amber Coral</option>
                        <option value="violet">Violet</option>
                      </select>
                    </div>

                    <div className="sim-toolbar-right">
                      <button
                        type="button"
                        className={`sim-ctrl-btn ${sim3dRunning ? 'playing' : ''}`}
                        onClick={() => setSim3dRunning(!sim3dRunning)}
                        title={sim3dRunning ? 'Pause Animation' : 'Play Animation'}
                      >
                        {sim3dRunning ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                        <span>{sim3dRunning ? 'Pause' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        className="sim-ctrl-btn"
                        onClick={() => {
                          setSim3dRotX(0.7)
                          setSim3dRotY(0.8)
                          setSim3dZoom(1.0)
                        }}
                        title="Reset 3D Camera"
                      >
                        <RefreshIcon size={14} />
                      </button>
                    </div>
                  </div>

                  {/* 3D Canvas Element */}
                  <div className="canvas-wrapper 3d-wrapper">
                    <canvas
                      ref={canvas3dRef}
                      width={620}
                      height={370}
                      className="canvas-interactive"
                      onMouseDown={handle3dMouseDown}
                      onMouseMove={handle3dMouseMove}
                      onMouseUp={handle3dMouseUp}
                      onMouseLeave={handle3dMouseUp}
                      onWheel={handle3dWheel}
                    />
                    <div className="canvas-hint">Drag to orbit · Scroll to zoom</div>
                  </div>

                  {/* 3D Simulation Real-time Controls */}
                  <div className="sim-controls-grid">
                    <div className="sim-param-col">
                      <div className="param-header">
                        <span>Speed</span>
                        <span className="param-val">{sim3dSpeed.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.2"
                        max="5.0"
                        step="0.1"
                        value={sim3dSpeed}
                        onChange={(e) => setSim3dSpeed(parseFloat(e.target.value))}
                        className="sim-slider"
                      />
                    </div>

                    <div className="sim-param-col">
                      <div className="param-header">
                        <span>Amplitude</span>
                        <span className="param-val">{sim3dAmplitude.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="4.0"
                        step="0.1"
                        value={sim3dAmplitude}
                        onChange={(e) => setSim3dAmplitude(parseFloat(e.target.value))}
                        className="sim-slider"
                      />
                    </div>

                    <div className="sim-param-col">
                      <div className="param-header">
                        <span>Wireframe Mesh</span>
                        <span className="param-val">
                          {sim3dResolution}x{sim3dResolution}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="16"
                        max="36"
                        step="2"
                        value={sim3dResolution}
                        onChange={(e) => setSim3dResolution(parseInt(e.target.value, 10))}
                        className="sim-slider"
                      />
                    </div>

                    <div className="sim-param-col">
                      <div className="param-header">
                        <span>Zoom</span>
                        <span className="param-val">{sim3dZoom.toFixed(2)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="2.0"
                        step="0.05"
                        value={sim3dZoom}
                        onChange={(e) => setSim3dZoom(parseFloat(e.target.value))}
                        className="sim-slider"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* -------------------------------------------------------------------
                  TAB 2: 2D WAVE HARMONICS & PHASOR UNIT CIRCLE
                  ------------------------------------------------------------------- */}
              {simTab === '2d-wave' && (
                <div className="sim-viewport-container">
                  <div className="sim-viewport-toolbar">
                    <div className="sim-toolbar-left">
                      <select
                        className="sim-model-select"
                        value={simWaveMode}
                        onChange={(e) => setSimWaveMode(e.target.value as any)}
                      >
                        <option value="sine">Sine Wave: y = A·sin(kx - ωt)</option>
                        <option value="cosine">Cosine Wave: y = A·cos(kx - ωt)</option>
                        <option value="standing">Standing Wave: 2A·sin(kx)·cos(ωt)</option>
                        <option value="superposition">Harmonic Superposition</option>
                      </select>
                    </div>

                    <div className="sim-toolbar-right">
                      <button
                        type="button"
                        className={`sim-ctrl-btn ${simWaveRunning ? 'playing' : ''}`}
                        onClick={() => setSimWaveRunning(!simWaveRunning)}
                      >
                        {simWaveRunning ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                        <span>{simWaveRunning ? 'Pause' : 'Play'}</span>
                      </button>
                    </div>
                  </div>

                  {/* 2D Wave Canvas */}
                  <div className="canvas-wrapper">
                    <canvas
                      ref={canvas2dWaveRef}
                      width={620}
                      height={370}
                      className="canvas-interactive"
                    />
                  </div>

                  {/* 2D Wave Controls */}
                  <div className="sim-controls-grid">
                    <div className="sim-param-col">
                      <div className="param-header">
                        <span>Frequency</span>
                        <span className="param-val">{simWaveFreq.toFixed(1)} Hz</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="3.0"
                        step="0.1"
                        value={simWaveFreq}
                        onChange={(e) => setSimWaveFreq(parseFloat(e.target.value))}
                        className="sim-slider"
                      />
                    </div>

                    <div className="sim-param-col">
                      <div className="param-header">
                        <span>Amplitude</span>
                        <span className="param-val">{simWaveAmp.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="3.0"
                        step="0.1"
                        value={simWaveAmp}
                        onChange={(e) => setSimWaveAmp(parseFloat(e.target.value))}
                        className="sim-slider"
                      />
                    </div>

                    <div className="sim-param-col">
                      <div className="param-header">
                        <span>Propagation Speed</span>
                        <span className="param-val">{simWaveSpeed.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="4.0"
                        step="0.1"
                        value={simWaveSpeed}
                        onChange={(e) => setSimWaveSpeed(parseFloat(e.target.value))}
                        className="sim-slider"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* -------------------------------------------------------------------
                  TAB 3: 2D CARTESIAN FUNCTION GRAPH (Strictly empty by default!)
                  ------------------------------------------------------------------- */}
              {simTab === '2d-graph' && (
                <div className="sim-viewport-container">
                  <div className="sim-viewport-toolbar">
                    <div className="sim-toolbar-left" style={{ flex: 1 }}>
                      <input
                        type="text"
                        className="curve-input-field"
                        placeholder="Enter function to plot e.g. sin(x)..."
                        value={newCurveExpr}
                        onChange={(e) => setNewCurveExpr(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddNewCurve()}
                      />
                      <button
                        type="button"
                        className="sim-ctrl-btn"
                        onClick={handleAddNewCurve}
                        title="Add curve to graph"
                      >
                        <PlusIcon size={14} />
                        <span>Plot</span>
                      </button>
                      {hoverCoord && (
                        <span
                          style={{ fontSize: '11px', fontFamily: 'monospace', color: '#38bdf8' }}
                        >
                          (x: {hoverCoord.x}, y: {hoverCoord.y})
                        </span>
                      )}
                    </div>

                    <div className="sim-toolbar-right">
                      <button
                        type="button"
                        className="sim-ctrl-btn"
                        onClick={() => {
                          setGraphScale(45)
                          setGraphCenterX(0)
                          setGraphCenterY(0)
                        }}
                        title="Reset Graph Center"
                      >
                        <RefreshIcon size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Active Curves List (Empty if none added) */}
                  {curves.length > 0 && (
                    <div className="active-curves-bar">
                      {curves.map((c) => (
                        <div key={c.id} className="curve-tag" style={{ borderColor: c.color }}>
                          <span className="curve-dot" style={{ background: c.color }} />
                          <span className="curve-name">
                            {c.name}: {c.expr}
                          </span>
                          <button
                            type="button"
                            className="curve-del-btn"
                            onClick={() =>
                              setCurves((prev) => prev.filter((item) => item.id !== c.id))
                            }
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 2D Canvas */}
                  <div className="canvas-wrapper">
                    <canvas
                      ref={canvas2dGraphRef}
                      width={620}
                      height={370}
                      className="canvas-interactive"
                      onMouseDown={(e) => {
                        isGraphDraggingRef.current = true
                        dragGraphStartRef.current = {
                          x: e.clientX,
                          y: e.clientY,
                          originX: graphCenterX,
                          originY: graphCenterY
                        }
                      }}
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect()
                        const px = e.clientX - rect.left
                        const py = e.clientY - rect.top
                        const mathX = parseFloat(
                          ((px - (e.currentTarget.width / 2 + graphCenterX)) / graphScale).toFixed(
                            2
                          )
                        )
                        const mathY = parseFloat(
                          ((e.currentTarget.height / 2 + graphCenterY - py) / graphScale).toFixed(2)
                        )
                        setHoverCoord({ x: mathX, y: mathY })

                        if (!isGraphDraggingRef.current) return
                        const dx = e.clientX - dragGraphStartRef.current.x
                        const dy = e.clientY - dragGraphStartRef.current.y
                        setGraphCenterX(dragGraphStartRef.current.originX + dx)
                        setGraphCenterY(dragGraphStartRef.current.originY + dy)
                      }}
                      onMouseUp={() => {
                        isGraphDraggingRef.current = false
                      }}
                      onMouseLeave={() => {
                        isGraphDraggingRef.current = false
                        setHoverCoord(null)
                      }}
                      onWheel={(e) => {
                        e.preventDefault()
                        setGraphScale((prev) => Math.max(15, Math.min(200, prev - e.deltaY * 0.05)))
                      }}
                    />
                    {curves.length === 0 && (
                      <div className="empty-graph-overlay">
                        <span>
                          No function curves plotted yet. Enter a function above or click PLOT on
                          the calculator!
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* =========================================================================
            CALCULATION HISTORY DRAWER / MODAL (Completely Fixed, Polished & Closeable)
            ========================================================================= */}
        {isHistoryOpen && (
          <div className="casio-history-backdrop" onClick={() => setIsHistoryOpen(false)}>
            <div className="casio-history-modal" onClick={(e) => e.stopPropagation()}>
              {/* Modal Header */}
              <div className="history-modal-header">
                <div className="history-title-wrap">
                  <HistoryIcon size={18} color="var(--accent-primary)" />
                  <div>
                    <h3 className="history-modal-title">Calculation History Logs</h3>
                    <span className="history-modal-subtitle">
                      Saved persistently in local storage · {history.length} calculations recorded
                    </span>
                  </div>
                </div>

                <div className="history-header-actions">
                  {history.length > 0 && (
                    <>
                      <button
                        type="button"
                        className="history-action-btn export"
                        onClick={handleExportLogs}
                        title="Download calculation logs"
                      >
                        <DownloadIcon size={14} />
                        <span>Export</span>
                      </button>

                      <button
                        type="button"
                        className="history-action-btn clear"
                        onClick={() => {
                          if (window.confirm('Clear all calculation history logs?')) {
                            setHistory([])
                          }
                        }}
                        title="Clear all logs"
                      >
                        <TrashIcon size={14} />
                        <span>Clear All</span>
                      </button>
                    </>
                  )}

                  {/* Close Button - High contrast, clearly marked and reliable */}
                  <button
                    type="button"
                    className="history-modal-close-btn"
                    onClick={() => setIsHistoryOpen(false)}
                    title="Close (Esc)"
                  >
                    <CloseIcon size={18} />
                    <span>Close</span>
                  </button>
                </div>
              </div>

              {/* Search filter bar if history has entries */}
              {history.length > 0 && (
                <div className="history-search-row">
                  <input
                    type="text"
                    className="history-search-input"
                    placeholder="Search past calculations..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                  />
                </div>
              )}

              {/* History Items Scroll List */}
              <div className="history-modal-scroll">
                {filteredHistory.length === 0 ? (
                  <div className="empty-history-state">
                    <p className="empty-history-title">No calculation history yet</p>
                    <p className="empty-history-desc">
                      Your calculations will be saved here persistently so data is never lost.
                    </p>
                  </div>
                ) : (
                  filteredHistory.map((item) => (
                    <div
                      key={item.id}
                      className="casio-history-card"
                      onClick={() => {
                        setFormula(item.result)
                        setIsHistoryOpen(false)
                      }}
                      title="Click to load into calculator"
                    >
                      <div className="history-card-top">
                        <span className="history-timestamp">
                          {new Date(item.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                          })}
                        </span>
                        <span className="history-mode-pill">[{item.mode}]</span>
                      </div>

                      <div className="history-card-math">
                        <span className="history-expr">{item.expr}</span>
                        <span className="history-equals">=</span>
                        <span className="history-res">{item.result}</span>
                      </div>

                      <div className="history-card-actions" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="history-copy-btn"
                          onClick={() => handleCopy(item.result, item.id)}
                          title="Copy result"
                        >
                          {copiedId === item.id ? <CheckIcon size={12} color="#10b981" /> : null}
                          <span>{copiedId === item.id ? 'Copied!' : 'Copy Result'}</span>
                        </button>
                        <button
                          type="button"
                          className="history-copy-btn"
                          onClick={() => handleCopy(item.expr, `expr_${item.id}`)}
                          title="Copy formula"
                        >
                          <span>Copy Formula</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }
)
