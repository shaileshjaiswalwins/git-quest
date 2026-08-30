// Advanced-level content (workstream B of the parity pass).
//
// ASSUMPTIONS made against workstream A's not-yet-landed interface (see design
// spec section A). These levels are written against the CONTRACT described
// there, not against code that exists in this checkout yet:
//   - `git-commands.ts` gains real `checkout --ours/--theirs`, `remote add/-v`,
//     `push`, `pull`, `fetch`, `clone <name> <dir>`, and `reflog` subcommands.
//   - `git merge` on a genuine same-line conflict leaves the repo in a
//     resolvable "mid-conflict" state (via ConflictEditor or `--ours/--theirs`)
//     rather than throwing uncaught, and a successful post-resolution `commit`
//     produces a normal 2-parent merge commit.
//   - `git push`/`git fetch`/`git pull` maintain a standard remote-tracking
//     ref `refs/remotes/<name>/<branch>` locally, matching real git.
//   - `git clone <remote> <dir>` mounts the new working copy at an absolute
//     sibling path `/${dir}` in the same LightningFS instance (e.g.
//     `git clone origin my-copy` -> `/my-copy`), so checkWin can inspect it
//     directly via `ctx.git.log({ fs: ctx.fs, dir: '/my-copy' })`.
// If integration lands a different shape for any of these, only this file's
// setup()/checkWin() bodies for the affected levels need to change — level
// ids, story/hints/metaphor content stay valid regardless.

import { resetRepo, writeFile, getFs, REPO_DIR, git as rawGit } from '../lib/git-engine'
import { runGitCommand } from '../lib/git-commands'
import type { Level, LevelContext } from './types'

async function readFile(ctx: LevelContext, path: string, dir: string = ctx.dir): Promise<string> {
  try {
    const raw = await ctx.fs.promises.readFile(`${dir}/${path}`, 'utf8')
    return typeof raw === 'string' ? raw : new TextDecoder().decode(raw as Uint8Array)
  } catch {
    return ''
  }
}

// Module-scoped scratch state for levels whose win-condition depends on a
// value captured during setup() (an oid that setup() itself makes hard to
// find afterward). Keyed by level id so re-running setup() is idempotent.
const scratch: Record<string, string> = {}

