import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AppShell } from '@/components/AppShell'
import { RepoGraph } from '@/components/RepoGraph'
import { AutoGlossary } from '@/components/GlossaryTerm'
import { runGitCommand } from '@/lib/git-commands'
import { git, getFs, REPO_DIR } from '@/lib/git-engine'
import {
  computeStars,
  loadCompletions,
  loadSeenMilestones,
  saveCompletions,
  saveSeenMilestones,
} from '@/lib/progress'
import { LEVELS } from '@/levels'
import type { LevelContext } from '@/levels/types'

type Line = { text: string; kind: 'input' | 'output' | 'error' }

const ctx: LevelContext = {
  git,
  fs: getFs(),
  dir: REPO_DIR,
  runGitCommand,
}

function App() {
  const [levelIndex, setLevelIndex] = useState(0)
  const [lines, setLines] = useState<Line[]>([])
  const [input, setInput] = useState('')
  const [completions, setCompletions] = useState(() => loadCompletions())
  const [seenMilestones, setSeenMilestones] = useState<string[]>(() => loadSeenMilestones())
  const [levelWon, setLevelWon] = useState(false)
  const [wonStars, setWonStars] = useState<1 | 2 | 3>(3)
  const [chapterJustCompleted, setChapterJustCompleted] = useState<string | undefined>(undefined)
  const [commandCount, setCommandCount] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [scaffoldDismissed, setScaffoldDismissed] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const level = LEVELS[levelIndex]

  const levelSummaries = useMemo(
    () => LEVELS.map((l) => ({ id: l.id, title: l.title, chapter: l.chapter })),
    [],
  )

  useEffect(() => {
    void (async () => {
      setLevelWon(false)
      setCommandCount(0)
      setScaffoldDismissed(false)
      setChapterJustCompleted(undefined)
      setLines([{ text: level.story, kind: 'output' }])
      await level.setup(ctx)
      setRefreshKey((k) => k + 1)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [lines])

  function handleSelectLevel(id: string) {
    const idx = LEVELS.findIndex((l) => l.id === id)
    if (idx >= 0) setLevelIndex(idx)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const command = input
    setInput('')
    if (!command.trim()) return
    setLines((prev) => [...prev, { text: `$ ${command}`, kind: 'input' }])
    setScaffoldDismissed(true)

    const result = await runGitCommand(command)
    const nextCommandCount = commandCount + 1
    setCommandCount(nextCommandCount)
    if (result.output) {
      setLines((prev) => [...prev, { text: result.output, kind: result.ok ? 'output' : 'error' }])
    }

    // Stagger the graph's "reward" redraw slightly behind the terminal's instant
    // text feedback so the two payoffs read as distinct beats, not one flash.
    const delay = result.ok ? 350 : 0
    window.setTimeout(() => setRefreshKey((k) => k + 1), delay)

    if (!levelWon) {
      const won = await level.checkWin(ctx).catch(() => false)
      if (won) {
        const stars = computeStars(nextCommandCount, level.parMoves)
        setLevelWon(true)
        setWonStars(stars)
        setCompletions((prev) => {
          if (prev[level.id]) return prev
          const next = { ...prev, [level.id]: { stars } }
          saveCompletions(next)
          return next
        })
        setChapterJustCompleted(() => {
          const chapterLevels = LEVELS.filter((l) => l.chapter === level.chapter)
          const allDone = chapterLevels.every(
            (l) => l.id === level.id || completions[l.id],
          )
          return allDone ? level.chapter : undefined
        })
        if (level.milestone && !seenMilestones.includes(level.milestone)) {
          setSeenMilestones((prev) => {
            const next = [...prev, level.milestone!]
            saveSeenMilestones(next)
            return next
          })
        }
        setLines((prev) => [...prev, { text: '✅ Level complete!', kind: 'output' }])
      }
    }
  }

  function handleNextLevel() {
    if (levelIndex < LEVELS.length - 1) setLevelIndex(levelIndex + 1)
  }

  const showScaffold =
    !!level.firstCommandSuggestion && !scaffoldDismissed && lines.length <= 1 && !levelWon

  return (
    <AppShell
      levels={levelSummaries}
      currentLevelId={level.id}
      completions={completions}
      onSelectLevel={handleSelectLevel}
      objective={{
        title: level.title,
        story: level.story,
        hints: level.hints,
        metaphorLabel: level.metaphorLabel,
        success: levelWon,
        stars: levelWon ? wonStars : undefined,
        chapterJustCompleted,
      }}
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">Terminal</CardTitle>
          </CardHeader>
          <CardContent>
            <div
              ref={scrollRef}
              className="h-64 overflow-y-auto rounded-md bg-muted/50 p-3 font-mono text-sm space-y-1"
            >
              {lines.map((line, i) => (
                <motion.div
                  key={i}
                  initial={
                    line.kind === 'error'
                      ? { opacity: 0, x: [0, -3, 3, -1, 0] }
                      : { opacity: 0, x: -4 }
                  }
                  animate={{ opacity: 1, x: line.kind === 'error' ? [0, -3, 3, -1, 0] : 0 }}
                  transition={{ duration: line.kind === 'error' ? 0.25 : 0.2 }}
                  className={
                    line.kind === 'input'
                      ? 'text-foreground'
                      : line.kind === 'error'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-muted-foreground'
                  }
                >
                  <AutoGlossary text={line.text} />
                </motion.div>
              ))}
            </div>

            {showScaffold && (
              <motion.button
                type="button"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                onClick={() => {
                  setInput(level.firstCommandSuggestion ?? '')
                  setScaffoldDismissed(true)
                }}
                className="mt-3 flex w-full items-center justify-between gap-2 rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-left text-xs text-muted-foreground hover:bg-muted"
              >
                <span>
                  Try typing: <span className="font-mono text-foreground">{level.firstCommandSuggestion}</span>
                </span>
                <span className="shrink-0 text-[10px] uppercase tracking-wide">click to fill</span>
              </motion.button>
            )}

            <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
              <input
                autoFocus
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="git ..."
                className="flex-1 rounded-md border border-input bg-background px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </form>
            {levelWon && levelIndex < LEVELS.length - 1 && (
              <button
                type="button"
                onClick={handleNextLevel}
                className="mt-3 w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
              >
                Next level →
              </button>
            )}
          </CardContent>
        </Card>

        <RepoGraph refreshKey={refreshKey} />
      </div>
    </AppShell>
  )
}

export default App
