export type LevelCompletions = Record<string, { stars: 1 | 2 | 3 }>

const PROGRESS_KEY = 'git-quest-progress'
const LEGACY_PROGRESS_KEY = 'git-quest-completed'
const MILESTONES_KEY = 'git-quest-seen-milestones'

/** Loads completions, migrating the old flat completedIds[] shape (1 star each) if present. */
export function loadCompletions(): LevelCompletions {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY)
    if (raw) return JSON.parse(raw) as LevelCompletions
    const legacyRaw = localStorage.getItem(LEGACY_PROGRESS_KEY)
    if (legacyRaw) {
      const ids = JSON.parse(legacyRaw) as string[]
      const migrated: LevelCompletions = {}
      for (const id of ids) migrated[id] = { stars: 1 }
      return migrated
    }
    return {}
  } catch {
    return {}
  }
}

export function saveCompletions(completions: LevelCompletions) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(completions))
  } catch {
    // ignore storage errors
  }
}

export function loadSeenMilestones(): string[] {
  try {
    const raw = localStorage.getItem(MILESTONES_KEY)
    return raw ? (JSON.parse(raw) as string[]) : []
  } catch {
    return []
  }
}

export function saveSeenMilestones(ids: string[]) {
  try {
    localStorage.setItem(MILESTONES_KEY, JSON.stringify(ids))
  } catch {
    // ignore storage errors
  }
}

/** Stars from a clean-solve signal: commands issued since setup() vs. the level's par. */
export function computeStars(commandCount: number, parMoves: number | undefined): 1 | 2 | 3 {
  if (!parMoves || commandCount <= parMoves) return 3
  if (commandCount <= parMoves + 2) return 2
  return 1
}
