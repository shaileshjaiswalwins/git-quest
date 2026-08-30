import { git, getFs, REPO_DIR } from './git-engine'

export type CommandResult = { output: string; ok: boolean }

const author = { name: 'Player', email: 'player@git-quest.dev' }

function parseArgs(input: string): string[] {
  // splits on whitespace, respecting simple "quoted strings"
  const matches = input.match(/"[^"]*"|'[^']*'|\S+/g) ?? []
  return matches.map((token) => token.replace(/^['"]|['"]$/g, ''))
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
        } else {
          await git.add({ fs, dir, filepath: target })
        }
        return { output: '', ok: true }
      }

      case 'commit': {
        const messageFlagIndex = rest.indexOf('-m')
        const message = messageFlagIndex >= 0 ? rest[messageFlagIndex + 1] : 'commit'
        const oid = await git.commit({ fs, dir, message, author })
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
        const isNew = rest[0] === '-b'
        const ref = isNew ? rest[1] : rest[0]
        if (isNew) await git.branch({ fs, dir, ref })
        await git.checkout({ fs, dir, ref })
        return { output: `Switched to branch '${ref}'`, ok: true }
      }

      case 'merge': {
        const ours = (await git.currentBranch({ fs, dir })) ?? 'HEAD'
        const result = await git.merge({ fs, dir, ours, theirs: rest[0], author })
        return {
          output: result.alreadyMerged ? 'Already up to date.' : `Merge made by the 'ort' strategy.`,
          ok: true,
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

      default:
        return { output: `git: '${sub}' is not supported yet in this sandbox`, ok: false }
    }
  } catch (err) {
    return { output: err instanceof Error ? err.message : String(err), ok: false }
  }
}
