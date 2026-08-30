import { resetRepo, writeFile } from '../lib/git-engine'
import { runGitCommand } from '../lib/git-commands'
import type { Level, LevelContext } from './types'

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
      "There's a file sitting in your working directory called quest.md, and git doesn't know about it yet. Get it into history.",
    hint: 'git add quest.md, then git commit -m "some message"',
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
      'quest.md already has one commit behind it. Someone (you, five minutes from now) edited the file — the change is sitting in your working directory. Commit it too, then run git log and watch history grow by one.',
    hint: 'Edit isn\'t enough on its own — git add the file again, then git commit. Each commit is a snapshot, not a diff.',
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
      "You want to try something risky with the sword mechanic without wrecking main. Make a branch called sword-upgrade, move onto it, and commit a change there. Main won't see it until you say so.",
    hint: 'git checkout -b sword-upgrade creates the branch and switches to it in one shot. Then edit, add, commit as usual.',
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
      "The sword-upgrade branch turned out fine — damage is now 12 and nobody died. Time to bring it back into main so the rest of the game can see it.",
    hint: 'Switch back with git checkout main, then git merge sword-upgrade.',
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
      "Something's wrong with the sword three commits back and you need to look at it directly. Check out that old commit by its hash — you're not on a branch anymore, just floating at that point in history. Then find your way back to main.",
    hint: "git log to find the hash, git checkout <hash> to go there, git checkout main to come back. If you commit while detached, that work has no branch holding onto it.",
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
      "You renamed the sword's damage line on main while a teammate, on their own branch, added a note about its weight to the same file. Neither of you touched the other's line — but git still has to weave both changes together. Merge shield-notes into main and see the file carry both edits at once.",
    hint: 'git checkout main, then git merge shield-notes. Open sword.md after — both lines should be there.',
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
]
