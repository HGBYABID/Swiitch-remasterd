import React from 'react'
import { MusicIcon } from './Icons'

interface VinylDiscProps {
  isPlaying: boolean
  artBg?: string
  title?: string
  artist?: string
  size?: number
}

export const VinylDisc: React.FC<VinylDiscProps> = React.memo(function VinylDisc({
  isPlaying,
  artBg,
  size = 176
}) {
  const labelSize = Math.round(size * 0.42)
  const holeSize = Math.max(14, Math.round(size * 0.09))
  const iconSize = Math.max(18, Math.round(labelSize * 0.38))

  return (
    <div
      className="vinyl-turntable-container"
      style={{ width: '100%', height: '100%', position: 'relative' }}
    >
      {/* Ambient background glow from artwork */}
      <div
        className={`vinyl-ambient-glow ${isPlaying ? 'glow-active' : ''}`}
        style={{
          background: artBg || 'radial-gradient(circle, var(--accent-primary) 0%, transparent 70%)'
        }}
      />

      {/* Tonearm Stylus */}
      <div className={`turntable-tonearm ${isPlaying ? 'tonearm-playing' : 'tonearm-resting'}`}>
        <div className="tonearm-pivot" />
        <div className="tonearm-arm" />
        <div className="tonearm-head" />
      </div>

      {/* Center Platter & Spinning Vinyl Record */}
      <div className="vinyl-platter-wrapper">
        <div
          className={`vinyl-disc-body vinyl-disc-spin ${!isPlaying ? 'is-paused' : ''}`}
          style={{ width: `${size}px`, height: `${size}px` }}
        >
          {/* Groove concentric rings texture */}
          <div className="vinyl-groove-rings" />

          {/* Specular light sheen reflection */}
          <div className="vinyl-specular-sheen" />

          {/* Center Record Label */}
          <div
            className="vinyl-center-label"
            style={{
              width: `${labelSize}px`,
              height: `${labelSize}px`,
              background: artBg || 'linear-gradient(135deg, var(--accent-primary) 0%, #1e1b4b 100%)'
            }}
          >
            <div className="vinyl-label-inner-ring" />
            <MusicIcon size={iconSize} color="#ffffff" />

            {/* Center Spindle Hole */}
            <div
              className="vinyl-spindle-hole"
              style={{ width: `${holeSize}px`, height: `${holeSize}px` }}
            />
          </div>
        </div>
      </div>
    </div>
  )
})