export const ADVANCED_LEVELS: Level[] = [
  // ---------------------------------------------------------------------
  // Chapter 4: Collisions
  // ---------------------------------------------------------------------
  {
    id: 'real-merge-conflict',
    chapter: 'Chapter 4: Collisions',
    order: 7,
    title: 'Two Cooks, One Line',
    story:
      "This time it's not two different lines — you and a teammate on raid-notes both rewrote the exact same damage line on sword.md, differently. Git can't guess which one you want. Merge raid-notes into main, resolve the disagreement, then finish the merge with a commit.",
    metaphorLabel: 'Two timelines disagree → git merge conflict',
    milestone: 'first-real-conflict',
    hints: [
      "Merging will stop and tell you sword.md is conflicted — that's expected, not a failure. You get to choose which version wins.",
      'Use git checkout --ours sword.md or git checkout --theirs sword.md to pick a side, or edit the file by hand — then stage it.',
      'git checkout main, git merge raid-notes, then git checkout --theirs sword.md (or --ours, or hand-edit), git add sword.md, git commit -m "resolve conflict"',
    ],
    parMoves: 5,
    async setup() {
      await resetRepo()
      await writeFile('sword.md', '# Sword\n\nDamage: 5\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Add starter sword"')
      await runGitCommand('git checkout -b raid-notes')
      await writeFile('sword.md', '# Sword\n\nDamage: 20\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Raid drop buffs damage to 20"')
      await runGitCommand('git checkout main')
      await writeFile('sword.md', '# Sword\n\nDamage: 8\n')
      await runGitCommand('git add sword.md')
      await runGitCommand('git commit -m "Balance pass: damage to 8"')
    },
    async checkWin(ctx) {
      const current = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      if (current !== 'main') return false
      const mainLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => [])
      if (mainLog.length === 0) return false
      const tip = mainLog[0]
      if ((tip.commit.parent?.length ?? 0) < 2) return false
      const matrix = await ctx.git.statusMatrix({ fs: ctx.fs, dir: ctx.dir })
      const entry = matrix.find(([filepath]) => filepath === 'sword.md')
      if (!entry) return false
      const [, head, workdir, stage] = entry
      if (!(head === 1 && workdir === 1 && stage === 1)) return false
      const content = await readFile(ctx, 'sword.md')
      return content.includes('Damage: 20') || content.includes('Damage: 8')
    },
  },

  {
    id: 'rescue-mission',
    chapter: 'Chapter 4: Collisions',
    order: 8,
    title: 'Rescue Mission',
    story:
      "Someone panicked and ran git reset --hard on an old save point — quest.md just lost its two most recent chapters and they look gone from git log. They aren't actually deleted yet, just unreachable. Find where your position-pointer has been and bring the branch back to where it was.",
    metaphorLabel: 'A logbook of every place HEAD has stood → git reflog',
    hints: [
      'git log only shows commits reachable from where you are now — but reflog remembers every place your branch has pointed, even spots you just fell off of.',
      'git reflog lists recent HEAD movements with their hashes; a reset --hard shows the oid you were at right before it happened.',
      'git reflog to find the oid from before the reset, then git reset --hard <that oid>',
    ],
    parMoves: 2,
    async setup() {
      await resetRepo()
      await writeFile('quest.md', '# The Quest\n\nChapter 1: You find a sword.\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Chapter 1"')
      await writeFile('quest.md', '# The Quest\n\nChapter 1: You find a sword.\nChapter 2: You find a shield.\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Chapter 2"')
      await writeFile(
        'quest.md',
        '# The Quest\n\nChapter 1: You find a sword.\nChapter 2: You find a shield.\nChapter 3: You slay the dragon.\n',
      )
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Chapter 3"')
      const log = await rawGit.log({ fs: getFs(), dir: REPO_DIR }).catch(() => [])
      scratch['rescue-mission'] = log[0]?.oid ?? ''
      const firstOid = log[log.length - 1]?.oid
      if (firstOid) await runGitCommand(`git reset --hard ${firstOid}`)
    },
    async checkWin(ctx) {
      const target = scratch['rescue-mission']
      if (!target) return false
      const branch = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      if (!branch) return false
      const oid = await ctx.git.resolveRef({ fs: ctx.fs, dir: ctx.dir, ref: branch }).catch(() => null)
      return oid === target
    },
  },

  // ---------------------------------------------------------------------
  // Chapter 5: Rewriting History
  // ---------------------------------------------------------------------
  {
    id: 'rebase-onto-main',
    chapter: 'Chapter 5: Rewriting History',
    order: 9,
    title: 'Rebase',
    story:
      "The map-editor branch forked off main a while ago and main has moved on since. Rather than a merge commit tangling the two together, replay map-editor's work on top of main's latest, as if you'd started there in the first place.",
    metaphorLabel: 'Replaying your timeline from a later point → git rebase',
    hints: [
      'You want map-editor to end up sitting directly on top of wherever main is now — one command replays it there.',
      'Stand on map-editor, then rebase onto main.',
      'git checkout map-editor, then git rebase main',
    ],
    parMoves: 2,
    async setup() {
      await resetRepo()
      await writeFile('map.md', '# Map\n\nStarting village only.\n')
      await runGitCommand('git add map.md')
      await runGitCommand('git commit -m "Starting village"')
      await runGitCommand('git checkout -b map-editor')
      await writeFile('map.md', '# Map\n\nStarting village only.\n\nAdded: forest path.\n')
      await runGitCommand('git add map.md')
      await runGitCommand('git commit -m "Add forest path"')
      await runGitCommand('git checkout main')
      await writeFile('map.md', '# Map\n\nStarting village, now with a well.\n')
      await runGitCommand('git add map.md')
      await runGitCommand('git commit -m "Add village well"')
      await runGitCommand('git checkout map-editor')
    },
    async checkWin(ctx) {
      const current = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      if (current !== 'map-editor') return false
      const mainOid = await ctx.git.resolveRef({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => null)
      const branchLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'map-editor' }).catch(() => [])
      if (!mainOid || branchLog.length < 2) return false
      const parents = branchLog[0].commit.parent ?? []
      return parents.includes(mainOid)
    },
  },

  {
    id: 'squash-commits',
    chapter: 'Chapter 5: Rewriting History',
    order: 10,
    title: 'Interactive Rebase, Lite',
    story:
      "The scroll-notes branch has three tiny commits — 'wip', 'wip again', 'ok actually done' — that should really be one clean commit before anyone else sees them. You don't have a drag-and-drop history editor here, but you have the two moves real rebase -i is built from: rewind softly, then commit once.",
    metaphorLabel: 'Squashing history → soft reset + one commit',
    hints: [
      'A soft reset moves your branch pointer back without touching your files — everything since stays staged, ready to be folded into a single save point.',
      'Find the oid of the first of the three commits, reset --soft to it, then commit once with all three commits\' combined changes still staged.',
      'git log to find the first commit\'s oid, git reset --soft <that oid>, then git commit -m "Add scroll notes"',
    ],
    parMoves: 2,
    async setup() {
      await resetRepo()
      await writeFile('scroll.md', '# Scroll\n')
      await runGitCommand('git add scroll.md')
      await runGitCommand('git commit -m "Blank scroll"')
      await runGitCommand('git checkout -b scroll-notes')
      const log1 = await rawGit.log({ fs: getFs(), dir: REPO_DIR }).catch(() => [])
      scratch['squash-commits-base'] = log1[0]?.oid ?? ''
      await writeFile('scroll.md', '# Scroll\n\nwip\n')
      await runGitCommand('git add scroll.md')
      await runGitCommand('git commit -m "wip"')
      await writeFile('scroll.md', '# Scroll\n\nwip\nwip again\n')
      await runGitCommand('git add scroll.md')
      await runGitCommand('git commit -m "wip again"')
      await writeFile('scroll.md', '# Scroll\n\nA warning about the eastern cave.\n')
      await runGitCommand('git add scroll.md')
      await runGitCommand('git commit -m "ok actually done"')
    },
    async checkWin(ctx) {
      const base = scratch['squash-commits-base']
      if (!base) return false
      const current = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      if (current !== 'scroll-notes') return false
      const log = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'scroll-notes' }).catch(() => [])
      const sinceBase = []
      for (const c of log) {
        if (c.oid === base) break
        sinceBase.push(c)
      }
      if (sinceBase.length !== 1) return false
      const content = await readFile(ctx, 'scroll.md')
      return content.includes('eastern cave')
    },
  },

  {
    id: 'cherry-pick-fix',
    chapter: 'Chapter 5: Rewriting History',
    order: 11,
    title: 'Cherry-Pick',
    story:
      "The hotfix branch has a real bugfix buried in it — 'Fix potion heal amount' — plus a pile of unrelated experiments you don't want anywhere near main. Pull just that one save point over, leaving the rest of hotfix's history behind.",
    metaphorLabel: 'Pulling a single save point across timelines → git cherry-pick',
    hints: [
      'You need the exact commit hash of the fix, not the whole branch — git log on hotfix will show it.',
      'Stand on main, then copy just that one commit over by its hash.',
      'git log hotfix to find the "Fix potion heal amount" oid, then git checkout main, git cherry-pick <that oid>',
    ],
    parMoves: 3,
    async setup() {
      await resetRepo()
      await writeFile('potion.md', '# Potion\n\nHeal: 10\n')
      await runGitCommand('git add potion.md')
      await runGitCommand('git commit -m "Add healing potion"')
      await runGitCommand('git checkout -b hotfix')
      await writeFile('potion.md', '# Potion\n\nHeal: 10\n\nExperimental fizzy variant.\n')
      await runGitCommand('git add potion.md')
      await runGitCommand('git commit -m "Try fizzy variant"')
      await writeFile('potion.md', '# Potion\n\nHeal: 25\n\nExperimental fizzy variant.\n')
      await runGitCommand('git add potion.md')
      await runGitCommand('git commit -m "Fix potion heal amount"')
      await writeFile('potion.md', '# Potion\n\nHeal: 25\n\nExperimental sparkly variant.\n')
      await runGitCommand('git add potion.md')
      await runGitCommand('git commit -m "More experiments"')
      await runGitCommand('git checkout main')
    },
    async checkWin(ctx) {
      const current = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      if (current !== 'main') return false
      const mainLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => [])
      const hasFix = mainLog.some((c) => c.commit.message.includes('Fix potion heal amount'))
      const hasExperiments = mainLog.some((c) => c.commit.message.includes('More experiments'))
      if (!hasFix || hasExperiments) return false
      const content = await readFile(ctx, 'potion.md')
      return content.includes('Heal: 25')
    },
  },

  {
    id: 'stash-and-switch',
    chapter: 'Chapter 5: Rewriting History',
    order: 12,
    title: 'Stash',
    story:
      "You're mid-edit on shield.md — nothing committed — when an urgent request comes in to check the urgent-patch branch right now. Switching branches with unsaved changes sitting around is asking for trouble. Tuck the work aside, switch, then bring it back.",
    metaphorLabel: 'Tucking unfinished work outside time → git stash',
    hints: [
      "You can't cleanly switch branches with edits git doesn't know what to do with — set them aside first.",
      'git stash clears your working directory without committing; switch branches, come back, then git stash pop brings it back.',
      'git stash, then git checkout urgent-patch, then git checkout main, then git stash pop',
    ],
    parMoves: 4,
    async setup() {
      await resetRepo()
      await writeFile('shield.md', '# Shield\n\nDefense: 3\n')
      await runGitCommand('git add shield.md')
      await runGitCommand('git commit -m "Add starter shield"')
      await runGitCommand('git checkout -b urgent-patch')
      await runGitCommand('git checkout main')
      await writeFile('shield.md', '# Shield\n\nDefense: 3\n\nEnchant in progress: fire resist.\n')
    },
    async checkWin(ctx) {
      const current = await ctx.git.currentBranch({ fs: ctx.fs, dir: ctx.dir, fullname: false })
      if (current !== 'main') return false
      const content = await readFile(ctx, 'shield.md')
      if (!content.includes('fire resist')) return false
      const list = (await ctx.git.stash({ fs: ctx.fs, dir: ctx.dir, op: 'list' }).catch(() => '')) as string
      return !list || list.trim().length === 0
    },
  },

  {
    id: 'tag-a-release',
    chapter: 'Chapter 5: Rewriting History',
    order: 13,
    title: 'Tags',
    story:
      "quest.md just hit a stable, shippable state — call it v1.0 so anyone can find this exact save point later, no matter how far the story moves on from here. Tag it, then keep writing (main should move past the tag), and confirm the tag itself never budges.",
    metaphorLabel: 'A named landmark on the timeline → git tag',
    hints: [
      'A tag is a permanent label on one specific commit — put it on the one you\'re standing on right now, before you write anything else.',
      'git tag v1.0 marks HEAD. Then keep committing on main; the tag stays put.',
      'git tag v1.0, then edit quest.md, git add, git commit, then git checkout v1.0 to see it hasn\'t moved',
    ],
    parMoves: 4,
    async setup() {
      await resetRepo()
      await writeFile('quest.md', '# The Quest\n\nv1.0: A complete short story.\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Ship v1.0"')
      const log = await rawGit.log({ fs: getFs(), dir: REPO_DIR }).catch(() => [])
      scratch['tag-a-release'] = log[0]?.oid ?? ''
    },
    async checkWin(ctx) {
      const target = scratch['tag-a-release']
      if (!target) return false
      const tagOid = await ctx.git.resolveRef({ fs: ctx.fs, dir: ctx.dir, ref: 'v1.0' }).catch(() => null)
      if (tagOid !== target) return false
      const mainLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => [])
      return mainLog.length > 1 && mainLog[0].oid !== target
    },
  },

  // ---------------------------------------------------------------------
  // Chapter 6: Working With Others
  // ---------------------------------------------------------------------
  {
    id: 'clone-a-copy',
    chapter: 'Chapter 6: Working With Others',
    order: 14,
    title: 'Clone',
    story:
      'A shared "origin" copy of the quest already has two save points on it. Get your own independent working copy of it — a fresh sandbox with the same history, not a link back to the original.',
    metaphorLabel: 'A full independent copy of the timeline → git clone',
    hints: [
      'You need a full local copy of a remote repository, not just a peek at it.',
      'git clone takes the remote\'s name and a folder name for your copy.',
      'git clone origin my-copy',
    ],
    parMoves: 1,
    async setup() {
      await resetRepo()
      await writeFile('quest.md', '# The Quest\n\nOrigins.\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Origins"')
      await writeFile('quest.md', '# The Quest\n\nOrigins.\n\nThe first town.\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "The first town"')
      await runGitCommand('git remote add origin origin-token')
      await runGitCommand('git push origin main')
    },
    async checkWin(ctx) {
      const originLog = await ctx.git.log({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => [])
      const cloneLog = await ctx.git.log({ fs: ctx.fs, dir: '/my-copy' }).catch(() => [])
      if (cloneLog.length === 0 || cloneLog.length !== originLog.length) return false
      return cloneLog[0].oid === originLog[0].oid
    },
  },

  {
    id: 'push-to-origin',
    chapter: 'Chapter 6: Working With Others',
    order: 15,
    title: 'Push',
    story:
      "You've made two commits locally that nobody else can see yet — origin doesn't know about them. Register origin as a remote and send your commits up so main on the shared copy matches yours.",
    metaphorLabel: 'Sending your timeline to a shared copy → git push',
    hints: [
      "A remote is just a name pointing at another copy of the repo — you need to register one before you can send anything to it.",
      'git remote add origin <anything> registers it, then git push origin main sends your commits.',
      'git remote add origin origin-token, then git push origin main',
    ],
    parMoves: 2,
    async setup() {
      await resetRepo()
      await writeFile('quest.md', '# The Quest\n\nA new adventure begins.\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Start the quest log"')
      await writeFile('quest.md', '# The Quest\n\nA new adventure begins.\n\nYou find a sword.\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Find a sword"')
    },
    async checkWin(ctx) {
      const mainOid = await ctx.git.resolveRef({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => null)
      const trackingOid = await ctx.git
        .resolveRef({ fs: ctx.fs, dir: ctx.dir, ref: 'refs/remotes/origin/main' })
        .catch(() => null)
      return !!mainOid && mainOid === trackingOid
    },
  },

  {
    id: 'fetch-then-pull',
    chapter: 'Chapter 6: Working With Others',
    order: 16,
    title: 'Fetch & Pull',
    story:
      "Origin has moved on without you — a teammate pushed a new chapter while you were away. First fetch it down and see it sitting there unmerged, proof that fetching only downloads, it doesn't touch your work. Then pull to actually bring it into main.",
    metaphorLabel: 'Downloading without merging, then merging in → git fetch / git pull',
    hints: [
      'Fetch and pull are not the same move — one only downloads, the other downloads and merges.',
      'git fetch origin brings the new commit into your local copy of origin\'s history without changing main; git pull origin main does both steps.',
      'git fetch origin first (main stays put), then git pull origin main (main catches up)',
    ],
    parMoves: 2,
    async setup() {
      await resetRepo()
      await writeFile('quest.md', '# The Quest\n\nChapter 1.\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Chapter 1"')
      await runGitCommand('git remote add origin origin-token')
      await runGitCommand('git push origin main')
      // Simulate a teammate's push without needing direct access to the
      // remote's filesystem: make the "Chapter 2" commit locally so its
      // object exists in this repo's object store, push it up so origin
      // advances to it, then roll the local branch back to Chapter 1 —
      // leaving the Chapter 2 commit reachable from origin (and still
      // present, if unreachable, in the local object store) but not from
      // local main. `git fetch` only needs to move the remote-tracking ref.
      await writeFile('quest.md', '# The Quest\n\nChapter 1.\n\nChapter 2 (from a teammate).\n')
      await runGitCommand('git add quest.md')
      await runGitCommand('git commit -m "Chapter 2 (from a teammate)"')
      await runGitCommand('git push origin main')
      const chapter1Oid = await rawGit
        .log({ fs: getFs(), dir: REPO_DIR, ref: 'main' })
        .then((log) => log[log.length - 1]?.oid)
        .catch(() => undefined)
      if (chapter1Oid) await runGitCommand(`git reset --hard ${chapter1Oid}`)
    },
    async checkWin(ctx) {
      const mainOid = await ctx.git.resolveRef({ fs: ctx.fs, dir: ctx.dir, ref: 'main' }).catch(() => null)
      const trackingOid = await ctx.git
        .resolveRef({ fs: ctx.fs, dir: ctx.dir, ref: 'refs/remotes/origin/main' })
        .catch(() => null)
      if (!mainOid || !trackingOid) return false
      const content = await readFile(ctx, 'quest.md')
      return mainOid === trackingOid && content.includes('Chapter 2')
    },
  },
]
