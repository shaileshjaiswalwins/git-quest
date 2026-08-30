import { git, getFs, REPO_DIR } from '../lib/git-engine'
import { runGitCommand } from '../lib/git-commands'

/** Everything a level's setup/checkWin functions need to touch the repo. */
export interface LevelContext {
  git: typeof git
  fs: ReturnType<typeof getFs>
  dir: typeof REPO_DIR
  runGitCommand: typeof runGitCommand
}

/** A 3-tier hint progression: soft nudge, near-answer, literal command. */
export type HintTiers = [string, string, string]

export interface Level {
  /** Stable slug, used as a routing key and progress-save key. */
  id: string
  /** Chapter/grouping name shown in the level select UI. */
  chapter: string
  /** Position within the chapter, ascending. */
  order: number
  title: string
  /** 1-3 sentences of flavor text. Concrete and specific, no filler. */
  story: string
  /** Progressive hints shown if the player asks: [nudge, near-answer, literal command]. */
  hints: HintTiers
  /** Short "Metaphor → git command" tag line shown under the objective title. */
  metaphorLabel?: string
  /** Par command count for a clean 3-star solve (commands issued since setup()). */
  parMoves?: number
  /** First-time-only milestone name (e.g. "first-branch") for a distinct celebration. */
  milestone?: string
  /** Level-1-only literal scaffold: a command to suggest typing, click-to-fill. */
  firstCommandSuggestion?: string
  /** Seeds the repo into the level's starting state. */
  setup: (ctx: LevelContext) => Promise<void>
  /** Inspects live repo state to decide whether the player solved the level. */
  checkWin: (ctx: LevelContext) => Promise<boolean>
}
