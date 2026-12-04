import React, { useEffect, useRef } from 'react'
import { audioEngine } from '../audioEngine'

interface VisualizerProps {
  isPlaying: boolean
  mode?: 'bars' | 'wave'
  isHollow?: boolean
}

export const Visualizer: React.FC<VisualizerProps> = React.memo(function Visualizer({
  isPlaying,
  mode = 'bars',
  isHollow = false
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const animIdRef = useRef<number | null>(null)
  const lastDrawTimeRef = useRef<number>(0)
  const dimensionsRef = useRef<{ width: number; height: number }>({ width: 280, height: 56 })

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    const updateCanvasSize = () => {
      const rect = container.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.floor(rect.width) || 280
      const h = Math.floor(rect.height) || 56

      dimensionsRef.current = { width: w, height: h }
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)

      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
    }

    updateCanvasSize()

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize()
      // Redraw immediately when resized
      if (!isPlaying) {
        drawFrame(false)
      }
    })
    resizeObserver.observe(container)

    const bufferLength = 64
    const dataArray = new Uint8Array(bufferLength)

    const drawFrame = (active: boolean) => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const { width, height } = dimensionsRef.current
      if (width <= 0 || height <= 0) return

      ctx.clearRect(0, 0, width, height)

      if (active) {
        if (mode === 'wave') {
          audioEngine.getTimeDomainData(dataArray)
        } else {
          audioEngine.getFrequencyData(dataArray)
        }
      } else {
        // Flat calm resting baseline
        for (let i = 0; i < bufferLength; i++) {
          dataArray[i] = mode === 'wave' ? 128 : 5
        }
      }

      if (mode === 'wave') {
        // Waveform centered with symmetrical padding
        const wavePadding = 12
        const waveWidth = Math.max(10, width - wavePadding * 2)
        const sliceWidth = waveWidth / (bufferLength - 1)

        ctx.lineWidth = 2.5
        const waveGradient = ctx.createLinearGradient(wavePadding, 0, wavePadding + waveWidth, 0)
        if (isHollow) {
          waveGradient.addColorStop(0, '#ff1a40')
          waveGradient.addColorStop(0.5, '#ffffff')
          waveGradient.addColorStop(1, '#ff0033')
        } else {
          waveGradient.addColorStop(0, '#6366f1')
          waveGradient.addColorStop(0.5, '#a855f7')
          waveGradient.addColorStop(1, '#06b6d4')
        }

        ctx.strokeStyle = waveGradient
        ctx.beginPath()

        let x = wavePadding
        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 128.0
          const y = (v * height) / 2

          if (i === 0) {
            ctx.moveTo(x, y)
          } else {
            ctx.lineTo(x, y)
          }
          x += sliceWidth
        }

        ctx.stroke()
      } else {
        // Centered Frequency Spectrum Bars
        const numBars = 28
        const gap = 3
        const maxBarWidth = 7
        const minBarWidth = 3

        // Calculate bar width that fits with safe padding
        const availableWidth = width - 16
        const calcBarWidth = Math.max(
          minBarWidth,
          Math.min(maxBarWidth, Math.floor((availableWidth - (numBars - 1) * gap) / numBars))
        )
        const totalBarsWidth = numBars * calcBarWidth + (numBars - 1) * gap
        const startX = Math.max(4, Math.floor((width - totalBarsWidth) / 2))

        // Create single vertical gradient shared across all bars (saves allocating 28-32 gradients per frame!)
        const barGradient = ctx.createLinearGradient(0, 0, 0, height)
        if (isHollow) {
          barGradient.addColorStop(0, '#ffffff')
          barGradient.addColorStop(0.3, '#ff1a40')
          barGradient.addColorStop(1, '#660b18')
        } else {
          barGradient.addColorStop(0, '#38bdf8')
          barGradient.addColorStop(0.4, '#818cf8')
          barGradient.addColorStop(1, '#c084fc')
        }

        ctx.fillStyle = barGradient

        for (let i = 0; i < numBars; i++) {
          const dataIndex = Math.floor((i / numBars) * (bufferLength * 0.72))
          const val = dataArray[dataIndex] || 0
          const percent = active ? val / 255 : 0.05
          const barHeight = Math.max(3, percent * (height - 6))

          const x = startX + i * (calcBarWidth + gap)
          const y = height - barHeight
          const radius = Math.min(calcBarWidth / 2, 2.5)

          ctx.beginPath()
          ctx.roundRect(x, y, calcBarWidth, barHeight, [radius, radius, 1, 1])
          ctx.fill()
        }
      }
    }

    // Animation Loop with FPS delta throttling (~35 FPS) and document visibility check
    const renderLoop = (timestamp: number) => {
      // Throttle rendering: target ~35 FPS (every ~28ms) to drastically save CPU/GPU cycles
      if (timestamp - lastDrawTimeRef.current >= 28) {
        lastDrawTimeRef.current = timestamp
        if (!document.hidden) {
          drawFrame(true)
        }
      }
      animIdRef.current = requestAnimationFrame(renderLoop)
    }

    if (isPlaying) {
      animIdRef.current = requestAnimationFrame(renderLoop)
    } else {
      // Draw resting state once and DO NOT loop requestAnimationFrame (0% CPU when paused!)
      drawFrame(false)
      if (animIdRef.current) {
        cancelAnimationFrame(animIdRef.current)
        animIdRef.current = null
      }
    }

    return () => {
      resizeObserver.disconnect()
      if (animIdRef.current) {
        cancelAnimationFrame(animIdRef.current)
        animIdRef.current = null
      }
    }
  }, [isPlaying, mode, isHollow])

  return (
    <div className="visualizer-wrapper" ref={containerRef}>
      <canvas ref={canvasRef} className="visualizer-canvas" />
    </div>
  )
})
