import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AppShell } from '@/components/AppShell'
import { RepoGraph } from '@/components/RepoGraph'
import { runGitCommand } from '@/lib/git-commands'
import { git, getFs, REPO_DIR } from '@/lib/git-engine'
import { LEVELS } from '@/levels'
import type { LevelContext } from '@/levels/types'

type Line = { text: string; kind: 'input' | 'output' | 'error' }

const PROGRESS_KEY = 'git-quest-completed'

function loadCompleted(): string[] {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY)
    return raw ? (JSON.parse(raw) as string[]) : []
  } catch {
    return []
  }
}

function saveCompleted(ids: string[]) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(ids))
  } catch {
    // ignore storage errors
  }
}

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
  const [completedIds, setCompletedIds] = useState<string[]>(() => loadCompleted())
  const [levelWon, setLevelWon] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)

  const level = LEVELS[levelIndex]

  const levelSummaries = useMemo(
    () => LEVELS.map((l) => ({ id: l.id, title: l.title, chapter: l.chapter })),
    [],
  )

  useEffect(() => {
    void (async () => {
      setLevelWon(false)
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

    const result = await runGitCommand(command)
    if (result.output) {
      setLines((prev) => [...prev, { text: result.output, kind: result.ok ? 'output' : 'error' }])
    }
    setRefreshKey((k) => k + 1)

    if (!levelWon) {
      const won = await level.checkWin(ctx).catch(() => false)
      if (won) {
        setLevelWon(true)
        setCompletedIds((prev) => {
          if (prev.includes(level.id)) return prev
          const next = [...prev, level.id]
          saveCompleted(next)
          return next
        })
        setLines((prev) => [...prev, { text: '✅ Level complete!', kind: 'output' }])
      }
    }
  }

  function handleNextLevel() {
    if (levelIndex < LEVELS.length - 1) setLevelIndex(levelIndex + 1)
  }

  return (
    <AppShell
      levels={levelSummaries}
      currentLevelId={level.id}
      completedIds={completedIds}
      onSelectLevel={handleSelectLevel}
      objective={{
        title: level.title,
        story: level.story,
        hint: level.hint,
        success: levelWon,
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
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2 }}
                  className={
                    line.kind === 'input'
                      ? 'text-foreground'
                      : line.kind === 'error'
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                  }
                >
                  {line.text}
                </motion.div>
              ))}
            </div>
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
