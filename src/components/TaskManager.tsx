import { useState, useMemo, type FormEvent } from 'react'
import { TaskItem, Subject } from '../types'
import {
  TasksIcon,
  CalendarIcon,
  ClockIcon,
  PlusIcon,
  CheckIcon,
  TrashIcon,
  XIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlayIcon
} from './Icons'

interface TaskManagerProps {
  tasks: TaskItem[]
  subjects: Subject[]
  onAddTask: (task: Omit<TaskItem, 'id' | 'createdAt'>) => void
  onToggleTask: (taskId: string) => void
  onDeleteTask: (taskId: string) => void
  onChangeTaskCount: (taskId: string, delta: number) => void
  onFocusTask?: (task: TaskItem) => void
}

type TimeFilter = 'day' | 'week' | 'month' | 'year'
type StatusFilter = 'all' | 'pending' | 'completed'

export function TaskManager({
  tasks,
  subjects,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onChangeTaskCount,
  onFocusTask
}: TaskManagerProps) {
  // Current active date reference
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })

  // Calendar month/year navigation state
  const [calendarMonth, setCalendarMonth] = useState<number>(() => new Date().getMonth())
  const [calendarYear, setCalendarYear] = useState<number>(() => new Date().getFullYear())

  // Filters
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('day')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all')

  // Time-Block Modal State
  const [timeBlockModalDate, setTimeBlockModalDate] = useState<string | null>(null)

  // New Task form state
  const [newTaskTitle, setNewTaskTitle] = useState<string>('')
  const [newTaskSubjectId, setNewTaskSubjectId] = useState<string>(subjects[0]?.id || '')
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high'>('medium')
  const [newTaskStart, setNewTaskStart] = useState<string>('09:00')
  const [newTaskEnd, setNewTaskEnd] = useState<string>('10:00')
  const [newTaskTargetCount, setNewTaskTargetCount] = useState<string>('')
  const [newTaskCountUnit, setNewTaskCountUnit] = useState<string>('reps')

  // Helper date conversions
  const parseYMD = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number)
    return new Date(y, m - 1, d)
  }

  const formatYMD = (d: Date) => {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  const formatReadableDate = (ymd: string) => {
    const date = parseYMD(ymd)
    if (Number.isNaN(date.getTime())) return ymd
    return date.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    })
  }

  // Filter tasks based on timeFilter, statusFilter, subjectFilter
  const filteredTasks = useMemo(() => {
    const targetDate = parseYMD(selectedDate)

    return tasks.filter((task) => {
      // 1. Status Filter
      if (statusFilter === 'pending' && task.completed) return false
      if (statusFilter === 'completed' && !task.completed) return false

      // 2. Subject Filter
      if (selectedSubjectFilter !== 'all' && task.subjectId !== selectedSubjectFilter) return false

      // 3. Time Filter
      const taskDate = parseYMD(task.date)

      if (timeFilter === 'day') {
        return task.date === selectedDate
      } else if (timeFilter === 'week') {
        // Find week boundaries (Monday to Sunday)
        const dayOfWeek = (targetDate.getDay() + 6) % 7 // Monday = 0, Sunday = 6
        const weekStart = new Date(targetDate)
        weekStart.setDate(targetDate.getDate() - dayOfWeek)
        weekStart.setHours(0, 0, 0, 0)

        const weekEnd = new Date(weekStart)
        weekEnd.setDate(weekStart.getDate() + 6)
        weekEnd.setHours(23, 59, 59, 999)

        return taskDate.getTime() >= weekStart.getTime() && taskDate.getTime() <= weekEnd.getTime()
      } else if (timeFilter === 'month') {
        return (
          taskDate.getFullYear() === targetDate.getFullYear() &&
          taskDate.getMonth() === targetDate.getMonth()
        )
      } else if (timeFilter === 'year') {
        return taskDate.getFullYear() === targetDate.getFullYear()
      }

      return true
    })
  }, [tasks, timeFilter, statusFilter, selectedSubjectFilter, selectedDate])

  // Aggregate Metrics (100% real user data)
  const totalTasksCount = tasks.length
  const completedTasksCount = tasks.filter((t) => t.completed).length
  const pendingTasksCount = totalTasksCount - completedTasksCount
  const completionRate =
    totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0

  // Calendar Grid computation
  const calendarDays = useMemo(() => {
    const firstDay = new Date(calendarYear, calendarMonth, 1)
    const lastDay = new Date(calendarYear, calendarMonth + 1, 0)
    const daysInMonth = lastDay.getDate()

    // 0 = Sunday, 1 = Monday, ... convert to Monday=0
    const startDayOffset = (firstDay.getDay() + 6) % 7

    const cells: Array<{
      dateStr: string
      dayNum: number
      isCurrentMonth: boolean
      isToday: boolean
      taskCount: number
    }> = []

    // Previous month padding
    const prevMonthLastDay = new Date(calendarYear, calendarMonth, 0).getDate()
    for (let i = startDayOffset - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i
      const prevDate = new Date(calendarYear, calendarMonth - 1, dayNum)
      const dateStr = formatYMD(prevDate)
      const count = tasks.filter((t) => t.date === dateStr).length

      cells.push({
        dateStr,
        dayNum,
        isCurrentMonth: false,
        isToday: false,
        taskCount: count
      })
    }

    const todayStr = formatYMD(new Date())

    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const curDate = new Date(calendarYear, calendarMonth, i)
      const dateStr = formatYMD(curDate)
      const count = tasks.filter((t) => t.date === dateStr).length

      cells.push({
        dateStr,
        dayNum: i,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        taskCount: count
      })
    }

    // Next month padding to fill 35 or 42 cells
    const remaining = (7 - (cells.length % 7)) % 7
    for (let i = 1; i <= remaining; i++) {
      const nextDate = new Date(calendarYear, calendarMonth + 1, i)
      const dateStr = formatYMD(nextDate)
      const count = tasks.filter((t) => t.date === dateStr).length

      cells.push({
        dateStr,
        dayNum: i,
        isCurrentMonth: false,
        isToday: false,
        taskCount: count
      })
    }

    return cells
  }, [calendarYear, calendarMonth, tasks])

  // Calendar Navigation Handlers
  const handlePrevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11)
      setCalendarYear((y) => y - 1)
    } else {
      setCalendarMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0)
      setCalendarYear((y) => y + 1)
    } else {
      setCalendarMonth((m) => m + 1)
    }
  }

  const handleGoToday = () => {
    const now = new Date()
    setCalendarMonth(now.getMonth())
    setCalendarYear(now.getFullYear())
    setSelectedDate(formatYMD(now))
  }

  // Handle Quick Add Task
  const handleCreateTask = (e: FormEvent, targetDate?: string) => {
    e.preventDefault()
    if (!newTaskTitle.trim()) return

    const targetCount = Math.min(1_000_000, Math.max(0, Math.floor(Number(newTaskTargetCount) || 0)))

    onAddTask({
      title: newTaskTitle.trim(),
      completed: false,
      priority: newTaskPriority,
      subjectId: newTaskSubjectId || undefined,
      date: targetDate || selectedDate,
      startTime: newTaskStart || undefined,
      endTime: newTaskEnd || undefined,
      targetCount: targetCount > 0 ? targetCount : undefined,
      currentCount: targetCount > 0 ? 0 : undefined,
      countUnit: targetCount > 0 ? newTaskCountUnit.trim().slice(0, 24) || 'reps' : undefined
    })

    setNewTaskTitle('')
    setNewTaskTargetCount('')
  }

  const adjustTaskCount = (task: TaskItem, delta: number) => {
    if (!task.targetCount) return
    onChangeTaskCount(task.id, delta)
  }

  // Get tasks for the timeBlockModalDate
  const modalDateTasks = useMemo(() => {
    if (!timeBlockModalDate) return []
    return tasks
      .filter((t) => t.date === timeBlockModalDate)
      .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99'))
  }, [tasks, timeBlockModalDate])

  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ]

  return (
    <div className="task-manager-view">
      {/* Top Banner Stats */}
      <div className="tasks-hero-banner">
        <div className="tasks-hero-left">
          <h2 className="tasks-hero-title">Tasks</h2>
          <p className="tasks-hero-subtitle">
            Plan tasks and focus blocks.
          </p>
        </div>

        <div className="tasks-stats-row">
          <div className="task-stat-card">
            <span className="stat-label">Total Tasks</span>
            <span className="stat-number">{totalTasksCount}</span>
          </div>
          <div className="task-stat-card">
            <span className="stat-label">Pending</span>
            <span className="stat-number pending">{pendingTasksCount}</span>
          </div>
          <div className="task-stat-card">
            <span className="stat-label">Completed</span>
            <span className="stat-number completed">{completedTasksCount}</span>
          </div>
          <div className="task-stat-card">
            <span className="stat-label">Completion</span>
            <span className="stat-number accent">{completionRate}%</span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout: Left To-Do List + Filters, Right Full Calendar */}
      <div className="tasks-main-grid">
        {/* LEFT COLUMN: Filters, Quick Add, and To-Do List */}
        <div className="tasks-left-column">
          {/* Filter Bar (Day, Week, Month, Year) */}
          <div className="tasks-filter-bar">
            <div className="filter-time-group">
              {(['day', 'week', 'month', 'year'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`time-filter-btn ${timeFilter === mode ? 'active' : ''}`}
                  onClick={() => setTimeFilter(mode)}
                >
                  {mode === 'day' ? 'Day' : mode === 'week' ? 'Week' : mode === 'month' ? 'Month' : 'Year'}
                </button>
              ))}
            </div>

            <div className="filter-status-group">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="task-select-dropdown"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
              </select>

              <select
                value={selectedSubjectFilter}
                onChange={(e) => setSelectedSubjectFilter(e.target.value)}
                className="task-select-dropdown"
              >
                <option value="all">All Subjects</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Add Task Card */}
          <form className="task-add-card" onSubmit={(e) => handleCreateTask(e)}>
            <div className="task-add-inputs-row">
              <input
                type="text"
                placeholder="Add a task..."
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                className="task-title-input"
              />
              <button type="submit" className="task-submit-btn" disabled={!newTaskTitle.trim()}>
                <PlusIcon size={16} />
                <span>Add</span>
              </button>
            </div>

            <div className="task-add-options-row">
              <div className="opt-item">
                <ClockIcon size={14} color="var(--text-muted)" />
                <input
                  type="time"
                  value={newTaskStart}
                  onChange={(e) => setNewTaskStart(e.target.value)}
                  className="time-input-field"
                  title="Start time"
                />
                <span className="time-sep">to</span>
                <input
                  type="time"
                  value={newTaskEnd}
                  onChange={(e) => setNewTaskEnd(e.target.value)}
                  className="time-input-field"
                  title="End time"
                />
              </div>

              <div className="opt-item">
                <select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as 'low' | 'medium' | 'high')}
                  className="task-opt-select"
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                </select>
              </div>

              <div className="opt-item">
                <select
                  value={newTaskSubjectId}
                  onChange={(e) => setNewTaskSubjectId(e.target.value)}
                  className="task-opt-select"
                >
                  <option value="">No Subject</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="opt-item task-count-opt">
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  step={1}
                  value={newTaskTargetCount}
                  onChange={(e) => setNewTaskTargetCount(e.target.value)}
                  className="time-input-field task-count-input"
                  placeholder="Count"
                  title="Optional target count, e.g. 25 push-ups"
                />
                <input
                  type="text"
                  maxLength={24}
                  value={newTaskCountUnit}
                  onChange={(e) => setNewTaskCountUnit(e.target.value)}
                  className="time-input-field task-count-unit"
                  placeholder="reps"
                  title="Unit for the count"
                />
              </div>
            </div>
          </form>

          {/* Current Date / Period Header */}
          <div className="task-list-header">
            <span className="task-list-title">
              {timeFilter === 'day'
                ? `Tasks for ${formatReadableDate(selectedDate)}`
                : timeFilter === 'week'
                  ? `Week of ${formatReadableDate(selectedDate)}`
                  : timeFilter === 'month'
                    ? `Monthly Tasks (${monthNames[calendarMonth]} ${calendarYear})`
                    : `Yearly Tasks (${calendarYear})`}
            </span>
            <span className="task-list-count">
              {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}
            </span>
          </div>

          {/* Task Items List */}
          <div className="task-items-scroll-list">
            {filteredTasks.length === 0 ? (
              <div className="task-empty-state">
                <TasksIcon size={40} color="var(--text-muted)" />
                <h4>No Tasks Found</h4>
                <p>
                  No tasks recorded for this filter. Add a task above or click any date on the
                  calendar to plan by hours and minutes.
                </p>
              </div>
            ) : (
              filteredTasks.map((task) => {
                const sub = subjects.find((s) => s.id === task.subjectId)
                return (
                  <div
                    key={task.id}
                    className={`task-row-card ${task.completed ? 'is-completed' : ''}`}
                  >
                    <button
                      type="button"
                      className={`task-checkbox ${task.completed ? 'checked' : ''}`}
                      onClick={() => onToggleTask(task.id)}
                      title={task.completed ? 'Mark pending' : 'Mark completed'}
                    >
                      {task.completed && <CheckIcon size={13} color="#000000" />}
                    </button>

                    <div className="task-info-cluster">
                      <span className="task-text">{task.title}</span>
                      <div className="task-meta-tags">
                        {task.date && (
                          <span className="meta-tag date-tag">
                            <CalendarIcon size={11} />
                            <span>{formatReadableDate(task.date)}</span>
                          </span>
                        )}

                        {task.startTime && (
                          <span className="meta-tag time-tag">
                            <ClockIcon size={11} />
                            <span>
                              {task.startTime}
                              {task.endTime ? ` - ${task.endTime}` : ''}
                            </span>
                          </span>
                        )}

                        {sub && (
                          <span
                            className="meta-tag subject-tag"
                            style={{
                              borderColor: `${sub.color}55`,
                              color: sub.color
                            }}
                          >
                            <span className="dot" style={{ backgroundColor: sub.color }} />
                            <span>{sub.name}</span>
                          </span>
                        )}

                        <span className={`meta-tag priority-tag priority-${task.priority}`}>
                          {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
                        </span>

                        {typeof task.loggedMinutes === 'number' && task.loggedMinutes > 0 && (
                          <span className="meta-tag time-tag font-mono">
                            {task.loggedMinutes}m focused
                          </span>
                        )}
                      </div>
                    </div>

                    {typeof task.targetCount === 'number' && task.targetCount > 0 && (
                      <div
                        className="task-count-controls"
                        role="group"
                        aria-label={`Task count in ${task.countUnit || 'reps'}`}
                      >
                        <button
                          type="button"
                          className="task-count-step"
                          onClick={() => adjustTaskCount(task, -1)}
                          disabled={(task.currentCount || 0) <= 0}
                          title="Decrease count"
                        >
                          −
                        </button>
                        <span className="task-count-readout font-mono">
                          {task.currentCount || 0}
                          <span className="task-count-total">/{task.targetCount}</span>
                          <span className="task-count-unit-text">{task.countUnit || 'reps'}</span>
                        </span>
                        <button
                          type="button"
                          className="task-count-step"
                          onClick={() => adjustTaskCount(task, 1)}
                          disabled={(task.currentCount || 0) >= task.targetCount}
                          title="Increase count"
                        >
                          +
                        </button>
                      </div>
                    )}

                    {onFocusTask && !task.completed && (
                      <button
                        type="button"
                        className="task-delete-btn"
                        onClick={() => onFocusTask(task)}
                        title="Start focus timer on this task"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        <PlayIcon size={14} />
                      </button>
                    )}

                    <button
                      type="button"
                      className="task-delete-btn"
                      onClick={() => onDeleteTask(task.id)}
                      title="Delete task"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Interactive Calendar */}
        <div className="tasks-right-column">
          <div className="calendar-card">
            {/* Calendar Controls */}
            <div className="calendar-header">
              <div className="calendar-title-wrap">
                <CalendarIcon size={18} color="var(--accent-primary)" />
                <h3 className="calendar-month-title">
                  {monthNames[calendarMonth]} {calendarYear}
                </h3>
              </div>

              <div className="calendar-nav-buttons">
                <button
                  type="button"
                  className="cal-nav-btn"
                  onClick={handleGoToday}
                  title="Jump to today"
                >
                  Today
                </button>
                <button
                  type="button"
                  className="cal-nav-btn icon-only"
                  onClick={handlePrevMonth}
                  title="Previous month"
                >
                  <ChevronLeftIcon size={16} />
                </button>
                <button
                  type="button"
                  className="cal-nav-btn icon-only"
                  onClick={handleNextMonth}
                  title="Next month"
                >
                  <ChevronRightIcon size={16} />
                </button>
              </div>
            </div>

            {/* Days of week header */}
            <div className="calendar-weekdays-row">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <span key={d} className="calendar-weekday-cell">
                  {d}
                </span>
              ))}
            </div>

            {/* Calendar Days Grid */}
            <div className="calendar-days-grid">
              {calendarDays.map((cell, idx) => {
                const isSelected = cell.dateStr === selectedDate

                return (
                  <div
                    key={`${cell.dateStr}_${idx}`}
                    className={`calendar-day-cell ${
                      !cell.isCurrentMonth ? 'other-month' : ''
                    } ${cell.isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => {
                      setSelectedDate(cell.dateStr)
                      setTimeBlockModalDate(cell.dateStr)
                    }}
                    title={`Click to open time-block planning for ${cell.dateStr}`}
                  >
                    <span className="cal-day-num">{cell.dayNum}</span>

                    {cell.taskCount > 0 && (
                      <span className="cal-task-badge">
                        {cell.taskCount} {cell.taskCount === 1 ? 'task' : 'tasks'}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="calendar-footer-hint">
              <span>Click any date to schedule time blocks</span>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          TIME-BLOCK PLANNING MODAL (Opened upon clicking any date)
          ========================================================================= */}
      {timeBlockModalDate && (
        <div className="timeblock-modal-backdrop" onClick={() => setTimeBlockModalDate(null)}>
          <div className="timeblock-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="timeblock-modal-header">
              <div className="modal-title-cluster">
                <ClockIcon size={20} color="var(--accent-primary)" />
                <div>
                  <h3 className="modal-title">Time-Block Planning</h3>
                  <p className="modal-subtitle">
                    Schedule tasks by specific hours and minutes for {timeBlockModalDate}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="modal-close-icon-btn"
                onClick={() => setTimeBlockModalDate(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            {/* Modal Body: Add Time-block Form & Hourly Schedule */}
            <div className="timeblock-modal-body">
              {/* Add Time Block Form */}
              <form
                className="timeblock-form"
                onSubmit={(e) => {
                  handleCreateTask(e, timeBlockModalDate)
                }}
              >
                <h4 className="form-section-title">Add Time Block</h4>
                <div className="form-row-grid">
                  <div className="form-group span-2">
                    <label>Task / Activity Title</label>
                    <input
                      type="text"
                      placeholder="e.g. Calculus Problem Set 4"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      className="timeblock-input"
                      autoFocus
                    />
                  </div>

                  <div className="form-group">
                    <label>Start Time (Hour:Min)</label>
                    <input
                      type="time"
                      value={newTaskStart}
                      onChange={(e) => setNewTaskStart(e.target.value)}
                      className="timeblock-input"
                    />
                  </div>

                  <div className="form-group">
                    <label>End Time (Hour:Min)</label>
                    <input
                      type="time"
                      value={newTaskEnd}
                      onChange={(e) => setNewTaskEnd(e.target.value)}
                      className="timeblock-input"
                    />
                  </div>

                  <div className="form-group">
                    <label>Subject</label>
                    <select
                      value={newTaskSubjectId}
                      onChange={(e) => setNewTaskSubjectId(e.target.value)}
                      className="timeblock-select"
                    >
                      <option value="">No Subject</option>
                      {subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Priority</label>
                    <select
                      value={newTaskPriority}
                      onChange={(e) =>
                        setNewTaskPriority(e.target.value as 'low' | 'medium' | 'high')
                      }
                      className="timeblock-select"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>

                <div className="form-submit-row">
                  <button
                    type="submit"
                    className="cinema-pill-btn primary"
                    disabled={!newTaskTitle.trim()}
                  >
                    <PlusIcon size={14} />
                    <span>Schedule Time Block</span>
                  </button>
                </div>
              </form>

              {/* Day Time-Block Schedule List */}
              <div className="timeblock-schedule-section">
                <h4 className="form-section-title">
                  Scheduled Blocks for {timeBlockModalDate} ({modalDateTasks.length})
                </h4>

                {modalDateTasks.length === 0 ? (
                  <div className="timeblock-empty-state">
                    <ClockIcon size={32} color="var(--text-muted)" />
                    <p>No time blocks scheduled for this date yet.</p>
                  </div>
                ) : (
                  <div className="timeblock-cards-list">
                    {modalDateTasks.map((t) => {
                      const sub = subjects.find((s) => s.id === t.subjectId)
                      return (
                        <div
                          key={t.id}
                          className={`timeblock-card ${t.completed ? 'completed' : ''}`}
                        >
                          <div className="tb-time-col">
                            <span className="tb-start">{t.startTime || 'Anytime'}</span>
                            {t.endTime && <span className="tb-end">to {t.endTime}</span>}
                          </div>

                          <div className="tb-content-col">
                            <span className="tb-title">{t.title}</span>
                            <div className="tb-tags">
                              {sub && (
                                <span
                                  className="sub-pill"
                                  style={{
                                    borderColor: `${sub.color}66`,
                                    color: sub.color
                                  }}
                                >
                                  {sub.name}
                                </span>
                              )}
                              <span className={`prio-pill ${t.priority}`}>
                                {t.priority.charAt(0).toUpperCase() + t.priority.slice(1)}
                              </span>
                            </div>
                          </div>

                          <div className="tb-actions-col">
                            {onFocusTask && !t.completed && (
                              <button
                                type="button"
                                className="tb-check-btn"
                                onClick={() => {
                                  setTimeBlockModalDate(null)
                                  onFocusTask(t)
                                }}
                                title="Start focus on this block"
                                style={{ color: 'var(--accent-primary)' }}
                              >
                                <PlayIcon size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              className={`tb-check-btn ${t.completed ? 'checked' : ''}`}
                              onClick={() => onToggleTask(t.id)}
                              title={t.completed ? 'Mark pending' : 'Mark complete'}
                            >
                              <CheckIcon size={14} />
                            </button>
                            <button
                              type="button"
                              className="tb-delete-btn"
                              onClick={() => onDeleteTask(t.id)}
                              title="Delete block"
                            >
                              <TrashIcon size={14} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
