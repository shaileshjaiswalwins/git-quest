import LightningFS from '@isomorphic-git/lightning-fs'
import git from 'isomorphic-git'

export const REPO_DIR = '/repo'

let fs: InstanceType<typeof LightningFS> | null = null

// lightning-fs persists to IndexedDB per instance name — a fresh name per
// session avoids stale state bleeding across page reloads during dev.
export function getFs() {
  if (!fs) fs = new LightningFS('git-quest')
  return fs
}

// Serializes resetRepo calls — React 18 StrictMode double-invokes effects in
// dev, and two concurrent rmrf+mkdir passes race on the same IndexedDB-backed
// directory (EEXIST). Chaining onto the previous call's promise avoids that.
let resetChain: Promise<void> = Promise.resolve()

export function resetRepo(): Promise<void> {
  resetChain = resetChain.then(doResetRepo)
  return resetChain
}

async function doResetRepo() {
  const fsInstance = getFs()
  const pfs = fsInstance.promises
  await rmrf(pfs, REPO_DIR)
  try {
    await pfs.mkdir(REPO_DIR)
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes('EEXIST')) throw err
  }
  await git.init({ fs: fsInstance, dir: REPO_DIR, defaultBranch: 'main' })
}

async function rmrf(pfs: LightningFS['promises'], target: string) {
  try {
    const stat = await pfs.stat(target)
    if (stat.isDirectory()) {
      const entries = await pfs.readdir(target)
      for (const entry of entries) {
        await rmrf(pfs, `${target}/${entry}`)
      }
      await pfs.rmdir(target)
    } else {
      await pfs.unlink(target)
    }
  } catch {
    // path doesn't exist yet — nothing to remove
  }
}

export async function writeFile(path: string, content: string) {
  const fsInstance = getFs()
  await fsInstance.promises.writeFile(`${REPO_DIR}/${path}`, content, 'utf8')
}

export async function log() {
  const fsInstance = getFs()
  return git.log({ fs: fsInstance, dir: REPO_DIR }).catch(() => [])
}

export async function currentBranch() {
  const fsInstance = getFs()
  return git.currentBranch({ fs: fsInstance, dir: REPO_DIR, fullname: false })
}

export async function listBranches() {
  const fsInstance = getFs()
  return git.listBranches({ fs: fsInstance, dir: REPO_DIR })
}

export async function statusMatrix() {
  const fsInstance = getFs()
  return git.statusMatrix({ fs: fsInstance, dir: REPO_DIR })
}

/** Reads a file's current working-directory contents, or null if it doesn't exist. */
export async function readWorkdirFile(path: string): Promise<string | null> {
  const fsInstance = getFs()
  try {
    const content = await fsInstance.promises.readFile(`${REPO_DIR}/${path}`, 'utf8')
    return content as string
  } catch {
    return null
  }
}

export { git }
