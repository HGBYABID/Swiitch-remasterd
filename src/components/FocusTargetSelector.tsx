import { GoalItem, TaskItem } from '../types'
import { TargetIcon, TasksIcon } from './Icons'

interface FocusTargetSelectorProps {
  tasks?: TaskItem[]
  goals?: GoalItem[]
  selectedTaskId?: string
  selectedGoalId?: string
  onSelectTask?: (taskId: string) => void
  onSelectGoal?: (goalId: string) => void
  compact?: boolean
}

export function FocusTargetSelector({
  tasks = [],
  goals = [],
  selectedTaskId = '',
  selectedGoalId = '',
  onSelectTask,
  onSelectGoal,
  compact = false
}: FocusTargetSelectorProps) {
  const pendingTasks = tasks.filter((t) => !t.completed || t.id === selectedTaskId)
  const activeGoals = goals.filter((g) => !g.completed || g.id === selectedGoalId)

  if (!onSelectTask && !onSelectGoal) return null
  if (pendingTasks.length === 0 && activeGoals.length === 0) return null

  return (
    <div
      className={`focus-target-selector ${compact ? 'compact' : ''}`}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: compact ? '6px' : '10px',
        marginTop: compact ? '6px' : '4px'
      }}
    >
      {onSelectTask && pendingTasks.length > 0 && (
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: compact ? '3px 8px' : '5px 10px',
            borderRadius: '6px',
            background: selectedTaskId ? 'var(--accent-muted)' : 'var(--bg-surface)',
            border: `1px solid ${selectedTaskId ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
            fontSize: compact ? '11px' : '12px',
            color: 'var(--text-main)'
          }}
        >
          <TasksIcon
            size={compact ? 12 : 13}
            color={selectedTaskId ? 'var(--accent-primary)' : 'var(--text-muted)'}
          />
          <select
            value={selectedTaskId}
            onChange={(e) => onSelectTask(e.target.value)}
            aria-label="Link focus session to task"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'inherit',
              fontSize: 'inherit',
              outline: 'none',
              maxWidth: compact ? '150px' : '210px',
              cursor: 'pointer'
            }}
          >
            <option value="" style={{ background: 'var(--bg-card)', color: 'var(--text-main)' }}>
              No Task Linked
            </option>
            {pendingTasks.map((t) => (
              <option
                key={t.id}
                value={t.id}
                style={{ background: 'var(--bg-card)', color: 'var(--text-main)' }}
              >
                {t.title}
                {t.loggedMinutes ? ` (${t.loggedMinutes}m)` : ''}
              </option>
            ))}
          </select>
        </label>
      )}

      {onSelectGoal && activeGoals.length > 0 && (
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: compact ? '3px 8px' : '5px 10px',
            borderRadius: '6px',
            background: selectedGoalId ? 'var(--accent-muted)' : 'var(--bg-surface)',
            border: `1px solid ${selectedGoalId ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
            fontSize: compact ? '11px' : '12px',
            color: 'var(--text-main)'
          }}
        >
          <TargetIcon
            size={compact ? 12 : 13}
            color={selectedGoalId ? 'var(--accent-primary)' : 'var(--text-muted)'}
          />
          <select
            value={selectedGoalId}
            onChange={(e) => onSelectGoal(e.target.value)}
            aria-label="Link focus session to goal"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'inherit',
              fontSize: 'inherit',
              outline: 'none',
              maxWidth: compact ? '140px' : '200px',
              cursor: 'pointer'
            }}
          >
            <option value="" style={{ background: 'var(--bg-card)', color: 'var(--text-main)' }}>
              No Goal Linked
            </option>
            {activeGoals.map((g) => (
              <option
                key={g.id}
                value={g.id}
                style={{ background: 'var(--bg-card)', color: 'var(--text-main)' }}
              >
                {g.title} ({g.progress}%)
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
