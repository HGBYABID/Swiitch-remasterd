import { useState, useMemo } from 'react'
import { PlantedTree, Subject } from '../types'
import { getForestRank, getHealthyStudyMinutes } from '../utils/forestMilestones'
import { TreeIcon, ChartPieIcon } from './Icons'

interface ForestProps {
  trees: PlantedTree[]
  totalStudyMinutes: number
  subjects?: Subject[]
}

type PeriodFilter = 'day' | 'week' | 'month' | 'year' | 'all'

// Isometric Grid Configuration
const TILE_WIDTH = 56
const TILE_HEIGHT = 28
const CLIFF_HEIGHT = 44

// Tree Graphic SVG inside isometric tile
function IsoTreeGraphic({
  species,
  stage = 4,
  size = 54
}: {
  species: PlantedTree['species']
  stage?: number
  size?: number
}) {
  const scale = stage === 1 ? 0.45 : stage === 2 ? 0.65 : stage === 3 ? 0.85 : 1

  switch (species) {
    case 'sakura':
      return (
        <svg
          width={size * scale}
          height={size * 1.25 * scale}
          viewBox="0 0 80 100"
          fill="none"
          style={{ overflow: 'visible' }}
        >
          {/* Ground base shadow */}
          <ellipse cx="40" cy="94" rx="20" ry="8" fill="rgba(0,0,0,0.28)" />
          {/* Trunk */}
          <path
            d="M38 94 C38 75 32 60 40 45 M40 60 C48 52 54 46 56 40"
            stroke="#5c3a21"
            strokeWidth="6"
            strokeLinecap="round"
          />
          {/* Blossom clusters */}
          <circle cx="40" cy="38" r="24" fill="#f472b6" opacity="0.95" />
          <circle cx="26" cy="42" r="18" fill="#ec4899" opacity="0.9" />
          <circle cx="54" cy="42" r="18" fill="#fbcfe8" opacity="0.95" />
          <circle cx="40" cy="22" r="18" fill="#fdf2f8" opacity="0.95" />
          <circle cx="34" cy="32" r="10" fill="#ffffff" opacity="0.75" />
          {/* Petal sparkles */}
          <circle cx="18" cy="65" r="2.5" fill="#fbcfe8" />
          <circle cx="62" cy="70" r="2" fill="#f472b6" />
        </svg>
      )
    case 'pine':
      return (
        <svg
          width={size * scale}
          height={size * 1.3 * scale}
          viewBox="0 0 80 100"
          fill="none"
          style={{ overflow: 'visible' }}
        >
          <ellipse cx="40" cy="94" rx="18" ry="7" fill="rgba(0,0,0,0.28)" />
          {/* Trunk */}
          <rect x="36" y="74" width="8" height="20" rx="3" fill="#3e2723" />
          {/* Needles tiers */}
          <polygon points="40 10 16 46 64 46" fill="#1b4332" />
          <polygon points="40 28 12 64 68 64" fill="#2d6a4f" />
          <polygon points="40 48 8 82 72 82" fill="#40916c" />
          {/* Snowy/Pine highlight */}
          <polygon points="40 10 32 30 48 30" fill="#52b788" opacity="0.6" />
          <circle cx="40" cy="10" r="3" fill="#d8f3dc" />
        </svg>
      )
    case 'oak':
      return (
        <svg
          width={size * scale}
          height={size * 1.25 * scale}
          viewBox="0 0 80 100"
          fill="none"
          style={{ overflow: 'visible' }}
        >
          <ellipse cx="40" cy="94" rx="22" ry="8" fill="rgba(0,0,0,0.28)" />
          {/* Sturdy trunk */}
          <path
            d="M37 94 C37 70 30 55 24 45 M43 94 C43 70 50 55 58 45"
            stroke="#6f4e37"
            strokeWidth="7"
            strokeLinecap="round"
          />
          {/* Fluffy canopy */}
          <circle cx="40" cy="42" r="26" fill="#2d6a4f" />
          <circle cx="24" cy="42" r="20" fill="#40916c" />
          <circle cx="56" cy="42" r="20" fill="#52b788" />
          <circle cx="40" cy="24" r="20" fill="#74c69d" />
          <circle cx="34" cy="30" r="12" fill="#95d5b2" opacity="0.8" />
          {/* Golden acorn touches */}
          <circle cx="30" cy="55" r="3" fill="#e9c46a" />
          <circle cx="50" cy="52" r="3" fill="#f4a261" />
        </svg>
      )
    case 'bonsai':
      return (
        <svg
          width={size * scale}
          height={size * 1.1 * scale}
          viewBox="0 0 80 90"
          fill="none"
          style={{ overflow: 'visible' }}
        >
          <ellipse cx="40" cy="85" rx="22" ry="7" fill="rgba(0,0,0,0.28)" />
          {/* Zen ceramic pot */}
          <path
            d="M22 78 L58 78 L54 86 L26 86 Z"
            fill="#3e2723"
            stroke="#5d4037"
            strokeWidth="1.5"
          />
          {/* Twisting gnarled branch */}
          <path
            d="M40 78 C35 62 26 56 32 44 C38 34 50 36 56 28"
            stroke="#4e342e"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
          {/* Foliage cloud puffs */}
          <ellipse cx="28" cy="42" rx="14" ry="10" fill="#1b4332" />
          <ellipse cx="54" cy="32" rx="15" ry="11" fill="#2d6a4f" />
          <ellipse cx="40" cy="22" rx="13" ry="9" fill="#52b788" />
        </svg>
      )
    case 'willow':
      return (
        <svg
          width={size * scale}
          height={size * 1.25 * scale}
          viewBox="0 0 80 100"
          fill="none"
          style={{ overflow: 'visible' }}
        >
          <ellipse cx="40" cy="94" rx="20" ry="7" fill="rgba(0,0,0,0.28)" />
          {/* Trunk */}
          <path d="M40 94 L40 50" stroke="#4e342e" strokeWidth="6" strokeLinecap="round" />
          {/* Canopy and flowing tendrils */}
          <circle cx="40" cy="38" r="22" fill="#065f46" opacity="0.9" />
          <path
            d="M26 44 C22 62 20 78 22 88 M34 46 C32 66 30 82 32 92 M46 46 C48 66 50 82 48 92 M54 44 C58 62 60 78 58 88"
            stroke="#34d399"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="40" cy="30" r="15" fill="#a7f3d0" opacity="0.8" />
        </svg>
      )
    case 'maple':
      return (
        <svg
          width={size * scale}
          height={size * 1.25 * scale}
          viewBox="0 0 80 100"
          fill="none"
          style={{ overflow: 'visible' }}
        >
          <ellipse cx="40" cy="94" rx="20" ry="7" fill="rgba(0,0,0,0.28)" />
          <path d="M40 94 L40 52 M40 62 L26 48 M40 56 L54 44" stroke="#4a2c20" strokeWidth="6" strokeLinecap="round" />
          <circle cx="40" cy="38" r="24" fill="#dc2626" opacity="0.92" />
          <circle cx="24" cy="44" r="16" fill="#ea580c" opacity="0.9" />
          <circle cx="56" cy="42" r="16" fill="#f97316" opacity="0.92" />
          <circle cx="40" cy="22" r="16" fill="#fb923c" opacity="0.95" />
        </svg>
      )
    case 'cedar':
      return (
        <svg
          width={size * scale}
          height={size * 1.3 * scale}
          viewBox="0 0 80 100"
          fill="none"
          style={{ overflow: 'visible' }}
        >
          <ellipse cx="40" cy="94" rx="18" ry="7" fill="rgba(0,0,0,0.28)" />
          <rect x="36" y="74" width="8" height="20" rx="3" fill="#334155" />
          <polygon points="40 8 18 44 62 44" fill="#0284c7" />
          <polygon points="40 26 12 62 68 62" fill="#0ea5e9" />
          <polygon points="40 46 8 82 72 82" fill="#38bdf8" />
          <polygon points="40 8 30 26 50 26" fill="#e0f2fe" opacity="0.85" />
        </svg>
      )
    case 'spirit':
      return (
        <svg
          width={size * scale}
          height={size * 1.3 * scale}
          viewBox="0 0 80 100"
          fill="none"
          style={{ overflow: 'visible' }}
        >
          <ellipse cx="40" cy="94" rx="22" ry="8" fill="rgba(168,85,247,0.25)" />
          <path d="M40 94 C36 72 44 58 40 44 M40 58 L24 44 M40 56 L56 42" stroke="#e2e8f0" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="40" cy="36" r="24" fill="#7c3aed" opacity="0.85" />
          <circle cx="24" cy="40" r="16" fill="#a855f7" opacity="0.88" />
          <circle cx="56" cy="40" r="16" fill="#38bdf8" opacity="0.82" />
          <circle cx="40" cy="20" r="15" fill="#f0abfc" opacity="0.92" />
          <circle cx="40" cy="34" r="5" fill="#ffffff" opacity="0.9" />
        </svg>
      )
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 80 90" fill="none">
          <ellipse cx="40" cy="85" rx="16" ry="6" fill="rgba(0,0,0,0.25)" />
          <rect x="37" y="60" width="6" height="25" fill="#5c3a21" />
          <circle cx="40" cy="38" r="24" fill="#10b981" />
        </svg>
      )
  }
}

