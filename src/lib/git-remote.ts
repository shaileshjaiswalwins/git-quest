// Simulated remotes: a "remote" here is just another directory tree inside the
// same in-browser LightningFS instance the local sandbox repo already uses
// (see git-engine.ts). `git remote add <name> <url>` registers a local alias
// pointing at one of these in-memory repos — `<url>` is never fetched, it's a
// token. push/fetch/pull/clone are implemented as direct git-object copying
// between directories rather than a real smart-HTTP transport, since there is
// no server to talk to in this sandbox.

import git from 'isomorphic-git'
import { getFs } from './git-engine'

/** Root directory (in the shared fs) under which every named remote's bare-ish repo lives. */
export const REMOTE_DIR = '/remotes'

interface RemoteRepo {
  dir: string
}

/** name -> in-memory repo. Shared module state so every sandbox tab/level sees the same remotes. */
export const remotes = new Map<string, RemoteRepo>()

async function ensureDir(fs: ReturnType<typeof getFs>, path: string) {
  try {
    await fs.promises.mkdir(path)
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes('EEXIST')) throw err
  }
}

export async function ensureDirPath(fs: ReturnType<typeof getFs>, path: string) {
  const parts = path.split('/').filter(Boolean)
  let cur = ''
  for (const part of parts) {
    cur += `/${part}`
    await ensureDir(fs, cur)
  }
}

/** Creates (idempotently) an in-memory "remote" repo and returns its fs directory. */
export async function createRemote(name: string): Promise<string> {
  const fs = getFs()
  const dir = `${REMOTE_DIR}/${name}`
  if (!remotes.has(name)) {
    await ensureDirPath(fs, dir)
    try {
      await git.init({ fs, dir, defaultBranch: 'main' })
    } catch {
      // already initialized
    }
    remotes.set(name, { dir })
  }
  return dir
}

export function getRemoteFs(name: string) {
  const entry = remotes.get(name)
  if (!entry) return null
  return { fs: getFs(), dir: entry.dir }
}

export function hasRemote(name: string) {
  return remotes.has(name)
}

/** Directory (in the shared fs) under which `git clone` materializes fresh working copies. */
export const CLONES_DIR = '/clones'

/** Drops all known in-memory remotes so a level's setup() can start from a clean slate.
 *  Does not touch the fs — callers that need a truly empty odb should also wipe REMOTE_DIR. */
export function resetRemotes() {
  remotes.clear()
}

/** Copies every object reachable from `oids` from one directory's odb into another's.
 *  Idempotent — objects already present in the target are left alone (git objects are
 *  content-addressed, so re-writing one is also harmless, just wasted work). */
export async function copyObjects(
  fromDir: string,
  toDir: string,
  oids: string[],
): Promise<void> {
  const fs = getFs()
  const seen = new Set<string>()

  async function walk(oid: string): Promise<void> {
    if (seen.has(oid)) return
    seen.add(oid)

    let result
    try {
      result = await git.readObject({ fs, dir: fromDir, oid })
    } catch {
      return // dangling/unreachable oid — nothing to copy
    }

    // Re-serialize via the parsed form (default readObject format) — isomorphic-git
    // recomputes the SHA-1 from content, which matches the source oid since the
    // content is identical.
    await git.writeObject({
      fs,
      dir: toDir,
      type: result.type as 'blob' | 'commit' | 'tree' | 'tag',
      object: result.object,
      format: 'parsed',
    })

    if (result.type === 'commit') {
      const commit = result.object as { tree: string; parent: string[] }
      await walk(commit.tree)
      for (const parent of commit.parent ?? []) await walk(parent)
    } else if (result.type === 'tree') {
      const tree = result.object as Array<{ oid: string }>
      for (const entry of tree) await walk(entry.oid)
    }
  }

  for (const oid of oids) await walk(oid)
}

/** Copies the given branch refs (by name, e.g. "main") + their history from one
 *  directory to another, updating the target's refs/heads/<ref> to match. */
export async function syncRefs(fromDir: string, toDir: string, refs: string[]): Promise<void> {
  const fs = getFs()
  for (const ref of refs) {
    let oid: string
    try {
      oid = await git.resolveRef({ fs, dir: fromDir, ref })
    } catch {
      continue // ref doesn't exist on the source — nothing to sync
    }
    await copyObjects(fromDir, toDir, [oid])
    await git.writeRef({ fs, dir: toDir, ref: `refs/heads/${ref}`, value: oid, force: true })
  }
}
