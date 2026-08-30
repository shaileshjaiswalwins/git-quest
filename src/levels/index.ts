import { resetRepo, writeFile } from '../lib/git-engine'
import { runGitCommand } from '../lib/git-commands'
import type { Level, LevelContext } from './types'
import { ADVANCED_LEVELS } from './advanced'

async function readFile(ctx: LevelContext, path: string): Promise<string> {
  try {
    const raw = await ctx.fs.promises.readFile(`${ctx.dir}/${path}`, 'utf8')
    return typeof raw === 'string' ? raw : new TextDecoder().decode(raw as Uint8Array)
  } catch {
    return ''
  }
}

export const LEVELS: Level[] = [
  {
    id: 'first-commit',
    chapter: 'Chapter 1: The Basics',
    order: 1,
    title: 'First Commit',
    story:
      "There's a file sitting in your working directory called quest.md, and git doesn't know about it yet. Create your first save point so it's safely part of your quest log's history.",
    metaphorLabel: 'Save point → git commit',
    hints: [
      "A commit happens in two steps: first you tell git which changes to include, then you save them.",
      "Stage the file with git add, then create the save point with git commit and a short message.",
      'git add quest.md, then git commit -m "some message"',
    ],
    parMoves: 2,
    firstCommandSuggestion: 'git add quest.md',
    async setup() {
      await resetRepo()
      await writeFile('quest.md', '# The Quest\n\nA new adventure begins.\n')
    },
    async checkWin(ctx) {
      const log = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir }).catch(() => [])
      if (log.length < 1) return false
      const matrix = await ctx.git.statusMatrix({ fs: ctx.fs, dir: ctx.dir })
      const entry = matrix.find(([filepath]) => filepath === 'quest.md')
      if (!entry) return false
      const [, head, workdir, stage] = entry
      return head === 1 && workdir === 1 && stage === 1
    },
  },

  {
    id: 'second-commit',
    chapter: 'Chapter 1: The Basics',
    order: 2,
    title: 'Second Commit',
    story:
      'quest.md already has one save point behind it. Someone (you, five minutes from now) edited the file — the change is sitting in your working directory, unsaved. Create a second save point, then run git log and watch history grow by one.',
    metaphorLabel: 'Save point → git commit',
    hints: [
      'A save point only captures what you explicitly hand it — editing a file alone changes nothing in history yet.',
      "Stage the edited file again with git add, then commit again. Each commit is a full snapshot, not a diff.",
      'git add quest.md, then git commit -m "some message", then git log to confirm',
    ],
    parMoves: 2,
    async setup() {
      await resetRepo()
      await writeFile('quest.md', '# The Quest\n\nA new adventure begins.\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Start the quest log"')
      await writeFile(
        'quest.md',
        '# The Quest\n\nA new adventure begins.\n\n## Chapter 1\n\nYou find a sword.\n'
      )
    },
    async checkWin(ctx) {
      const log = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir }).catch(() => [])
      if (log.length < 2) return false
      const matrix = await ctx.git.statusMatrix({ fs: ctx.fs, dir: ctx.dir })
      const entry = matrix.find(([filepath]) => filepath === 'quest.md')
      if (!entry) return false
      const [, head, workdir, stage] = entry
      return head === 1 && workdir === 1 && stage === 1
    },
  },

  {
    id: 'branching',
    chapter: 'Chapter 2: Parallel Timelines',
    order: 3,
    title: 'Branching',
    story:
      "You want to try something risky with the sword mechanic without wrecking main. Open a parallel timeline called sword-upgrade, move onto it, and save a change there. Main won't see any of it until you say so.",
    metaphorLabel: 'Parallel timeline → git branch',
    milestone: 'first-branch',
    hints: [
      'You need a brand new timeline to work in, separate from main, and you need to be standing on it.',
      'One command both creates the timeline and switches you onto it in a single shot.',
      'git checkout -b sword-upgrade, then edit sword.md, git add sword.md, git commit -m "message"',
    ],
    parMoves: 4,
    async setup() {
      await resetRepo()
      await writeFile('sword.md', '# Sword\n\nDamage: 5\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Add starter sword"')
    },
    async checkWin(ctx) {
      const branches = await ctx.git.listBranches({ fs: ctx.fs, dir: ctx.dir })
      const current = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      if (!current || current === 'main') return false
      if (!branches.includes(current) || !branches.includes('main')) return false
      const branchLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: current }).catch(() => [])
      const mainLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => [])
      return branchLog.length > mainLog.length
    },
  },

  {
    id: 'merging',
    chapter: 'Chapter 2: Parallel Timelines',
    order: 4,
    title: 'Merging',
    story:
      "The sword-upgrade timeline turned out fine — damage is now 12 and nobody died. Time to bring it back into main so the rest of the game can see it — let the two timelines rejoin.",
    metaphorLabel: 'Timelines rejoining → git merge',
    milestone: 'first-merge',
    hints: [
      'You need to be standing on the timeline that should receive the changes before you bring the other one in.',
      'Switch to main first, then pull sword-upgrade into it.',
      'git checkout main, then git merge sword-upgrade',
    ],
    parMoves: 2,
    async setup() {
      await resetRepo()
      await writeFile('sword.md', '# Sword\n\nDamage: 5\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Add starter sword"')
      await runGitCommand('git checkout -b sword-upgrade')
      await writeFile('sword.md', '# Sword\n\nDamage: 12\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Sharpen the sword"')
      await runGitCommand('git checkout main')
    },
    async checkWin(ctx) {
      const current = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      if (current !== 'main') return false
      const mainLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => [])
      const branchLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'sword-upgrade' }).catch(() => [])
      if (branchLog.length === 0) return false
      const mainOids = new Set(mainLog.map((c) => c.oid))
      return mainOids.has(branchLog[0].oid)
    },
  },

  {
    id: 'detached-head',
    chapter: 'Chapter 3: Time Travel',
    order: 5,
    title: 'Detached HEAD',
    story:
      "Something's wrong with the sword three save points back and you need to look at it directly. Travel to that old commit by its hash — you'll be unmoored in time, no timeline holding your spot. Then find your way back to main.",
    metaphorLabel: 'Unmoored in time → detached HEAD',
    hints: [
      'You’ll need the exact save point to jump to first — something lists every commit with its hash.',
      'git log shows the hashes; git checkout <hash> jumps you there directly, off any timeline.',
      'git log to find the hash, git checkout <hash> to go there, git checkout main to come back',
    ],
    parMoves: 2,
    async setup() {
      await resetRepo()
      await writeFile('sword.md', '# Sword\n\nDamage: 5\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Add starter sword"')
      await writeFile('sword.md', '# Sword\n\nDamage: 8\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Slight upgrade"')
      await writeFile('sword.md', '# Sword\n\nDamage: 12\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Sharpen further"')
    },
    async checkWin(ctx) {
      const current = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      return current === 'main'
    },
  },

  {
    id: 'basic-conflict',
    chapter: 'Chapter 3: Time Travel',
    order: 6,
    title: 'Two Cooks',
    story:
      "You renamed the sword's damage line on main while a teammate, on their own timeline, added a note about its weight to the same file. Neither of you touched the other's line — but git still has to weave both changes together. Merge shield-notes into main and see the file carry both edits at once.",
    metaphorLabel: 'Timelines rejoining → git merge',
    milestone: 'first-conflict',
    hints: [
      'Same move as any merge: be on the timeline that should receive the change, then bring the other one in.',
      'git checkout main, then git merge shield-notes.',
      'git checkout main, then git merge shield-notes — open sword.md after, both lines should be there',
    ],
    parMoves: 2,
    async setup() {
      await resetRepo()
      await writeFile('sword.md', '# Sword\n\nDamage: 5\nWeight: unknown\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Add starter sword"')
      await runGitCommand('git checkout -b shield-notes')
      await writeFile('sword.md', '# Sword\n\nDamage: 5\nWeight: 3kg\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Note the weight"')
      await runGitCommand('git checkout main')
      await writeFile('sword.md', '# Sword\n\nDamage: 5 (base)\nWeight: unknown\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Clarify damage is base value"')
    },
    async checkWin(ctx) {
      const current = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      if (current !== 'main') return false
      const mainLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => [])
      if (mainLog.length === 0) return false
      const tip = mainLog[0]
      if ((tip.commit.parent?.length ?? 0) < 2) return false
      const content = await readFile(ctx, 'sword.md')
      return content.includes('5 (base)') && content.includes('3kg')
    },
  },

  ...ADVANCED_LEVELS,
]
