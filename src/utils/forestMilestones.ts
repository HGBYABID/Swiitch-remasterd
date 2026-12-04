import { PlantedTree, TreeSpecies } from '../types'

export interface TreeCatalogOption {
  species: TreeSpecies
  name: string
  unlockHours: number
  badge: string
}

export interface ForestRank {
  title: string
  minHours: number
  nextHours: number | null
}

export const TREE_CATALOG: TreeCatalogOption[] = [
  { species: 'sakura', name: 'Sakura', unlockHours: 0, badge: 'Starter' },
  { species: 'pine', name: 'Evergreen Pine', unlockHours: 0, badge: 'Starter' },
  { species: 'oak', name: 'Golden Oak', unlockHours: 0, badge: 'Starter' },
  { species: 'bonsai', name: 'Zen Bonsai', unlockHours: 0, badge: 'Starter' },
  { species: 'willow', name: 'Glowing Willow', unlockHours: 0, badge: 'Starter' },
  { species: 'maple', name: 'Crimson Maple', unlockHours: 5, badge: '5h Unlock' },
  { species: 'cedar', name: 'Frost Cedar', unlockHours: 15, badge: '15h Unlock' },
  { species: 'spirit', name: 'Spirit Tree', unlockHours: 30, badge: '30h Unlock' }
]

export const FOREST_RANKS: ForestRank[] = [
  { title: 'Seedling Keeper', minHours: 0, nextHours: 2 },
  { title: 'Sprout Tend', minHours: 2, nextHours: 10 },
  { title: 'Grove Architect', minHours: 10, nextHours: 25 },
  { title: 'Elder Woods', minHours: 25, nextHours: 50 },
  { title: 'Sanctuary Master', minHours: 50, nextHours: 100 },
  { title: 'Mythic Canopy', minHours: 100, nextHours: null }
]

export function getHealthyStudyMinutes(trees: PlantedTree[], fallbackMinutes: number): number {
  const fromTrees = trees
    .filter((t) => t.status !== 'withered')
    .reduce((acc, t) => acc + t.durationMinutes, 0)
  return Math.max(fallbackMinutes, fromTrees)
}

export function getForestRank(totalHours: number): {
  current: ForestRank
  progressPct: number
} {
  let current = FOREST_RANKS[0]
  for (const rank of FOREST_RANKS) {
    if (totalHours >= rank.minHours) current = rank
  }
  if (!current.nextHours) {
    return { current, progressPct: 100 }
  }
  const span = current.nextHours - current.minHours
  const pct = Math.max(0, Math.min(100, Math.round(((totalHours - current.minHours) / span) * 100)))
  return { current, progressPct: pct }
}

export function isTreeUnlocked(species: TreeSpecies, totalHours: number): boolean {
  const item = TREE_CATALOG.find((t) => t.species === species)
  if (!item) return true
  return totalHours >= item.unlockHours
}
