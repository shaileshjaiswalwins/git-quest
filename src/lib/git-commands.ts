// Manual smoke-test notes — run these in the in-app terminal against a fresh
// sandbox repo to sanity-check each command. (Not an automated test suite;
// isomorphic-git runs against a real in-browser lightning-fs repo here.)
//
//   git diff
//     1. echo/write a tracked file's content, `git add .`, `git commit -m x`
//     2. edit the file's content again (without adding)
//     3. `git diff` -> shows a unified-ish diff of workdir vs HEAD
//
//   git reset [--soft|--mixed|--hard] <ref>
//     1. make two commits on main
//     2. `git reset --soft HEAD~1`   -> branch moves back, index/workdir untouched, `git status` still clean-ish (staged)
//        (note: HEAD~1 relative refs aren't resolved by isomorphic-git's resolveRef;
//        use a commit oid from `git log` instead, e.g. `git reset --soft <oid>`)
//     3. `git reset --mixed <oid>`   -> branch moves, index reset, workdir files unchanged (shows as modified)
//     4. `git reset --hard <oid>`    -> branch, index, and workdir all reset to that commit
//
//   git rebase <branch>
//     1. `git checkout -b feature`, commit something
//     2. `git checkout main`, commit something else
//     3. `git checkout feature`, `git rebase main` -> feature's commits replay on top of main
//     (caveat: this sandbox has no native rebase; it's implemented as
//     find-merge-base + cherry-pick of each commit unique to the current branch.
//     Conflicts abort the whole operation with no `--continue`/`--abort` support.)
//
//   git stash / git stash pop / git stash list / git stash drop
//     1. edit a tracked file, `git stash` -> workdir reverts to HEAD, change is stashed
//     2. `git stash pop` -> change reapplied and removed from the stash list
//
//   git cherry-pick <oid>
//     1. `git checkout -b feature`, commit something, note the oid from `git log`
//     2. `git checkout main`, `git cherry-pick <oid>` -> that commit is replayed onto main
//
//   git tag / git tag <name>
//     1. `git tag v1` -> creates a tag at HEAD
//     2. `git tag` -> lists tags
//
//   git remote -v
//     -> always prints "(no remotes in this sandbox)" since this is a local-only sandbox
//
//   unknown commands / flags
//     `git frobnicate`, `git commit` (no -m) -> friendly help text, no stack traces

import { git, getFs, REPO_DIR, readWorkdirFile, writeFile } from './git-engine'
import {
  createRemote,
  getRemoteFs,
  hasRemote,
  syncRefs,
  copyObjects,
  ensureDirPath,
  CLONES_DIR,
} from './git-remote'

/** One conflicted file mid-merge: the two candidate resolutions plus what's
 *  currently sitting in the workdir (conflict-marker text, right after isomorphic-git
 *  writes it out on a failed merge). */
export interface ConflictInfo {
  path: string
  ours: string
  theirs: string
  current: string
}

export type CommandResult = { output: string; ok: boolean; conflicts?: ConflictInfo[] }

const author = { name: 'Player', email: 'player@git-quest.dev' }

/** isomorphic-git has no native MERGE_HEAD — this sandbox's stand-in for "mid-conflict"
 *  state, populated when `git merge` hits a real conflict and cleared as each path is
 *  resolved (or the whole thing is abandoned by starting a fresh merge/reset). */
interface MergeState {
  theirsBranch: string
  oursOid: string
  theirsOid: string
  conflictedPaths: Set<string>
  blobs: Record<string, { ours: string; theirs: string }>
}
let mergeState: MergeState | null = null

/** Registered `git remote add <alias> <url>` aliases -> the underlying shared
 *  in-memory remote store key (the `<url>` token; never actually fetched). */
const localRemotes = new Map<string, string>()

/** isomorphic-git has no native reflog — this sandbox's lightweight stand-in,
 *  a log of every place the current branch's ref has pointed. Populated at
 *  every command that moves a branch tip (commit/reset/rebase/cherry-pick/merge). */
interface ReflogEntry { oid: string; branch: string; message: string }
let reflog: ReflogEntry[] = []

