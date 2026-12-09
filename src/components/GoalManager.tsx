import { useState, useEffect, useMemo } from 'react'
import { GoalItem, GoalMilestone, Subject } from '../types'
import { TargetIcon, PlusIcon, CheckIcon, SearchIcon, TrashIcon, SparklesIcon } from './Icons'

interface GoalManagerProps {
  goals?: GoalItem[]
  subjects?: Subject[]
  onChangeGoals?: (updater: (prev: GoalItem[]) => GoalItem[]) => void
  onAddActivityLog?: (type: 'task' | 'study', title: string, details?: string) => void
}

const CATEGORY_LABELS: Record<GoalItem['category'], string> = {
  'short-term': 'Short-Term',
  'long-term': 'Long-Term',
  daily: 'Daily Milestone',
  habit: 'Habit & Lifestyle',
  academic: 'Academic Study',
  career: 'Career & Projects'
}

const PRIORITY_COLORS: Record<GoalItem['priority'], { bg: string; text: string; border: string }> =
  {
    urgent: { bg: 'rgba(239, 68, 68, 0.15)', text: '#ef4444', border: 'rgba(239, 68, 68, 0.35)' },
    high: { bg: 'rgba(249, 115, 22, 0.15)', text: '#f97316', border: 'rgba(249, 115, 22, 0.35)' },
    medium: { bg: 'rgba(198, 255, 0, 0.15)', text: '#c6ff00', border: 'rgba(198, 255, 0, 0.3)' },
    low: { bg: 'rgba(148, 163, 184, 0.15)', text: '#94a3b8', border: 'rgba(148, 163, 184, 0.25)' }
  }

