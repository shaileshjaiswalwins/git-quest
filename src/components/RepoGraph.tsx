import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { git, getFs, REPO_DIR } from '@/lib/git-engine'

export interface RepoGraphProps {
  /** Bump this after any command that may change repo state to trigger a re-read + redraw. */
  refreshKey: number
}

interface GraphCommit {
  oid: string
  message: string
  parents: string[]
  col: number
  row: number
}

interface BranchRef {
  name: string
  oid: string
}

const NODE_R = 8
const COL_W = 72
const ROW_H = 56
const PAD_X = 40
const PAD_TOP = 44
const PAD_BOTTOM = 24

const BRANCH_PALETTE = [
  '#f97316', // orange
  '#8b5cf6', // violet
  '#06b6d4', // cyan
  '#ec4899', // pink
  '#84cc16', // lime
  '#eab308', // amber
]

const SPRING = { type: 'spring' as const, stiffness: 260, damping: 26 }

function colorForBranch(index: number) {
  return BRANCH_PALETTE[index % BRANCH_PALETTE.length]
}

/** Lay out commits into columns/rows so parent/child edges are easy to draw and branches fan out visually. */
function layoutCommits(
  commits: { oid: string; commit: { message: string; parent: string[] } }[]
): GraphCommit[] {
  // git.log returns newest-first; render oldest at top, newest at bottom.
  const ordered = [...commits].reverse()
  const oidToIndex = new Map(ordered.map((c, i) => [c.oid, i]))
  const colOfOid = new Map<string, number>()
  let nextCol = 0

  const result: GraphCommit[] = []
  for (let row = 0; row < ordered.length; row++) {
    const c = ordered[row]
    const parents = c.commit.parent.filter((p) => oidToIndex.has(p))
    let col: number
    // Prefer to continue on the first parent's column (the "main line" of that branch).
    const firstParentCol = parents.length > 0 ? colOfOid.get(parents[0]) : undefined
    if (firstParentCol !== undefined && !usedThisRow(result, row, firstParentCol)) {
      col = firstParentCol
    } else {
      col = nextCol++
    }
    colOfOid.set(c.oid, col)
    result.push({
      oid: c.oid,
      message: c.commit.message.trim().split('\n')[0] || '(no message)',
      parents,
      col,
      row,
    })
  }
  return result
}

function usedThisRow(result: GraphCommit[], row: number, col: number) {
  return result.some((g) => g.row === row && g.col === col)
}

function nodeX(col: number) {
  return PAD_X + col * COL_W
}
function nodeY(row: number) {
  return PAD_TOP + row * ROW_H
}