async function recordReflog(fs: ReturnType<typeof getFs>, dir: string, message: string) {
  try {
    const branch = await git.currentBranch({ fs, dir })
    if (!branch) return
    const oid = await git.resolveRef({ fs, dir, ref: branch })
    const last = reflog[reflog.length - 1]
    if (last && last.oid === oid && last.branch === branch) return
    reflog.push({ oid, branch, message: `${branch}: ${message}` })
  } catch {
    // nothing to record yet (e.g. no commits)
  }
}

/** Exposed for level setup() functions that need a clean remotes slate. */
export function resetLocalRemotes() {
  localRemotes.clear()
  mergeState = null
  reflog = []
}

async function readBlobAt(
  fs: ReturnType<typeof getFs>,
  dir: string,
  oid: string,
  filepath: string,
): Promise<string> {
  try {
    const { blob } = await git.readBlob({ fs, dir, oid, filepath })
    return new TextDecoder().decode(blob)
  } catch {
    return ''
  }
}

function parseArgs(input: string): string[] {
  // splits on whitespace, respecting simple "quoted strings"
  const matches = input.match(/"[^"]*"|'[^']*'|\S+/g) ?? []
  return matches.map((token) => token.replace(/^['"]|['"]$/g, ''))
}

/** Minimal LCS-based line diff, good enough for the small files this sandbox deals with. */
function diffLines(oldLines: string[], newLines: string[]): string[] {
  const n = oldLines.length
  const m = newLines.length
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] =
        oldLines[i] === newLines[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }
  const out: string[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (oldLines[i] === newLines[j]) {
      out.push(` ${oldLines[i]}`)
      i++
      j++
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push(`-${oldLines[i]}`)
      i++
    } else {
      out.push(`+${newLines[j]}`)
      j++
    }
  }
  while (i < n) out.push(`-${oldLines[i++]}`)
  while (j < m) out.push(`+${newLines[j++]}`)
  return out
}

async function readHeadFileContent(fs: ReturnType<typeof getFs>, dir: string, filepath: string): Promise<string | null> {
  try {
    const oid = await git.resolveRef({ fs, dir, ref: 'HEAD' })
    const { blob } = await git.readBlob({ fs, dir, oid, filepath })
    return new TextDecoder().decode(blob)
  } catch {
    return null
  }
}

/** Resets the git index for every path known at `targetOid`'s tree, plus any path
 *  currently tracked (so files deleted between the two trees are also reset). */
async function resetIndexToCommit(fs: ReturnType<typeof getFs>, dir: string, targetOid: string) {
  const paths = new Set<string>()
  try {
    await git.walk({
      fs,
      dir,
      trees: [git.TREE({ ref: targetOid })],
      map: async (filepath, [entry]) => {
        if (filepath !== '.' && entry && (await entry.type()) === 'blob') paths.add(filepath)
        return null
      },
    })
  } catch {
    // empty tree (e.g. no commits) — nothing to walk
  }
  const matrix = await git.statusMatrix({ fs, dir })
  for (const [filepath] of matrix) paths.add(filepath)
  for (const filepath of paths) {
    await git.resetIndex({ fs, dir, filepath, ref: targetOid })
  }
}

/** For ConflictEditor's "edit manually" path: writes the player's hand-edited
 *  resolution (raw marker text stripped or not — whatever they typed) to the
 *  workdir, stages it, and clears that path's conflict state. Mirrors what
 *  `checkout --ours/--theirs` + `add` do together for the two one-click paths. */
export async function resolveConflictManually(path: string, text: string): Promise<CommandResult> {
  if (!mergeState || !mergeState.blobs[path]) {
    return { output: `'${path}' is not a conflicted path`, ok: false }
  }
  const fs = getFs()
  await writeFile(path, text)
  await git.add({ fs, dir: REPO_DIR, filepath: path })
  mergeState.conflictedPaths.delete(path)
  return { output: `Updated ${path} with your manual resolution.`, ok: true }
}

/** Current mid-merge conflict state, if any — for UI that wants to re-render
 *  the ConflictEditor after a page refresh or unrelated command without
 *  re-running `git merge`. */
export function getConflictInfo(): ConflictInfo[] {
  if (!mergeState) return []
  return [...mergeState.conflictedPaths].map((path) => ({
    path,
    ours: mergeState!.blobs[path]?.ours ?? '',
    theirs: mergeState!.blobs[path]?.theirs ?? '',
    current: '',
  }))
}

export async function runGitCommand(raw: string): Promise<CommandResult> {
  const trimmed = raw.trim()
  if (!trimmed) return { output: '', ok: true }

  const args = parseArgs(trimmed)
  if (args[0] !== 'git') {
    return { output: `command not found: ${args[0]}`, ok: false }
  }

  const [, sub, ...rest] = args
  const fs = getFs()
  const dir = REPO_DIR

  try {
    switch (sub) {
      case 'add': {
        const target = rest[0] ?? '.'
        if (target === '.' || target === '-A') {
          const matrix = await git.statusMatrix({ fs, dir })
          for (const [filepath, , worktreeStatus] of matrix) {
            if (worktreeStatus !== 0) await git.add({ fs, dir, filepath })
          }
          if (mergeState) mergeState.conflictedPaths.clear()
        } else {
          await git.add({ fs, dir, filepath: target })
          if (mergeState) mergeState.conflictedPaths.delete(target)
        }
        return { output: '', ok: true }
      }

      case 'commit': {
        if (mergeState && mergeState.conflictedPaths.size > 0) {
          const first = [...mergeState.conflictedPaths][0]
          return {
            output: `error: Committing is not possible because you have unmerged files.\nresolve ${first} first — see the conflict panel below`,
            ok: false,
          }
        }
        const messageFlagIndex = rest.indexOf('-m')
        if (messageFlagIndex < 0 || !rest[messageFlagIndex + 1]) {
          return {
            output: "git commit needs a message, e.g. git commit -m \"your message\"",
            ok: false,
          }
        }
        const message = rest[messageFlagIndex + 1]
        // Finishing a conflicted merge produces a real two-parent merge commit.
        const finishingMerge = mergeState !== null
        const parents = finishingMerge && mergeState
          ? [mergeState.oursOid, mergeState.theirsOid]
          : undefined
        const oid = await git.commit({ fs, dir, message, author, parent: parents })
        if (finishingMerge) mergeState = null
        await recordReflog(fs, dir, `commit${finishingMerge ? ' (merge)' : ''}: ${message}`)
        return { output: `[${await git.currentBranch({ fs, dir }) ?? 'HEAD'} ${oid.slice(0, 7)}] ${message}`, ok: true }
      }

      case 'branch': {
        if (rest.length === 0) {
          const branches = await git.listBranches({ fs, dir })
          const current = await git.currentBranch({ fs, dir })
          return {
            output: branches.map((b) => (b === current ? `* ${b}` : `  ${b}`)).join('\n'),
            ok: true,
          }
        }
        await git.branch({ fs, dir, ref: rest[0] })
        return { output: '', ok: true }
      }

      case 'checkout': {
        // Mid-merge conflict resolution: `git checkout --ours|--theirs <path>`.
        if (rest[0] === '--ours' || rest[0] === '--theirs') {
          const side = rest[0] === '--ours' ? 'ours' : 'theirs'
          const path = rest[1]
          if (!path) {
            return { output: `git checkout ${rest[0]} needs a path, e.g. git checkout ${rest[0]} sword.md`, ok: false }
          }
          if (!mergeState || !mergeState.blobs[path]) {
            return { output: `git checkout: '${path}' is not a conflicted path`, ok: false }
          }
          const content = mergeState.blobs[path][side]
          await writeFile(path, content)
          await git.add({ fs, dir, filepath: path })
          mergeState.conflictedPaths.delete(path)
          return { output: `Updated ${path} with ${side === 'ours' ? 'your' : 'their'} version.`, ok: true }
        }
        const isNew = rest[0] === '-b'
        const ref = isNew ? rest[1] : rest[0]
        if (!ref) {
          return { output: 'git checkout needs a branch name, e.g. git checkout main', ok: false }
        }
        if (isNew) await git.branch({ fs, dir, ref })
        await git.checkout({ fs, dir, ref })
        return { output: `Switched to branch '${ref}'`, ok: true }
      }

      case 'merge': {
        const theirsBranch = rest[0]
        if (!theirsBranch) {
          return { output: 'git merge needs a branch, e.g. git merge feature', ok: false }
        }
        const ours = (await git.currentBranch({ fs, dir })) ?? 'HEAD'
        let oursOid: string
        let theirsOid: string
        try {
          oursOid = await git.resolveRef({ fs, dir, ref: ours })
          theirsOid = await git.resolveRef({ fs, dir, ref: theirsBranch })
        } catch {
          return { output: `git merge: unknown branch '${theirsBranch}'`, ok: false }
        }
        try {
          const result = await git.merge({ fs, dir, ours, theirs: theirsBranch, author, abortOnConflict: false })
          if (!result.alreadyMerged) await recordReflog(fs, dir, `merge ${theirsBranch}`)
          return {
            output: result.alreadyMerged ? 'Already up to date.' : `Merge made by the 'ort' strategy.`,
            ok: true,
          }
        } catch (err) {
          if (err instanceof git.Errors.MergeConflictError) {
            const filepaths = err.data.filepaths
            const blobs: MergeState['blobs'] = {}
            const conflicts: ConflictInfo[] = []
            for (const p of filepaths) {
              const oursContent = await readBlobAt(fs, dir, oursOid, p)
              const theirsContent = await readBlobAt(fs, dir, theirsOid, p)
              const current = (await readWorkdirFile(p)) ?? ''
              blobs[p] = { ours: oursContent, theirs: theirsContent }
              conflicts.push({ path: p, ours: oursContent, theirs: theirsContent, current })
            }
            mergeState = {
              theirsBranch,
              oursOid,
              theirsOid,
              conflictedPaths: new Set(filepaths),
              blobs,
            }
            return {
              output: `Auto-merging ${filepaths.join(', ')}\nCONFLICT (content): Merge conflict in ${filepaths.join(', ')}\nFix conflicts and then commit the result.`,
              ok: false,
              conflicts,
            }
          }
          throw err
        }
      }

      case 'log': {
        const commits = await git.log({ fs, dir, depth: 20 })
        const output = commits
          .map((c) => `commit ${c.oid.slice(0, 7)}\n${c.commit.message}`)
          .join('\n\n')
        return { output: output || '(no commits yet)', ok: true }
      }

      case 'status': {
        const matrix = await git.statusMatrix({ fs, dir })
        const branch = (await git.currentBranch({ fs, dir })) ?? '(detached HEAD)'
        const dirty = matrix.filter(([, head, workdir, stage]) => !(head === workdir && workdir === stage))
        const lines = dirty.map(([filepath]) => `  modified: ${filepath}`)
        return {
          output: `On branch ${branch}\n${lines.length ? lines.join('\n') : 'nothing to commit, working tree clean'}`,
          ok: true,
        }
      }

      case 'diff': {
        const matrix = await git.statusMatrix({ fs, dir })
        const chunks: string[] = []
        for (const [filepath, head, workdir] of matrix) {
          if (head === workdir) continue // no change vs HEAD
          const oldContent = head === 0 ? '' : (await readHeadFileContent(fs, dir, filepath)) ?? ''
          const newContent = workdir === 0 ? '' : (await readWorkdirFile(filepath)) ?? ''
          if (oldContent === newContent) continue
          const oldLines = oldContent.length ? oldContent.split('\n') : []
          const newLines = newContent.length ? newContent.split('\n') : []
          chunks.push(
            [
              `diff --git a/${filepath} b/${filepath}`,
              head === 0 ? `new file mode 100644` : workdir === 0 ? `deleted file mode 100644` : undefined,
              `--- a/${filepath}`,
              `+++ b/${filepath}`,
              ...diffLines(oldLines, newLines),
            ]
              .filter((l): l is string => l !== undefined)
              .join('\n'),
          )
        }
        return { output: chunks.join('\n\n') || '(no changes)', ok: true }
      }

      case 'reset': {
        let mode: 'soft' | 'mixed' | 'hard' = 'mixed'
        let refArg: string | undefined
        for (const a of rest) {
          if (a === '--soft') mode = 'soft'
          else if (a === '--mixed') mode = 'mixed'
          else if (a === '--hard') mode = 'hard'
          else refArg = a
        }
        const branch = await git.currentBranch({ fs, dir })
        if (!branch) {
          return { output: 'git reset: cannot reset while in detached HEAD state in this sandbox', ok: false }
        }
        let targetOid: string
        try {
          targetOid = await git.resolveRef({ fs, dir, ref: refArg ?? 'HEAD' })
        } catch {
          return { output: `git reset: unknown ref '${refArg}' (tip: use a commit oid from git log — relative refs like HEAD~1 aren't supported here)`, ok: false }
        }
        await git.writeRef({ fs, dir, ref: `refs/heads/${branch}`, value: targetOid, force: true })
        if (mode === 'hard') {
          await git.checkout({ fs, dir, ref: targetOid, force: true })
          await git.checkout({ fs, dir, ref: branch })
        } else if (mode === 'mixed') {
          await resetIndexToCommit(fs, dir, targetOid)
        }
        // soft: leave index and workdir untouched
        await recordReflog(fs, dir, `reset: moving to ${targetOid.slice(0, 7)}`)
        return { output: `HEAD is now at ${targetOid.slice(0, 7)}`, ok: true }
      }

      case 'rebase': {
        const targetBranch = rest[0]
        if (!targetBranch) {
          return { output: 'git rebase needs a branch to rebase onto, e.g. git rebase main', ok: false }
        }
        const current = await git.currentBranch({ fs, dir })
        if (!current) {
          return { output: 'git rebase: cannot rebase while in detached HEAD state', ok: false }
        }
        let headOid: string
        let targetOid: string
        try {
          headOid = await git.resolveRef({ fs, dir, ref: 'HEAD' })
          targetOid = await git.resolveRef({ fs, dir, ref: targetBranch })
        } catch {
          return { output: `git rebase: unknown branch '${targetBranch}'`, ok: false }
        }
        const [baseOid] = await git.findMergeBase({ fs, dir, oids: [headOid, targetOid] })
        if (!baseOid) {
          return { output: `git rebase: no common history with '${targetBranch}'`, ok: false }
        }
        if (baseOid === targetOid) {
          return { output: `Current branch ${current} is up to date.`, ok: true }
        }
        const ourCommits = await git.log({ fs, dir, ref: current })
        const toReplay = []
        for (const c of ourCommits) {
          if (c.oid === baseOid) break
          toReplay.push(c)
        }
        toReplay.reverse()

        // Move `current` onto the new base, then replay our commits on top via cherry-pick.
        await git.checkout({ fs, dir, ref: targetOid, force: true })
        await git.writeRef({ fs, dir, ref: `refs/heads/${current}`, value: targetOid, force: true })
        await git.checkout({ fs, dir, ref: current })

        for (const c of toReplay) {
          try {
            await git.cherryPick({ fs, dir, oid: c.oid, committer: author })
          } catch (err) {
            return {
              output: `git rebase: conflict replaying commit ${c.oid.slice(0, 7)} (${c.commit.message.trim()}) — this sandbox has no --continue/--abort, so the rebase stopped partway. Reset to recover: ${err instanceof Error ? err.message : String(err)}`,
              ok: false,
            }
          }
        }
        await recordReflog(fs, dir, `rebase finished: ${current} onto ${targetBranch}`)
        return { output: `Successfully rebased and updated refs/heads/${current}.`, ok: true }
      }

      case 'stash': {
        const op = rest[0] ?? 'push'
        if (op === 'push' || op === undefined) {
          await git.stash({ fs, dir, op: 'push' })
          return { output: 'Saved working directory and index state WIP on stash', ok: true }
        }
        if (op === 'pop') {
          await git.stash({ fs, dir, op: 'pop' })
          return { output: 'Dropped stash entry', ok: true }
        }
        if (op === 'list') {
          const list = await git.stash({ fs, dir, op: 'list' })
          return { output: (list as string) || '(no stash entries)', ok: true }
        }
        if (op === 'drop') {
          await git.stash({ fs, dir, op: 'drop' })
          return { output: 'Dropped stash entry', ok: true }
        }
        if (op === 'clear') {
          await git.stash({ fs, dir, op: 'clear' })
          return { output: '', ok: true }
        }
        return { output: `git stash: unknown subcommand '${op}' (try push, pop, list, drop, or clear)`, ok: false }
      }

      case 'cherry-pick': {
        const target = rest[0]
        if (!target) {
          return { output: 'git cherry-pick needs a commit, e.g. git cherry-pick <oid>', ok: false }
        }
        let oid: string
        try {
          oid = await git.expandOid({ fs, dir, oid: target })
        } catch {
          return { output: `git cherry-pick: '${target}' is not a valid commit in this repo`, ok: false }
        }
        await git.cherryPick({ fs, dir, oid, committer: author })
        await recordReflog(fs, dir, `cherry-pick: ${oid.slice(0, 7)}`)
        return { output: `[${(await git.currentBranch({ fs, dir })) ?? 'HEAD'} ${oid.slice(0, 7)}] cherry-picked`, ok: true }
      }

      case 'reflog': {
        if (reflog.length === 0) return { output: '(no reflog entries yet)', ok: true }
        const lines = [...reflog]
          .reverse()
          .map((e) => `${e.oid.slice(0, 7)} ${e.message}`)
        return { output: lines.join('\n'), ok: true }
      }

      case 'tag': {
        if (rest.length === 0) {
          const tags = await git.listTags({ fs, dir })
          return { output: tags.join('\n') || '(no tags yet)', ok: true }
        }
        await git.tag({ fs, dir, ref: rest[0] })
        return { output: '', ok: true }
      }

      case 'remote': {
        const op = rest[0]
        if (!op || op === '-v') {
          if (localRemotes.size === 0) return { output: '(no remotes in this sandbox)', ok: true }
          const lines: string[] = []
          for (const [alias, url] of localRemotes) {
            if (op === '-v') {
              lines.push(`${alias}\t${url} (fetch)`, `${alias}\t${url} (push)`)
            } else {
              lines.push(alias)
            }
          }
          return { output: lines.join('\n'), ok: true }
        }
        if (op === 'add') {
          const [alias, url] = rest.slice(1)
          if (!alias || !url) {
            return { output: 'git remote add needs a name and a url, e.g. git remote add origin quest://origin', ok: false }
          }
          localRemotes.set(alias, url)
          await createRemote(url)
          return { output: '', ok: true }
        }
        if (op === 'remove' || op === 'rm') {
          const alias = rest[1]
          if (!alias || !localRemotes.has(alias)) {
            return { output: `git remote remove: '${alias ?? ''}' does not appear to be a remote`, ok: false }
          }
          localRemotes.delete(alias)
          return { output: '', ok: true }
        }
        return { output: `git remote: unknown subcommand '${op}' (try add, remove, or -v)`, ok: false }
      }

      case 'push': {
        const alias = rest[0] ?? [...localRemotes.keys()][0]
        const branch = rest[1] ?? (await git.currentBranch({ fs, dir })) ?? undefined
        const url = alias ? localRemotes.get(alias) : undefined
        if (!alias || !url) {
          return { output: `git push: '${alias ?? ''}' does not appear to be a git repository (tip: git remote add origin <url> first)`, ok: false }
        }
        if (!branch) {
          return { output: 'git push: no branch to push (detached HEAD)', ok: false }
        }
        let beforeOid: string | null = null
        try {
          const remoteBefore = getRemoteFs(url)
          if (remoteBefore) beforeOid = await git.resolveRef({ fs, dir: remoteBefore.dir, ref: branch }).catch(() => null)
        } catch {
          beforeOid = null
        }
        const remoteDir = await createRemote(url)
        await syncRefs(dir, remoteDir, [branch])
        const afterOid = await git.resolveRef({ fs, dir, ref: branch })
        return {
          output: `To ${alias}\n   ${(beforeOid ?? '0000000').slice(0, 7)}..${afterOid.slice(0, 7)}  ${branch} -> ${branch}`,
          ok: true,
        }
      }

      case 'fetch': {
        const alias = rest[0] ?? [...localRemotes.keys()][0]
        const url = alias ? localRemotes.get(alias) : undefined
        if (!alias || !url || !hasRemote(url)) {
          return { output: `git fetch: '${alias ?? ''}' does not appear to be a git repository`, ok: false }
        }
        const remote = getRemoteFs(url)!
        const branches = rest[1] ? [rest[1]] : await git.listBranches({ fs, dir: remote.dir })
        const lines: string[] = [`From ${alias}`]
        for (const branch of branches) {
          let oid: string
          try {
            oid = await git.resolveRef({ fs, dir: remote.dir, ref: branch })
          } catch {
            continue
          }
          await copyObjects(remote.dir, dir, [oid])
          await git.writeRef({ fs, dir, ref: `refs/remotes/${alias}/${branch}`, value: oid, force: true })
          lines.push(`   * [new branch]      ${branch} -> ${alias}/${branch}`)
        }
        return { output: lines.join('\n'), ok: true }
      }

      case 'pull': {
        const alias = rest[0] ?? [...localRemotes.keys()][0]
        const branch = rest[1] ?? (await git.currentBranch({ fs, dir })) ?? undefined
        const url = alias ? localRemotes.get(alias) : undefined
        if (!alias || !url || !branch) {
          return { output: `git pull: '${alias ?? ''}' does not appear to be a git repository`, ok: false }
        }
        const fetchResult = await runGitCommand(`git fetch ${alias} ${branch}`)
        if (!fetchResult.ok) return fetchResult
        const trackingRef = `refs/remotes/${alias}/${branch}`
        let theirOid: string
        try {
          theirOid = await git.resolveRef({ fs, dir, ref: trackingRef })
        } catch {
          return { output: `git pull: couldn't find ${branch} on ${alias}`, ok: false }
        }
        const mergeResult = await runGitCommand(`git merge ${trackingRef}`)
        return { ...mergeResult, output: `${fetchResult.output}\n${mergeResult.output}`.trim() || `Updated to ${theirOid.slice(0, 7)}` }
      }

      case 'clone': {
        const alias = rest[0]
        const dirName = rest[1]
        if (!alias || !dirName) {
          return { output: 'git clone needs a remote and a destination, e.g. git clone origin my-copy', ok: false }
        }
        const url = localRemotes.get(alias) ?? (hasRemote(alias) ? alias : undefined)
        if (!url) {
          return { output: `git clone: '${alias}' does not appear to be a remote repository`, ok: false }
        }
        const remote = getRemoteFs(url)
        if (!remote) {
          return { output: `git clone: '${alias}' does not appear to be a remote repository`, ok: false }
        }
        const newDir = `${CLONES_DIR}/${dirName}`
        await ensureDirPath(fs, newDir)
        await git.init({ fs, dir: newDir, defaultBranch: 'main' })
        const branches = await git.listBranches({ fs, dir: remote.dir })
        await syncRefs(remote.dir, newDir, branches)
        const defaultBranch = (await git.currentBranch({ fs, dir: remote.dir })) ?? branches[0]
        if (defaultBranch) {
          await git.checkout({ fs, dir: newDir, ref: defaultBranch, force: true })
        }
        return { output: `Cloning into '${dirName}'...\ndone.`, ok: true }
      }

      default:
        return {
          output: `git: '${sub ?? ''}' is not a command this sandbox supports.\nTry one of: add, commit, branch, checkout, merge, log, status, diff, reset, rebase, stash, cherry-pick, tag, remote, push, fetch, pull, clone, reflog`,
          ok: false,
        }
    }
  } catch (err) {
    return { output: err instanceof Error ? err.message : String(err), ok: false }
  }
}
