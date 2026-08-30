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

export async function resetRepo() {
  const fsInstance = getFs()
  const pfs = fsInstance.promises
  await rmrf(pfs, REPO_DIR)
  await pfs.mkdir(REPO_DIR)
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

export { git }
