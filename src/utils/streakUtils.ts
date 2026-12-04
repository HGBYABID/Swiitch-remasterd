import { StreakSettings, StudySession } from '../types'

export interface StreakStats {
  currentStreak: number
  longestStreak: number
  availableShields: number
  usedShieldDates: string[]
  shieldSavedYesterday: boolean
  isTodayRestDay: boolean
  activeDaysCount: number
  daysUntilNextShield: number
}

export function formatLocalYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function computeStreakStats(
  sessions: StudySession[],
  settings: StreakSettings = { restDays: [] }
): StreakStats {
  if (sessions.length === 0) {
    const today = new Date()
    const restSet = new Set(settings.restDays || [])
    return {
      currentStreak: 0,
      longestStreak: 0,
      availableShields: 0,
      usedShieldDates: [],
      shieldSavedYesterday: false,
      isTodayRestDay: restSet.has(today.getDay()),
      activeDaysCount: 0,
      daysUntilNextShield: 7
    }
  }

  const restDaysSet = new Set(settings.restDays || [])
  const activeDaySet = new Set<string>()
  let minTime = Infinity

  for (const s of sessions) {
    if (s.durationMinutes <= 0) continue
    const d = new Date(s.timestamp)
    activeDaySet.add(formatLocalYMD(d))
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    if (dayStart < minTime) minTime = dayStart
  }

  if (activeDaySet.size === 0 || !Number.isFinite(minTime)) {
    const today = new Date()
    return {
      currentStreak: 0,
      longestStreak: 0,
      availableShields: 0,
      usedShieldDates: [],
      shieldSavedYesterday: false,
      isTodayRestDay: restDaysSet.has(today.getDay()),
      activeDaysCount: 0,
      daysUntilNextShield: 7
    }
  }

  const today = new Date()
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const todayYmd = formatLocalYMD(todayStart)
  const yesterdayDate = new Date(todayStart)
  yesterdayDate.setDate(yesterdayDate.getDate() - 1)
  const yesterdayYmd = formatLocalYMD(yesterdayDate)

  let runActiveDays = 0
  let longestStreak = 0
  let shields = 0
  let activeSinceLastShield = 0
  const usedShieldDates: string[] = []

  const cursor = new Date(minTime)
  while (cursor.getTime() <= todayStart.getTime()) {
    const ymd = formatLocalYMD(cursor)

    if (activeDaySet.has(ymd)) {
      runActiveDays += 1
      activeSinceLastShield += 1
      if (activeSinceLastShield >= 7) {
        activeSinceLastShield = 0
        shields = Math.min(3, shields + 1)
      }
      if (runActiveDays > longestStreak) {
        longestStreak = runActiveDays
      }
    } else if (ymd !== todayYmd && runActiveDays > 0) {
      if (restDaysSet.has(cursor.getDay())) {
        // Scheduled rest day preserves streak without spending a shield
      } else if (shields > 0) {
        shields -= 1
        usedShieldDates.push(ymd)
      } else {
        runActiveDays = 0
        activeSinceLastShield = 0
      }
    }

    cursor.setDate(cursor.getDate() + 1)
  }

  return {
    currentStreak: runActiveDays,
    longestStreak,
    availableShields: shields,
    usedShieldDates,
    shieldSavedYesterday: usedShieldDates.includes(yesterdayYmd),
    isTodayRestDay: restDaysSet.has(todayStart.getDay()),
    activeDaysCount: activeDaySet.size,
    daysUntilNextShield: shields >= 3 ? 0 : 7 - activeSinceLastShield
  }
}
