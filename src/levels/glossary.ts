/** Single source of truth for plain-English + metaphor explanations of git jargon.
 *  Consumed by the GlossaryTerm popover and by AutoGlossary text-scanning. */
export interface GlossaryEntry {
  /** The git term itself, canonical casing for display. */
  term: string
  /** One short, jargon-free sentence explaining what it actually does. */
  plain: string
  /** The save-points-and-timelines metaphor phrase for this term. */
  metaphor: string
}

export const GLOSSARY: Record<string, GlossaryEntry> = {
  commit: {
    term: 'commit',
    plain: 'A saved snapshot of every file in your project at this moment.',
    metaphor: 'Save point',
  },
  branch: {
    term: 'branch',
    plain: 'A separate line of history you can work in without touching the others.',
    metaphor: 'Parallel timeline',
  },
  merge: {
    term: 'merge',
    plain: 'Combines the changes from one branch into another.',
    metaphor: 'Timelines rejoining',
  },
  head: {
    term: 'HEAD',
    plain: 'A pointer to where you are right now in the project’s history.',
    metaphor: 'Your current position in time',
  },
  stage: {
    term: 'stage',
    plain: 'The holding area for changes you’ve marked to go into the next commit.',
    metaphor: 'Things ready to be saved',
  },
  detached: {
    term: 'detached HEAD',
    plain: 'You’re looking at an old commit directly, not on any branch, so new commits here won’t be kept unless you make a branch for them.',
    metaphor: 'Unmoored in time — no timeline is holding your spot',
  },
  conflict: {
    term: 'conflict',
    plain: 'Two branches changed the same lines differently, so git needs you to say which change wins.',
    metaphor: 'Two timelines disagree',
  },
  rebase: {
    term: 'rebase',
    plain: 'Replays your branch’s commits on top of another branch’s latest state, one by one.',
    metaphor: 'Rewriting your timeline to branch off from a later point',
  },
  stash: {
    term: 'stash',
    plain: 'Temporarily sets aside changes you’re not ready to commit, so your working directory is clean again.',
    metaphor: 'Tucking unfinished work into a pocket outside time',
  },
  'cherry-pick': {
    term: 'cherry-pick',
    plain: 'Copies one specific commit from another branch onto your current branch.',
    metaphor: 'Pulling a single save point out of one timeline into another',
  },
  tag: {
    term: 'tag',
    plain: 'A permanent, named label on one specific commit — often used to mark a release.',
    metaphor: 'A named landmark on the timeline',
  },
  reset: {
    term: 'reset',
    plain: 'Moves your branch (and optionally the stage and working files) back to an earlier commit.',
    metaphor: 'Rewinding to an earlier save point',
  },
  remote: {
    term: 'remote',
    plain: 'A named pointer to another copy of this repository, usually shared with others.',
    metaphor: 'A shared copy of the timeline, elsewhere',
  },
  push: {
    term: 'push',
    plain: 'Sends your local commits up to a remote so it matches your history.',
    metaphor: 'Sending your timeline to a shared copy',
  },
  pull: {
    term: 'pull',
    plain: 'Downloads a remote\'s new commits and merges them into your current branch, in one step.',
    metaphor: 'Downloading and merging in a shared copy\'s changes',
  },
  fetch: {
    term: 'fetch',
    plain: 'Downloads a remote\'s new commits without touching your current branch — you decide what to do with them after.',
    metaphor: 'Downloading a shared copy\'s changes without merging them yet',
  },
  clone: {
    term: 'clone',
    plain: 'Creates a full, independent local copy of a repository, history and all.',
    metaphor: 'A full independent copy of the timeline',
  },
  reflog: {
    term: 'reflog',
    plain: 'A record of every place your branch pointer has stood recently, even ones no longer reachable from git log.',
    metaphor: 'A hidden logbook of every place your position-pointer has ever stood',
  },
}

export type GlossaryKey = keyof typeof GLOSSARY