export function GoalManager({
  goals: extGoals,
  subjects = [],
  onChangeGoals,
  onAddActivityLog
}: GoalManagerProps) {
  // Goals loaded strictly from user data - zero mock or seeded demo data
  const [localGoals, setLocalGoals] = useState<GoalItem[]>(() => {
    try {
      const saved = localStorage.getItem('study_goals_data')
      if (saved) {
        return JSON.parse(saved)
      }
    } catch {
      // Ignore
    }
    return []
  })

  const isExternal = Array.isArray(extGoals) && typeof onChangeGoals === 'function'
  const goals = isExternal ? extGoals : localGoals
  const setGoals = (updater: (prev: GoalItem[]) => GoalItem[]) => {
    if (isExternal && onChangeGoals) {
      onChangeGoals(updater)
    } else {
      setLocalGoals(updater)
    }
  }

  // Filter & Search State
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority' | 'progress' | 'recent'>('recent')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null)

  // Form State
  const [formTitle, setFormTitle] = useState<string>('')
  const [formDesc, setFormDesc] = useState<string>('')
  const [formCategory, setFormCategory] = useState<GoalItem['category']>('short-term')
  const [formPriority, setFormPriority] = useState<GoalItem['priority']>('medium')
  const [formSubjectId, setFormSubjectId] = useState<string>('')
  const [formTargetDate, setFormTargetDate] = useState<string>('')
  const [formProgress, setFormProgress] = useState<number>(0)
  const [formMilestones, setFormMilestones] = useState<
    Array<{ id: string; title: string; completed: boolean }>
  >([])
  const [newMilestoneText, setNewMilestoneText] = useState<string>('')

  // Inline milestone adder per card
  const [inlineMilestoneInput, setInlineMilestoneInput] = useState<Record<string, string>>({})

  // Save to localStorage whenever localGoals change (when uncontrolled)
  useEffect(() => {
    if (isExternal) return
    try {
      localStorage.setItem('study_goals_data', JSON.stringify(localGoals))
    } catch {
      // Ignore
    }
  }, [localGoals, isExternal])

  // Open modal for new goal
  const handleOpenCreateModal = () => {
    setEditingGoalId(null)
    setFormTitle('')
    setFormDesc('')
    setFormCategory('short-term')
    setFormPriority('medium')
    setFormSubjectId('')
    setFormTargetDate('')
    setFormProgress(0)
    setFormMilestones([])
    setNewMilestoneText('')
    setIsModalOpen(true)
  }

  // Open modal to edit existing goal
  const handleOpenEditModal = (goal: GoalItem) => {
    setEditingGoalId(goal.id)
    setFormTitle(goal.title)
    setFormDesc(goal.description || '')
    setFormCategory(goal.category)
    setFormPriority(goal.priority)
    setFormSubjectId(goal.subjectId || '')
    setFormTargetDate(goal.targetDate || '')
    setFormProgress(goal.progress)
    setFormMilestones(goal.milestones || [])
    setNewMilestoneText('')
    setIsModalOpen(true)
  }

  // Add milestone to modal form
  const handleAddModalMilestone = () => {
    if (!newMilestoneText.trim()) return
    const newM: GoalMilestone = {
      id: `ms-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      title: newMilestoneText.trim(),
      completed: false
    }
    setFormMilestones((prev) => [...prev, newM])
    setNewMilestoneText('')
  }

  // Remove milestone from modal form
  const handleRemoveModalMilestone = (id: string) => {
    setFormMilestones((prev) => prev.filter((m) => m.id !== id))
  }

  // Save Goal (Create or Update)
  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault()
    if (!formTitle.trim()) return

    if (editingGoalId) {
      // Update
      setGoals((prev) =>
        prev.map((g) => {
          if (g.id !== editingGoalId) return g

          // If milestones exist, calculate progress from milestones
          let calculatedProgress = formProgress
          if (formMilestones.length > 0) {
            const completedCount = formMilestones.filter((m) => m.completed).length
            calculatedProgress = Math.round((completedCount / formMilestones.length) * 100)
          }

          const isCompleted = calculatedProgress >= 100

          return {
            ...g,
            title: formTitle.trim(),
            description: formDesc.trim() || undefined,
            category: formCategory,
            priority: formPriority,
            subjectId: formSubjectId || undefined,
            targetDate: formTargetDate || undefined,
            progress: calculatedProgress,
            completed: isCompleted,
            completedAt: isCompleted ? g.completedAt || Date.now() : undefined,
            milestones: formMilestones
          }
        })
      )
    } else {
      // Create new
      let initialProgress = formProgress
      if (formMilestones.length > 0) {
        const completedCount = formMilestones.filter((m) => m.completed).length
        initialProgress = Math.round((completedCount / formMilestones.length) * 100)
      }

      const isCompleted = initialProgress >= 100

      const newGoal: GoalItem = {
        id: `goal-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        title: formTitle.trim(),
        description: formDesc.trim() || undefined,
        category: formCategory,
        priority: formPriority,
        subjectId: formSubjectId || undefined,
        targetDate: formTargetDate || undefined,
        progress: initialProgress,
        completed: isCompleted,
        createdAt: Date.now(),
        completedAt: isCompleted ? Date.now() : undefined,
        milestones: formMilestones
      }

      setGoals((prev) => [newGoal, ...prev])

      if (onAddActivityLog) {
        onAddActivityLog(
          'task',
          `Created Goal: ${newGoal.title}`,
          CATEGORY_LABELS[newGoal.category]
        )
      }
    }

    setIsModalOpen(false)
  }

  // Delete Goal (inline 2-click confirm to avoid blocking dialogs)
  const handleDeleteGoal = (id: string) => {
    if (confirmDeleteId === id) {
      setGoals((prev) => prev.filter((g) => g.id !== id))
      setConfirmDeleteId(null)
    } else {
      setConfirmDeleteId(id)
    }
  }

  // Toggle Goal Full Completion
  const handleToggleComplete = (goal: GoalItem) => {
    const nextCompleted = !goal.completed
    const nextProgress = nextCompleted ? 100 : 0

    // Update all milestones as well
    const updatedMilestones = goal.milestones
      ? goal.milestones.map((m) => ({ ...m, completed: nextCompleted }))
      : []

    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== goal.id) return g
        return {
          ...g,
          completed: nextCompleted,
          progress: nextProgress,
          completedAt: nextCompleted ? Date.now() : undefined,
          milestones: updatedMilestones
        }
      })
    )

    if (nextCompleted && onAddActivityLog) {
      onAddActivityLog('task', `Completed goal: ${goal.title}`, 'Done')
    }
  }

  // Toggle Single Milestone
  const handleToggleMilestone = (goalId: string, milestoneId: string) => {
    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== goalId) return g
        const updatedMilestones = (g.milestones || []).map((m) =>
          m.id === milestoneId ? { ...m, completed: !m.completed } : m
        )

        const completedCount = updatedMilestones.filter((m) => m.completed).length
        const newProgress =
          updatedMilestones.length > 0
            ? Math.round((completedCount / updatedMilestones.length) * 100)
            : g.progress

        const isCompleted = newProgress >= 100

        return {
          ...g,
          milestones: updatedMilestones,
          progress: newProgress,
          completed: isCompleted,
          completedAt: isCompleted ? g.completedAt || Date.now() : undefined
        }
      })
    )
  }

  // Add milestone directly from goal card
  const handleAddInlineMilestone = (goalId: string) => {
    const text = (inlineMilestoneInput[goalId] || '').trim()
    if (!text) return

    const newM: GoalMilestone = {
      id: `ms-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      title: text,
      completed: false
    }

    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== goalId) return g
        const updated = [...(g.milestones || []), newM]
        const completedCount = updated.filter((m) => m.completed).length
        const newProgress = Math.round((completedCount / updated.length) * 100)

        return {
          ...g,
          milestones: updated,
          progress: newProgress,
          completed: newProgress >= 100
        }
      })
    )

    setInlineMilestoneInput((prev) => ({ ...prev, [goalId]: '' }))
  }

  // Adjust manual progress percentage
  const handleUpdateProgress = (goalId: string, val: number) => {
    const clamped = Math.max(0, Math.min(100, val))
    const isCompleted = clamped >= 100

    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== goalId) return g
        return {
          ...g,
          progress: clamped,
          completed: isCompleted,
          completedAt: isCompleted ? g.completedAt || Date.now() : undefined
        }
      })
    )
  }

  // Format date helper
  const formatDaysRemaining = (targetDateStr?: string) => {
    if (!targetDateStr) return null
    const target = new Date(targetDateStr).getTime()
    const now = new Date().setHours(0, 0, 0, 0)
    const diffDays = Math.ceil((target - now) / (1000 * 60 * 60 * 24))

    if (diffDays < 0) {
      return { text: `Overdue by ${Math.abs(diffDays)}d`, isOverdue: true }
    } else if (diffDays === 0) {
      return { text: 'Due Today', isUrgent: true }
    } else if (diffDays === 1) {
      return { text: 'Due Tomorrow', isUrgent: true }
    } else {
      return { text: `${diffDays} days left`, isOverdue: false }
    }
  }

  // Metrics computation
  const metrics = useMemo(() => {
    const total = goals.length
    const completed = goals.filter((g) => g.completed).length
    const active = total - completed
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0
    return { total, completed, active, rate }
  }, [goals])

  // Filtered & Sorted Goals
  const displayedGoals = useMemo(() => {
    let result = [...goals]

    // Category
    if (selectedCategory !== 'all') {
      result = result.filter((g) => g.category === selectedCategory)
    }

    // Subject
    if (selectedSubjectFilter !== 'all') {
      result = result.filter((g) => g.subjectId === selectedSubjectFilter)
    }

    // Status
    if (statusFilter === 'active') {
      result = result.filter((g) => !g.completed)
    } else if (statusFilter === 'completed') {
      result = result.filter((g) => g.completed)
    }

    // Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      result = result.filter(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          (g.description && g.description.toLowerCase().includes(q)) ||
          CATEGORY_LABELS[g.category].toLowerCase().includes(q)
      )
    }

    // Sort
    const priorityWeights: Record<GoalItem['priority'], number> = {
      urgent: 4,
      high: 3,
      medium: 2,
      low: 1
    }

    result.sort((a, b) => {
      if (sortBy === 'priority') {
        return priorityWeights[b.priority] - priorityWeights[a.priority]
      }
      if (sortBy === 'progress') {
        return b.progress - a.progress
      }
      if (sortBy === 'dueDate') {
        if (!a.targetDate) return 1
        if (!b.targetDate) return -1
        return new Date(a.targetDate).getTime() - new Date(b.targetDate).getTime()
      }
      return b.createdAt - a.createdAt
    })

    return result
  }, [goals, selectedCategory, selectedSubjectFilter, statusFilter, searchQuery, sortBy])

  return (
    <div className="goal-manager-view">
      {/* Top Banner Header */}
      <header className="goal-top-header">
        <div className="goal-header-left">
          <div className="goal-title-cluster">
            <div className="goal-icon-badge">
              <TargetIcon size={24} color="var(--accent-primary)" />
            </div>
            <div>
              <h1 className="goal-page-title">Goals & Milestones</h1>
              <p className="goal-page-subtitle">
                Track goals, milestone targets, and deadlines.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="btn-primary goal-create-btn"
          onClick={handleOpenCreateModal}
        >
          <PlusIcon size={18} />
          <span>New Goal</span>
        </button>
      </header>

      {/* Metrics Row */}
      <div className="goal-metrics-grid">
        <div className="goal-stat-card">
          <span className="stat-label">Total Goals</span>
          <span className="stat-value">{metrics.total}</span>
        </div>

        <div className="goal-stat-card">
          <span className="stat-label">In Progress</span>
          <span className="stat-value active-val">{metrics.active}</span>
        </div>

        <div className="goal-stat-card">
          <span className="stat-label">Completed</span>
          <div className="stat-completed-row">
            <span className="stat-value success-val">{metrics.completed}</span>
            {metrics.completed > 0 && <SparklesIcon size={18} color="var(--accent-primary)" />}
          </div>
        </div>

        <div className="goal-stat-card">
          <span className="stat-label">Completion Rate</span>
          <span className="stat-value rate-val">{metrics.rate}%</span>
          <div className="stat-rate-bar-track">
            <div className="stat-rate-bar-fill" style={{ width: `${metrics.rate}%` }} />
          </div>
        </div>
      </div>

      {/* Controls & Filter Bar */}
      <div className="goal-filter-toolbar">
        {/* Search */}
        <div className="goal-search-wrap">
          <SearchIcon size={15} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search goals by title or keyword..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="goal-search-input"
          />
        </div>

        {/* Categories */}
        <div className="goal-categories-scroll">
          <button
            type="button"
            className={`goal-cat-pill ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            All Categories
          </button>
          {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`goal-cat-pill ${selectedCategory === key ? 'active' : ''}`}
              onClick={() => setSelectedCategory(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Status & Sort */}
        <div className="goal-status-sort-row">
          <div className="goal-status-tabs">
            <button
              type="button"
              className={`status-tab-btn ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              All
            </button>
            <button
              type="button"
              className={`status-tab-btn ${statusFilter === 'active' ? 'active' : ''}`}
              onClick={() => setStatusFilter('active')}
            >
              Active
            </button>
            <button
              type="button"
              className={`status-tab-btn ${statusFilter === 'completed' ? 'active' : ''}`}
              onClick={() => setStatusFilter('completed')}
            >
              Accomplished
            </button>
          </div>

          {subjects.length > 0 && (
            <select
              value={selectedSubjectFilter}
              onChange={(e) => setSelectedSubjectFilter(e.target.value)}
              className="goal-sort-select"
              title="Filter goals by subject"
            >
              <option value="all">All Subjects</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="goal-sort-select"
            title="Sort goals by"
          >
            <option value="recent">Sort: Recently Created</option>
            <option value="dueDate">Sort: Target Date</option>
            <option value="priority">Sort: Priority Level</option>
            <option value="progress">Sort: Progress %</option>
          </select>
        </div>
      </div>

      {/* Goals Content / Cards List */}
      {displayedGoals.length === 0 ? (
        <div className="goal-empty-state">
          <div className="goal-empty-icon-wrap">
            <TargetIcon size={48} color="var(--accent-primary)" />
          </div>
          <h3>{goals.length === 0 ? 'No Goals Created Yet' : 'No Goals Matched Filters'}</h3>
          <p>
            {goals.length === 0
              ? 'Turn your ambitions into actionable milestones. Set your first target and conquer it.'
              : 'Try clearing your search query or selecting a different category filter.'}
          </p>
          {goals.length === 0 && (
            <button type="button" className="btn-primary" onClick={handleOpenCreateModal}>
              <PlusIcon size={16} />
              <span>Create Your First Goal</span>
            </button>
          )}
        </div>
      ) : (
        <div className="goal-cards-grid">
          {displayedGoals.map((goal) => {
            const pStyle = PRIORITY_COLORS[goal.priority]
            const remaining = formatDaysRemaining(goal.targetDate)
            const linkedSubject = goal.subjectId
              ? subjects.find((s) => s.id === goal.subjectId)
              : undefined

            return (
              <div key={goal.id} className={`goal-card ${goal.completed ? 'completed' : ''}`}>
                {/* Header row */}
                <div className="goal-card-top-row">
                  <div className="goal-badge-group">
                    <span
                      className="goal-priority-badge"
                      style={{
                        backgroundColor: pStyle.bg,
                        color: pStyle.text,
                        borderColor: pStyle.border
                      }}
                    >
                      {goal.priority.charAt(0).toUpperCase() + goal.priority.slice(1)}
                    </span>

                    <span className="goal-category-badge">{CATEGORY_LABELS[goal.category]}</span>

                    {linkedSubject && (
                      <span
                        className="goal-category-badge"
                        style={{
                          borderColor: `${linkedSubject.color}55`,
                          color: linkedSubject.color,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <span
                          style={{
                            width: '6px',
                            height: '6px',
                            borderRadius: '50%',
                            backgroundColor: linkedSubject.color
                          }}
                        />
                        {linkedSubject.name}
                      </span>
                    )}
                  </div>

                  <div className="goal-card-actions">
                    <button
                      type="button"
                      className={`goal-complete-check-btn ${goal.completed ? 'checked' : ''}`}
                      onClick={() => handleToggleComplete(goal)}
                      title={goal.completed ? 'Mark Incomplete' : 'Mark Accomplished'}
                    >
                      <CheckIcon size={16} />
                    </button>

                    <button
                      type="button"
                      className="goal-action-btn"
                      onClick={() => handleOpenEditModal(goal)}
                      title="Edit Goal"
                      style={{ width: 'auto', padding: '0 8px', fontSize: '11px', fontWeight: 600 }}
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      className="goal-action-btn delete"
                      onClick={() => handleDeleteGoal(goal.id)}
                      onMouseLeave={() => {
                        if (confirmDeleteId === goal.id) setConfirmDeleteId(null)
                      }}
                      title={confirmDeleteId === goal.id ? 'Click again to confirm delete' : 'Delete Goal'}
                      style={
                        confirmDeleteId === goal.id
                          ? { width: 'auto', padding: '0 8px', fontSize: '11px', fontWeight: 700, color: '#ef4444' }
                          : undefined
                      }
                    >
                      {confirmDeleteId === goal.id ? 'Confirm?' : <TrashIcon size={14} />}
                    </button>
                  </div>
                </div>

                {/* Title & Description */}
                <h3 className="goal-card-title">{goal.title}</h3>
                {goal.description && <p className="goal-card-desc">{goal.description}</p>}

                {/* Target Date Pill */}
                {goal.targetDate && (
                  <div className="goal-target-date-row">
                    <span className="target-date-label">
                      Target:{' '}
                      {new Date(goal.targetDate).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      })}
                    </span>
                    {remaining && !goal.completed && (
                      <span
                        className={`remaining-pill ${remaining.isOverdue ? 'overdue' : remaining.isUrgent ? 'urgent' : ''}`}
                      >
                        {remaining.text}
                      </span>
                    )}
                    {goal.completed && <span className="remaining-pill done">Done</span>}
                  </div>
                )}

                {/* Progress Bar & Slider */}
                <div className="goal-progress-section">
                  <div className="goal-progress-header">
                    <span className="progress-title">Progress</span>
                    <span className="progress-val-text">{goal.progress}%</span>
                  </div>

                  <div className="goal-progress-bar-track">
                    <div
                      className="goal-progress-bar-fill"
                      style={{
                        width: `${goal.progress}%`,
                        backgroundColor: goal.completed ? '#10b981' : 'var(--accent-primary)'
                      }}
                    />
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={goal.progress}
                    onChange={(e) => handleUpdateProgress(goal.id, parseInt(e.target.value, 10))}
                    className="goal-slider-scrubber"
                    title="Slide to update progress"
                  />
                </div>

                {/* Sub-Milestones Checklist */}
                <div className="goal-milestones-box">
                  <div className="milestones-header">
                    <span className="milestones-title">
                      Milestones ({goal.milestones?.filter((m) => m.completed).length || 0}/
                      {goal.milestones?.length || 0})
                    </span>
                  </div>

                  {goal.milestones && goal.milestones.length > 0 && (
                    <div className="milestones-list">
                      {goal.milestones.map((m) => (
                        <div
                          key={m.id}
                          className={`milestone-item ${m.completed ? 'completed' : ''}`}
                          onClick={() => handleToggleMilestone(goal.id, m.id)}
                        >
                          <div className={`milestone-checkbox ${m.completed ? 'checked' : ''}`}>
                            {m.completed && <CheckIcon size={12} />}
                          </div>
                          <span className="milestone-text">{m.title}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Inline quick add milestone */}
                  <div className="inline-add-milestone">
                    <input
                      type="text"
                      placeholder="Add milestone step..."
                      value={inlineMilestoneInput[goal.id] || ''}
                      onChange={(e) =>
                        setInlineMilestoneInput((prev) => ({
                          ...prev,
                          [goal.id]: e.target.value
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddInlineMilestone(goal.id)
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleAddInlineMilestone(goal.id)}
                      title="Add step"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      {isModalOpen && (
        <div className="goal-modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="goal-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="goal-modal-header">
              <h3>{editingGoalId ? 'Edit Goal' : 'Create New Goal'}</h3>
              <button
                type="button"
                className="goal-modal-close-btn"
                onClick={() => setIsModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveGoal} className="goal-modal-form">
              <div className="form-group">
                <label>Goal Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Complete Linear Algebra Problem Set"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows={2}
                  placeholder="Notes or milestone details for this goal..."
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as any)}
                    className="goal-modal-select"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {subjects.length > 0 && (
                  <div className="form-group">
                    <label>Subject (Optional)</label>
                    <select
                      value={formSubjectId}
                      onChange={(e) => setFormSubjectId(e.target.value)}
                      className="goal-modal-select"
                    >
                      <option value="">No Linked Subject</option>
                      {subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>Priority Level</label>
                <div className="goal-modal-priority-chips">
                  {[
                    { key: 'urgent', label: 'Urgent', color: '#ef4444' },
                    { key: 'high', label: 'High', color: '#f59e0b' },
                    { key: 'medium', label: 'Medium', color: '#eab308' },
                    { key: 'low', label: 'Low', color: '#94a3b8' }
                  ].map((p) => {
                    const isSelected = formPriority === p.key
                    return (
                      <button
                        key={p.key}
                        type="button"
                        className={`priority-chip-selector ${isSelected ? 'active' : ''}`}
                        style={{
                          borderColor: isSelected ? p.color : 'rgba(255, 255, 255, 0.1)',
                          backgroundColor: isSelected ? `${p.color}22` : 'rgba(255, 255, 255, 0.04)',
                          color: isSelected ? p.color : 'var(--text-muted)'
                        }}
                        onClick={() => setFormPriority(p.key as any)}
                      >
                        <span
                          className="priority-selector-dot"
                          style={{ backgroundColor: p.color }}
                        />
                        <span>{p.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Target Completion Date</label>
                  <input
                    type="date"
                    value={formTargetDate}
                    onChange={(e) => setFormTargetDate(e.target.value)}
                    className="goal-modal-date-picker"
                  />
                </div>

                <div className="form-group">
                  <label>Current Progress: {formProgress}%</label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={formProgress}
                    onChange={(e) => setFormProgress(parseInt(e.target.value, 10))}
                    className="modal-slider"
                  />
                </div>
              </div>

              {/* Sub-Milestones Checklist in Modal */}
              <div className="form-group">
                <label>Sub-Milestones (Checklist Steps)</label>
                <div className="modal-milestone-add-row">
                  <input
                    type="text"
                    placeholder="e.g. Complete Problem Sets 1-5"
                    value={newMilestoneText}
                    onChange={(e) => setNewMilestoneText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddModalMilestone()
                      }
                    }}
                    className="goal-modal-milestone-input"
                  />
                  <button
                    type="button"
                    className="btn-secondary goal-modal-add-step-btn"
                    onClick={handleAddModalMilestone}
                  >
                    <PlusIcon size={14} />
                    <span>Add Step</span>
                  </button>
                </div>

                {formMilestones.length > 0 && (
                  <div className="modal-milestones-preview">
                    {formMilestones.map((m) => (
                      <div key={m.id} className="modal-ms-pill">
                        <span>{m.title}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveModalMilestone(m.id)}
                          title="Remove"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="goal-modal-footer">
                <button
                  type="button"
                  className="btn-secondary goal-modal-cancel-btn"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary goal-modal-submit-btn">
                  <CheckIcon size={15} />
                  <span>{editingGoalId ? 'Save Changes' : 'Create Goal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
