import type { SongPlayRecord } from '../types'

/**
 * Local, deterministic listening recommendations.
 *
 * There is no model and no network call here: the suggestions come straight
 * from play counts and listen time already stored on the device. The only
 * randomness is a day-seeded rotation so the exploration slot changes without
 * being different on every render.
 */

export interface ListeningRecommendation {
  id: string
  label: string
  query: string
  reason: string
  kind: 'artist' | 'genre' | 'explore'
}

const EXPLORATION_POOL = [
  'Ambient Piano',
  'Lofi Hip Hop Study',
  'Classical Focus',
  'Acoustic Guitar',
  'Jazz Trio',
  'Synthwave',
  'Video Game OST',
  'Soul and Funk',
  'Indian Classical',
  'Nature Sounds',
  'Bossa Nova',
  'Chamber Music'
]

interface WeightedEntry {
  name: string
  plays: number
  minutes: number
  score: number
}

function accumulate(
  records: SongPlayRecord[],
  pick: (record: SongPlayRecord) => string | undefined
): WeightedEntry[] {
  const totals = new Map<string, { plays: number; seconds: number }>()
  for (const record of records) {
    const name = pick(record)?.trim()
    if (!name) continue
    const key = name.toLowerCase()
    const current = totals.get(key) || { plays: 0, seconds: 0 }
    current.plays += Math.max(0, record.playCount || 0)
    current.seconds += Math.max(0, record.totalListenSeconds || 0)
    totals.set(key, current)
  }

  return Array.from(totals.entries())
    .map(([key, value]) => {
      const minutes = value.seconds / 60
      return {
        name: key,
        plays: value.plays,
        minutes,
        // Plays matter, but a long, deliberate listen counts for more than a
        // skipped track. Both terms stay bounded so one huge number cannot
        // dominate the whole list.
        score: value.plays + Math.min(20, minutes / 4)
      }
    })
    .filter((entry) => entry.plays > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
}

function displayName(records: SongPlayRecord[], key: string, field: 'genre' | 'artist'): string {
  for (const record of records) {
    const value = record[field]
    if (value && value.trim().toLowerCase() === key) return value.trim()
  }
  return key
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function daySeed(): number {
  const now = new Date()
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate()
}

function hashString(value: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export function buildListeningRecommendations(
  records: SongPlayRecord[],
  limit = 4
): ListeningRecommendation[] {
  const usable = records.filter(
    (record) =>
      (record.playCount || 0) > 0 ||
      (record.totalListenSeconds || 0) > 0
  )

  const artists = accumulate(usable, (record) => record.artist)
  const genres = accumulate(usable, (record) => record.genre)

  const recommendations: ListeningRecommendation[] = []
  const seenQueries = new Set<string>()

  const push = (item: ListeningRecommendation) => {
    const key = item.query.trim().toLowerCase()
    if (!key || seenQueries.has(key)) return
    seenQueries.add(key)
    recommendations.push(item)
  }

  for (const genre of genres.slice(0, 2)) {
    const name = displayName(usable, genre.name, 'genre')
    push({
      id: `genre-${genre.name}`,
      label: name,
      query: name,
      reason:
        genre.plays === 1
          ? 'From a genre you played once'
          : `From a genre you played ${genre.plays} times`,
      kind: 'genre'
    })
  }

  for (const artist of artists.slice(0, 2)) {
    const name = displayName(usable, artist.name, 'artist')
    push({
      id: `artist-${artist.name}`,
      label: name,
      query: name,
      reason:
        artist.plays === 1
          ? 'An artist you played once'
          : `An artist you played ${artist.plays} times`,
      kind: 'artist'
    })
  }

  const known = new Set(
    [...artists.slice(0, 4), ...genres.slice(0, 4)].map((entry) => entry.name)
  )
  const totalPlays = usable.reduce((sum, record) => sum + (record.playCount || 0), 0)
  const pool = EXPLORATION_POOL.filter(
    (entry) => !known.has(entry.toLowerCase())
  )
  const candidates = pool.length > 0 ? pool : EXPLORATION_POOL
  const start = hashString(`${daySeed()}:${totalPlays}`) % candidates.length

  for (let offset = 0; offset < candidates.length && recommendations.length < limit; offset += 1) {
    const label = candidates[(start + offset) % candidates.length]
    push({
      id: `explore-${label.toLowerCase().replace(/\s+/g, '-')}`,
      label,
      query: label,
      reason:
        usable.length > 0
          ? 'Something outside your usual rotation'
          : offset === 0
            ? 'A calm place to start'
            : 'A different direction',
      kind: 'explore'
    })
  }

  return recommendations.slice(0, limit)
}