export function RepoGraph({ refreshKey }: RepoGraphProps) {
  const [commits, setCommits] = useState<GraphCommit[]>([])
  const [branches, setBranches] = useState<BranchRef[]>([])
  const [head, setHead] = useState<string | null>(null)
  const [headOid, setHeadOid] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const fs = getFs()
      const [rawCommits, branchNames, currentBranch] = await Promise.all([
        git.log({ fs, dir: REPO_DIR }).catch(() => []),
        git.listBranches({ fs, dir: REPO_DIR }).catch(() => []),
        git.currentBranch({ fs, dir: REPO_DIR, fullname: false }).catch(() => undefined),
      ])

      const laidOut = layoutCommits(rawCommits)
      setCommits(laidOut)

      const refs: BranchRef[] = []
      for (const name of branchNames) {
        try {
          const oid = await git.resolveRef({ fs, dir: REPO_DIR, ref: name })
          refs.push({ name, oid })
        } catch {
          // ref couldn't resolve (e.g. unborn branch) — skip it
        }
      }
      setBranches(refs)
      setHead(currentBranch ?? null)

      try {
        const resolved = await git.resolveRef({ fs, dir: REPO_DIR, ref: 'HEAD' })
        setHeadOid(resolved)
      } catch {
        setHeadOid(null)
      }
    })()
  }, [refreshKey])

  const width = Math.max(
    PAD_X * 2,
    PAD_X * 2 + (Math.max(0, ...commits.map((c) => c.col)) + 1) * COL_W
  )
  const height = PAD_TOP + PAD_BOTTOM + Math.max(0, commits.length - 1) * ROW_H + 20

  const oidToNode = new Map(commits.map((c) => [c.oid, c]))
  const branchesByOid = new Map<string, BranchRef[]>()
  for (const b of branches) {
    const list = branchesByOid.get(b.oid) ?? []
    list.push(b)
    branchesByOid.set(b.oid, list)
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle className="text-base">Commit Graph</CardTitle>
      </CardHeader>
      <CardContent>
        {commits.length === 0 ? (
          <p className="text-sm text-muted-foreground">No commits yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-md bg-muted/30">
            <TooltipProvider>
              <svg
                width={width}
                height={height}
                className="block"
                role="img"
                aria-label="Git commit graph"
              >
                {/* Edges */}
                <g>
                  <AnimatePresence>
                    {commits.flatMap((c) =>
                      c.parents.map((pOid) => {
                        const parent = oidToNode.get(pOid)
                        if (!parent) return null
                        const x1 = nodeX(c.col)
                        const y1 = nodeY(c.row)
                        const x2 = nodeX(parent.col)
                        const y2 = nodeY(parent.row)
                        const d =
                          c.col === parent.col
                            ? `M ${x1} ${y1} L ${x2} ${y2}`
                            : `M ${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}`
                        return (
                          <motion.path
                            key={`${c.oid}-${pOid}`}
                            d={d}
                            fill="none"
                            stroke="var(--border)"
                            strokeWidth={2}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1, d }}
                            exit={{ opacity: 0 }}
                            transition={SPRING}
                          />
                        )
                      })
                    )}
                  </AnimatePresence>
                </g>

                {/* Nodes */}
                <g>
                  <AnimatePresence>
                    {commits.map((c) => {
                      const isHead = c.oid === headOid
                      const cx = nodeX(c.col)
                      const cy = nodeY(c.row)
                      const refsHere = branchesByOid.get(c.oid) ?? []
                      return (
                        <motion.g
                          key={c.oid}
                          initial={{ opacity: 0, scale: 0, x: cx, y: cy }}
                          animate={{ opacity: 1, scale: [0, 1.15, 1], x: cx, y: cy }}
                          exit={{ opacity: 0, scale: 0.4 }}
                          transition={{ ...SPRING, scale: { duration: 0.45, times: [0, 0.6, 1] } }}
                        >
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <g>
                                {isHead && (
                                  <motion.circle
                                    r={NODE_R + 5}
                                    fill="none"
                                    stroke="var(--primary)"
                                    strokeWidth={2}
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    transition={SPRING}
                                  />
                                )}
                                <circle
                                  r={NODE_R}
                                  fill={isHead ? 'var(--primary)' : 'var(--foreground)'}
                                  stroke="var(--background)"
                                  strokeWidth={2}
                                />
                              </g>
                            </TooltipTrigger>
                            <TooltipContent side="top">
                              <span className="font-mono">{c.oid.slice(0, 7)}</span>
                              {c.message ? ` — ${c.message}` : ''}
                            </TooltipContent>
                          </Tooltip>

                          {/* branch labels stacked above the node */}
                          {refsHere.map((ref, i) => {
                            const isCurrent = ref.name === head
                            const color = colorForBranch(branches.indexOf(ref))
                            const labelWidth = Math.max(28, ref.name.length * 6.5 + 12)
                            return (
                              <motion.g
                                key={ref.name}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: -(NODE_R + 14 + i * 18) }}
                                exit={{ opacity: 0 }}
                                transition={SPRING}
                              >
                                <rect
                                  x={-labelWidth / 2}
                                  y={-9}
                                  width={labelWidth}
                                  height={18}
                                  rx={4}
                                  fill={color}
                                  stroke={isCurrent ? 'var(--foreground)' : 'none'}
                                  strokeWidth={isCurrent ? 1.5 : 0}
                                />
                                <text
                                  textAnchor="middle"
                                  dy="0.32em"
                                  fontSize={10}
                                  fontFamily="var(--font-mono, monospace)"
                                  fill="#fff"
                                >
                                  {ref.name}
                                </text>
                              </motion.g>
                            )
                          })}
                        </motion.g>
                      )
                    })}
                  </AnimatePresence>
                </g>
              </svg>
            </TooltipProvider>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default RepoGraph
