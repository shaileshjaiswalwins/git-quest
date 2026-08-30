import { git, getFs, REPO_DIR } from '../lib/git-engine'
import { runGitCommand } from '../lib/git-commands'

/** Everything a level's setup/checkWin functions need to touch the repo. */
export interface LevelContext {
  git: typeof git
  fs: ReturnType<typeof getFs>
  dir: typeof REPO_DIR
  runGitCommand: typeof runGitCommand
}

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
  /** A nudge toward the solution, shown if the player asks for it. */
  hint: string
  /** Seeds the repo into the level's starting state. */
  setup: (ctx: LevelContext) => Promise<void>
  /** Inspects live repo state to decide whether the player solved the level. */
  checkWin: (ctx: LevelContext) => Promise<boolean>
}