export function Forest({ trees, totalStudyMinutes, subjects = [] }: ForestProps) {
  // Period filter: Day, Week, Month, Year, All
  const [period, setPeriod] = useState<PeriodFilter>('month')
  // Month offset for browsing months: 0 = current month, -1 = last month, etc.
  const [monthOffset, setMonthOffset] = useState<number>(0)
  // View mode: 'island' or 'catalog'
  const [viewMode, setViewMode] = useState<'island' | 'catalog'>('island')
  // Subject filter
  const [subjectFilter, setSubjectFilter] = useState<string>('all')
  // Hovered tree for interactive tooltip
  const [hoveredTree, setHoveredTree] = useState<{
    tree: PlantedTree
    screenX: number
    screenY: number
  } | null>(null)

  // Current view date anchor
  const activeDate = useMemo(() => {
    const d = new Date()
    d.setMonth(d.getMonth() + monthOffset)
    return d
  }, [monthOffset])

  const monthLabel = useMemo(() => {
    return activeDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
  }, [activeDate])

  // Filter trees based on selected period and subject
  const filteredTrees = useMemo(() => {
    const now = new Date(activeDate)
    let base = trees
    if (period === 'day') {
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
      const endOfDay = startOfDay + 86400000
      base = trees.filter((t) => t.plantedAt >= startOfDay && t.plantedAt < endOfDay)
    } else if (period === 'week') {
      const day = now.getDay()
      const diff = now.getDate() - day + (day === 0 ? -6 : 1)
      const startOfWeek = new Date(now.setDate(diff)).setHours(0, 0, 0, 0)
      const endOfWeek = startOfWeek + 7 * 86400000
      base = trees.filter((t) => t.plantedAt >= startOfWeek && t.plantedAt < endOfWeek)
    } else if (period === 'month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime()
      base = trees.filter((t) => t.plantedAt >= startOfMonth && t.plantedAt < endOfMonth)
    } else if (period === 'year') {
      const startOfYear = new Date(now.getFullYear(), 0, 1).getTime()
      const endOfYear = new Date(now.getFullYear() + 1, 0, 1).getTime()
      base = trees.filter((t) => t.plantedAt >= startOfYear && t.plantedAt < endOfYear)
    }
    if (subjectFilter !== 'all') {
      base = base.filter((t) => t.subjectId === subjectFilter)
    }
    return base
  }, [trees, period, activeDate, subjectFilter])

  const livingTreesCount = useMemo(
    () => filteredTrees.filter((t) => t.status !== 'withered').length,
    [filteredTrees]
  )
  const witheredTreesCount = useMemo(
    () => filteredTrees.filter((t) => t.status === 'withered').length,
    [filteredTrees]
  )

  const healthyHours = useMemo(
    () => getHealthyStudyMinutes(trees, totalStudyMinutes) / 60,
    [trees, totalStudyMinutes]
  )
  const forestRank = useMemo(() => getForestRank(healthyHours), [healthyHours])

  // Calculate grid dimension for the 3D island platform
  // Ensure enough cells to fit trees with comfortable breathing room (min 6x6, max 9x9)
  const gridDim = useMemo(() => {
    const count = filteredTrees.length
    if (count <= 20) return 6
    if (count <= 42) return 7
    if (count <= 60) return 8
    return 9
  }, [filteredTrees.length])

  // Center coordinate of the island in SVG
  const islandWidth = gridDim * 2 * (TILE_WIDTH / 2) + 160
  const islandHeight = gridDim * 2 * (TILE_HEIGHT / 2) + CLIFF_HEIGHT + 140
  const originX = islandWidth / 2
  const originY = 60

  // Calculate vertex coordinates for the diamond platform
  // Right, Bottom, Left
  const rightVertex = {
    x: originX + gridDim * (TILE_WIDTH / 2),
    y: originY + gridDim * (TILE_HEIGHT / 2)
  }
  const bottomVertex = {
    x: originX,
    y: originY + 2 * gridDim * (TILE_HEIGHT / 2)
  }
  const leftVertex = {
    x: originX - gridDim * (TILE_WIDTH / 2),
    y: originY + gridDim * (TILE_HEIGHT / 2)
  }

  // Pre-assign trees to tiles organically from center outwards
  const islandTiles = useMemo(() => {
    const totalTiles = gridDim * gridDim
    // Generate tiles sorted by distance from center for organic clustering
    const center = (gridDim - 1) / 2
    const tileCoords: Array<{ col: number; row: number; dist: number }> = []

    for (let r = 0; r < gridDim; r++) {
      for (let c = 0; c < gridDim; c++) {
        const dist = Math.hypot(c - center, r - center)
        tileCoords.push({ col: c, row: r, dist })
      }
    }

    // Sort by distance from center so trees grow outward nicely
    tileCoords.sort((a, b) => a.dist - b.dist)

    const mappedTiles: Array<{
      col: number
      row: number
      tree: PlantedTree | null
      decoType: number // 0 = empty, 1 = flower, 2 = mushroom, 3 = grass tuft
      depth: number
    }> = []

    const treeList = [...filteredTrees]

    for (let i = 0; i < totalTiles; i++) {
      const coord = tileCoords[i]
      const tree = treeList[i] || null
      // Pseudo-random decoration for empty tiles based on coordinate
      const hash = Math.sin(coord.col * 17 + coord.row * 31) * 10000
      const decoType = tree ? 0 : Math.abs(hash % 10) > 7 ? 1 : Math.abs(hash % 10) > 8 ? 2 : 0

      mappedTiles.push({
        col: coord.col,
        row: coord.row,
        tree,
        decoType,
        depth: coord.col + coord.row
      })
    }

    // Sort tiles by depth (col + row) ascending for correct isometric overlapping
    return mappedTiles.sort((a, b) => a.depth - b.depth)
  }, [gridDim, filteredTrees])

  // Total Focus Minutes in filtered period (exclude withered trees)
  const periodFocusMinutes = useMemo(() => {
    return filteredTrees
      .filter((t) => t.status !== 'withered')
      .reduce((sum, t) => sum + t.durationMinutes, 0)
  }, [filteredTrees])

  const periodHours = Math.floor(periodFocusMinutes / 60)
  const periodRemMins = periodFocusMinutes % 60

  // Distribution chart data (days of month or days of week)
  const chartBars = useMemo(() => {
    if (period === 'week') {
      const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      const counts = [0, 0, 0, 0, 0, 0, 0]
      filteredTrees.forEach((t) => {
        const d = new Date(t.plantedAt).getDay()
        const idx = d === 0 ? 6 : d - 1
        counts[idx] += t.durationMinutes
      })
      const max = Math.max(...counts, 60)
      return dayNames.map((name, i) => ({
        label: name,
        minutes: counts[i],
        heightPct: Math.round((counts[i] / max) * 100)
      }))
    }

    // Default to month (4 weeks or 28-31 days bucketed into ~14 bins)
    const bins = 14
    const binCounts = new Array(bins).fill(0)
    const now = new Date(activeDate)
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()

    filteredTrees.forEach((t) => {
      const day = new Date(t.plantedAt).getDate()
      const binIdx = Math.min(bins - 1, Math.floor(((day - 1) / daysInMonth) * bins))
      binCounts[binIdx] += t.durationMinutes
    })

    const max = Math.max(...binCounts, 60)
    return binCounts.map((val, i) => ({
      label: `${Math.round(((i + 0.5) / bins) * daysInMonth)}`,
      minutes: val,
      heightPct: Math.round((val / max) * 100)
    }))
  }, [filteredTrees, period, activeDate])

  return (
    <div className="study-tab-pane forest-sanctuary-container">
      {/* =========================================================================
          TOP OVERVIEW CONTROLS (Day / Week / Month / Year Pills + Month Nav)
          ========================================================================= */}
      <div className="forest-overview-header">
        <div className="forest-title-group">
          <h2 className="forest-hero-title">Focus Forest</h2>
        </div>

        {/* Period Filter Tabs */}
        <div className="forest-period-pills">
          {(['day', 'week', 'month', 'year', 'all'] as const).map((p) => (
            <button
              key={p}
              type="button"
              className={`period-pill-btn ${period === p ? 'active' : ''}`}
              onClick={() => setPeriod(p)}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>

        {/* View Mode Toggle & Reset Button */}
        <div className="forest-view-actions">
          <div className="view-switch-pills">
            <button
              type="button"
              className={`view-switch-btn ${viewMode === 'island' ? 'active' : ''}`}
              onClick={() => setViewMode('island')}
              title="3D Island View"
            >
              Island
            </button>
            <button
              type="button"
              className={`view-switch-btn ${viewMode === 'catalog' ? 'active' : ''}`}
              onClick={() => setViewMode('catalog')}
              title="Grid View"
            >
              Grid
            </button>
          </div>
        </div>
      </div>

      {/* Date Navigation Bar (< Feb 2026 ⟲ >) */}
      <div className="forest-date-stepper-row">
        <button
          type="button"
          className="date-nav-arrow"
          onClick={() => setMonthOffset((prev) => prev - 1)}
          title="Previous Month"
        >
          ‹
        </button>
        <span className="current-date-heading">{monthLabel}</span>
        {monthOffset !== 0 && (
          <button
            type="button"
            className="date-reset-btn"
            onClick={() => setMonthOffset(0)}
            title="Reset to current month"
          >
            ⟲ Today
          </button>
        )}
        <button
          type="button"
          className="date-nav-arrow"
          onClick={() => setMonthOffset((prev) => prev + 1)}
          title="Next Month"
          disabled={monthOffset >= 0}
        >
          ›
        </button>
      </div>

      {/* Forest Rank Progress & Subject Filter Strip */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '10px 14px',
          borderRadius: '8px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          marginBottom: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: 'var(--accent-primary)',
              padding: '3px 9px',
              borderRadius: '4px',
              background: 'var(--accent-muted)'
            }}
          >
            {forestRank.current.title}
          </span>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {healthyHours.toFixed(1)}h healthy
            {forestRank.current.nextHours
              ? ` · ${(forestRank.current.nextHours - healthyHours).toFixed(1)}h to next rank`
              : ' · Max rank reached'}
          </span>
          <div
            style={{
              width: '110px',
              height: '5px',
              borderRadius: '3px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                width: `${forestRank.progressPct}%`,
                height: '100%',
                background: 'var(--accent-primary)'
              }}
            />
          </div>
        </div>

        {subjects.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`period-pill-btn ${subjectFilter === 'all' ? 'active' : ''}`}
              style={{ padding: '3px 9px', fontSize: '11px' }}
              onClick={() => setSubjectFilter('all')}
            >
              All Subjects
            </button>
            {subjects.map((sub) => (
              <button
                key={sub.id}
                type="button"
                className={`period-pill-btn ${subjectFilter === sub.id ? 'active' : ''}`}
                style={{
                  padding: '3px 9px',
                  fontSize: '11px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
                onClick={() => setSubjectFilter(sub.id)}
              >
                <span
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    backgroundColor: sub.color
                  }}
                />
                <span>{sub.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* =========================================================================
          THE 3D ISOMETRIC FLOATING MEADOW ISLAND
          ========================================================================= */}
      {viewMode === 'island' ? (
        <div className="island-viewport-stage">
          <div className="island-ambient-glow" />

          {/* SVG Canvas for the 3D Floating Island Platform */}
          <div className="island-canvas-wrapper">
            <svg
              className="isometric-island-svg"
              width={islandWidth}
              height={islandHeight}
              viewBox={`0 0 ${islandWidth} ${islandHeight}`}
            >
              <defs>
                {/* Island Cliff Gradients */}
                <linearGradient id="cliffLeftGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#4e3422" />
                  <stop offset="40%" stopColor="#3d2817" />
                  <stop offset="100%" stopColor="#24170d" />
                </linearGradient>

                <linearGradient id="cliffRightGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#3d2817" />
                  <stop offset="40%" stopColor="#2c1c0f" />
                  <stop offset="100%" stopColor="#180f08" />
                </linearGradient>

                {/* Grass Overhang Texture Filter */}
                <filter id="shadowFilter" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur in="SourceAlpha" stdDeviation="16" />
                  <feColorMatrix
                    type="matrix"
                    values="0 0 0 0 0   0 0 0 0 0   0 0 0 0 0  0 0 0 0.55 0"
                  />
                  <feOffset dx="0" dy="18" />
                  <feBlend in="SourceGraphic" in2="blurOut" mode="normal" />
                </filter>
              </defs>

              {/* 1. Deep Ambient Ground Shadow underneath floating island */}
              <ellipse
                cx={bottomVertex.x}
                cy={bottomVertex.y + CLIFF_HEIGHT + 14}
                rx={gridDim * (TILE_WIDTH / 2) + 24}
                ry={gridDim * (TILE_HEIGHT / 2) * 0.48}
                fill="rgba(0, 0, 0, 0.42)"
                filter="url(#shadowFilter)"
              />

              {/* 2. Left 3D Soil Cliff Slab (leftVertex -> bottomVertex -> bottomVertex+h -> leftVertex+h) */}
              <path
                d={`
                  M ${leftVertex.x} ${leftVertex.y}
                  L ${bottomVertex.x} ${bottomVertex.y}
                  L ${bottomVertex.x} ${bottomVertex.y + CLIFF_HEIGHT}
                  L ${leftVertex.x} ${leftVertex.y + CLIFF_HEIGHT}
                  Z
                `}
                fill="url(#cliffLeftGrad)"
              />
              {/* Left cliff geological rock sediment stripes */}
              <path
                d={`
                  M ${leftVertex.x} ${leftVertex.y + 14}
                  Q ${(leftVertex.x + bottomVertex.x) / 2} ${(leftVertex.y + bottomVertex.y) / 2 + 10} ${bottomVertex.x} ${bottomVertex.y + 14}
                `}
                stroke="#65442b"
                strokeWidth="2.5"
                fill="none"
                opacity="0.65"
              />
              <path
                d={`
                  M ${leftVertex.x} ${leftVertex.y + 28}
                  Q ${(leftVertex.x + bottomVertex.x) / 2} ${(leftVertex.y + bottomVertex.y) / 2 + 25} ${bottomVertex.x} ${bottomVertex.y + 28}
                `}
                stroke="#2a1a0e"
                strokeWidth="3"
                fill="none"
                opacity="0.8"
              />

              {/* 3. Right 3D Soil Cliff Slab (bottomVertex -> rightVertex -> rightVertex+h -> bottomVertex+h) */}
              <path
                d={`
                  M ${bottomVertex.x} ${bottomVertex.y}
                  L ${rightVertex.x} ${rightVertex.y}
                  L ${rightVertex.x} ${rightVertex.y + CLIFF_HEIGHT}
                  L ${bottomVertex.x} ${bottomVertex.y + CLIFF_HEIGHT}
                  Z
                `}
                fill="url(#cliffRightGrad)"
              />
              {/* Right cliff geological strata */}
              <path
                d={`
                  M ${bottomVertex.x} ${bottomVertex.y + 16}
                  Q ${(bottomVertex.x + rightVertex.x) / 2} ${(bottomVertex.y + rightVertex.y) / 2 + 12} ${rightVertex.x} ${rightVertex.y + 16}
                `}
                stroke="#4a311d"
                strokeWidth="2.5"
                fill="none"
                opacity="0.6"
              />

              {/* 4. Grassy Fringe / Turf Overhang edge along platform perimeter */}
              <path
                d={`
                  M ${leftVertex.x} ${leftVertex.y}
                  L ${bottomVertex.x} ${bottomVertex.y}
                  L ${rightVertex.x} ${rightVertex.y}
                `}
                stroke="#38a169"
                strokeWidth="4"
                strokeLinecap="round"
                fill="none"
              />

              {/* 5. Isometric Diamond Grass Tiles */}
              {islandTiles.map((tile) => {
                const tileCenter = {
                  x: originX + (tile.col - tile.row) * (TILE_WIDTH / 2),
                  y: originY + (tile.col + tile.row) * (TILE_HEIGHT / 2)
                }

                // Diamond 4 corners
                const pTop = `${tileCenter.x},${tileCenter.y}`
                const pRight = `${tileCenter.x + TILE_WIDTH / 2},${tileCenter.y + TILE_HEIGHT / 2}`
                const pBottom = `${tileCenter.x},${tileCenter.y + TILE_HEIGHT}`
                const pLeft = `${tileCenter.x - TILE_WIDTH / 2},${tileCenter.y + TILE_HEIGHT / 2}`

                const isEven = (tile.col + tile.row) % 2 === 0
                // Alternating lush emerald turf tones
                const grassColor = isEven ? '#40916c' : '#52b788'
                const isHovered = hoveredTree && hoveredTree.tree.id === tile.tree?.id

                return (
                  <g
                    key={`tile-${tile.col}-${tile.row}`}
                    className="iso-tile-group"
                    onMouseEnter={(e) => {
                      if (tile.tree) {
                        const rect = (e.currentTarget as SVGElement).getBoundingClientRect()
                        setHoveredTree({
                          tree: tile.tree,
                          screenX: rect.left + rect.width / 2,
                          screenY: rect.top
                        })
                      }
                    }}
                    onMouseLeave={() => setHoveredTree(null)}
                  >
                    {/* The Diamond Grass Polygon */}
                    <polygon
                      points={`${pTop} ${pRight} ${pBottom} ${pLeft}`}
                      fill={isHovered ? '#74c69d' : grassColor}
                      stroke={isHovered ? '#b7e4c7' : 'rgba(255,255,255,0.06)'}
                      strokeWidth={isHovered ? 2 : 1}
                      style={{
                        transition: 'fill 0.2s ease, stroke 0.2s ease',
                        cursor: tile.tree ? 'pointer' : 'default'
                      }}
                    />

                    {/* Decorative Nature details on empty tiles */}
                    {!tile.tree && tile.decoType === 1 && (
                      <circle
                        cx={tileCenter.x + 3}
                        cy={tileCenter.y + TILE_HEIGHT / 2 + 2}
                        r="2.5"
                        fill="#fff"
                        opacity="0.8"
                      />
                    )}
                    {!tile.tree && tile.decoType === 2 && (
                      <circle
                        cx={tileCenter.x - 4}
                        cy={tileCenter.y + TILE_HEIGHT / 2 + 1}
                        r="2"
                        fill="#fca5a5"
                        opacity="0.8"
                      />
                    )}

                    {/* Planted Tree graphic anchored to tile center */}
                    {tile.tree && (
                      <g
                        transform={`translate(${tileCenter.x - 27}, ${tileCenter.y + TILE_HEIGHT / 2 - 48})`}
                        style={{
                          filter:
                            tile.tree.status === 'withered'
                              ? 'grayscale(0.95) brightness(0.6)'
                              : isHovered
                                ? 'drop-shadow(0 0 10px rgba(198, 255, 0, 0.7))'
                                : 'none',
                          opacity: tile.tree.status === 'withered' ? 0.72 : 1,
                          transition: 'transform 0.25s ease, filter 0.25s ease',
                          cursor: 'pointer'
                        }}
                      >
                        <IsoTreeGraphic
                          species={tile.tree.species}
                          stage={tile.tree.growthStage || 4}
                          size={54}
                        />
                      </g>
                    )}
                  </g>
                )
              })}
            </svg>

            {/* Status counts at bottom right of the floating island */}
            <div className="island-corner-badges">
              <div className="corner-badge leaf-badge" title="Healthy trees planted">
                <span className="badge-num">{livingTreesCount} alive</span>
              </div>
              {witheredTreesCount > 0 && (
                <div
                  className="corner-badge"
                  style={{
                    background: 'rgba(239, 68, 68, 0.14)',
                    borderColor: 'rgba(239, 68, 68, 0.35)',
                    color: '#fca5a5'
                  }}
                  title="Withered trees from abandoned Strict Focus sessions"
                >
                  <span className="badge-num">{witheredTreesCount} withered</span>
                </div>
              )}
              <div className="corner-badge time-badge" title="Focused time">
                <span className="badge-num">
                  {periodHours}h {periodRemMins}m
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Floating Tooltip on Hovered Tree */}
          {hoveredTree && (
            <div
              className="island-hover-tooltip"
              style={{
                position: 'fixed',
                left: `${hoveredTree.screenX}px`,
                top: `${hoveredTree.screenY - 14}px`,
                transform: 'translate(-50%, -100%)'
              }}
            >
              <div className="tooltip-header">
                <span
                  className="subject-bullet"
                  style={{ backgroundColor: hoveredTree.tree.subjectColor }}
                />
                <span className="tooltip-species">
                  {hoveredTree.tree.species.charAt(0).toUpperCase() + hoveredTree.tree.species.slice(1)} tree
                  {hoveredTree.tree.status === 'withered' ? ' (WITHERED)' : ''}
                </span>
              </div>
              <div className="tooltip-subject-row">
                <span className="tooltip-subject-name">{hoveredTree.tree.subjectName}</span>
                <span className="tooltip-duration-tag">
                  {hoveredTree.tree.durationMinutes} mins
                </span>
              </div>
              <div className="tooltip-date-row">
                Planted{' '}
                {new Date(hoveredTree.tree.plantedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Alternative Catalog Grid View */
        <div className="forest-meadow-card">
          {filteredTrees.length === 0 ? (
            <div className="empty-meadow-state">
              <div className="seedling-icon-box">
                <TreeIcon size={36} color="var(--accent-primary)" />
              </div>
              <h3 className="empty-title">No trees planted in this period</h3>
              <p className="empty-subtext">
                Focus with Pomodoro or run your Stopwatch to grow your next tree!
              </p>
            </div>
          ) : (
            <div className="meadow-trees-grid">
              {filteredTrees.map((tree) => {
                const dateStr = new Date(tree.plantedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric'
                })

                return (
                  <div key={tree.id} className="planted-tree-slot">
                    <div
                      className="tree-graphic-wrap"
                      style={
                        tree.status === 'withered'
                          ? { filter: 'grayscale(0.95) brightness(0.6)', opacity: 0.72 }
                          : undefined
                      }
                    >
                      <IsoTreeGraphic
                        species={tree.species}
                        stage={tree.growthStage || 4}
                        size={68}
                      />
                    </div>
                    <div
                      className="tree-meta-pill"
                      style={{ borderColor: `${tree.subjectColor}55` }}
                    >
                      <span
                        className="subject-dot"
                        style={{ backgroundColor: tree.subjectColor }}
                      />
                      <span className="tree-subject-name">{tree.subjectName}</span>
                      <span className="tree-time-tag">{tree.durationMinutes}m</span>
                    </div>
                    <span className="tree-planted-date">{dateStr}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          FOCUSED TIME DISTRIBUTION ANALYTICS CARD (Matching Reference Image)
          ========================================================================= */}
      <div className="forest-analytics-bottom-card">
        <div className="card-header-block">
          <div className="card-title-row">
            <ChartPieIcon size={18} color="var(--accent-primary)" />
            <h3 className="card-headline">Focused Time Distribution</h3>
          </div>
          <div className="total-time-stat">
            Total focused time:{' '}
            <strong className="time-highlight">
              {periodHours} hours {periodRemMins} mins
            </strong>
          </div>
        </div>

        {/* Dynamic Bar Chart */}
        <div className="distribution-chart-wrapper">
          <div className="chart-y-axis">
            <span>{Math.max(60, Math.ceil(periodFocusMinutes / 60) * 60)}m</span>
            <span>{Math.round(Math.max(60, Math.ceil(periodFocusMinutes / 60) * 60) / 2)}m</span>
            <span>0m</span>
          </div>

          <div className="chart-bars-row">
            {chartBars.map((bar, idx) => (
              <div key={idx} className="chart-bar-col" title={`${bar.label}: ${bar.minutes}m`}>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      height: `${Math.max(bar.minutes > 0 ? 8 : 2, bar.heightPct)}%`,
                      backgroundColor:
                        bar.minutes > 0 ? 'var(--accent-primary)' : 'rgba(255,255,255,0.06)'
                    }}
                  />
                </div>
                <span className="bar-x-label">{bar.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Highlights Footer */}
        <div className="forest-card-footer">
          <div className="footer-highlight-pill">
            <span className="label">Trees in view:</span>
            <span className="val">{filteredTrees.length}</span>
          </div>
          <div className="footer-highlight-pill">
            <span className="label">Total study time:</span>
            <span className="val">{(totalStudyMinutes / 60).toFixed(1)} hrs</span>
          </div>
        </div>
      </div>
    </div>
  )
}
