import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Trophy } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { AppShell } from '@/components/AppShell'
import { RepoGraph } from '@/components/RepoGraph'
import { AutoGlossary } from '@/components/GlossaryTerm'
import { ConflictEditor } from '@/components/ConflictEditor'
import { Onboarding, shouldShowOnboarding } from '@/components/Onboarding'
import { CompletionSummary } from '@/components/CompletionSummary'
import { SoundToggle } from '@/components/SoundToggle'
import { DuelBanner } from '@/components/DuelBanner'
import { ChallengeShare } from '@/components/ChallengeShare'
import { runGitCommand, resolveConflictManually, getConflictInfo, type ConflictInfo } from '@/lib/git-commands'
import { git, getFs, REPO_DIR } from '@/lib/git-engine'
import { useSound } from '@/hooks/useSound'
import { parseChallengeFromLocation, clearChallengeFromLocation, type DuelPayload } from '@/lib/duel'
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
  const [levelIndex, setLevelIndex] = useState(() => {
    const challenge = parseChallengeFromLocation()
    const idx = challenge ? LEVELS.findIndex((l) => l.id === challenge.l) : -1
    return idx >= 0 ? idx : 0
  })
  const [lines, setLines] = useState<Line[]>([])
  const [input, setInput] = useState('')
  const [completions, setCompletions] = useState(() => loadCompletions())
  const [seenMilestones, setSeenMilestones] = useState<string[]>(() => loadSeenMilestones())
  const [levelWon, setLevelWon] = useState(false)
  const [wonStars, setWonStars] = useState<1 | 2 | 3>(3)
  const [wonMoves, setWonMoves] = useState(0)
  const [wonSeconds, setWonSeconds] = useState(0)
  const [chapterJustCompleted, setChapterJustCompleted] = useState<string | undefined>(undefined)
  const [commandCount, setCommandCount] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [scaffoldDismissed, setScaffoldDismissed] = useState(false)
  const [conflicts, setConflicts] = useState<ConflictInfo[]>([])
  const [showOnboarding, setShowOnboarding] = useState(() => shouldShowOnboarding())
  const [showSummary, setShowSummary] = useState(false)
  const [incomingChallenge] = useState<DuelPayload | null>(() => parseChallengeFromLocation())
  const [duelResult, setDuelResult] = useState<{ moves: number; seconds: number } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const levelStartRef = useRef<number>(Date.now())
  const sound = useSound()

  const level = LEVELS[levelIndex]
  const isLastLevel = levelIndex === LEVELS.length - 1
  const activeChallenge = incomingChallenge && incomingChallenge.l === level.id ? incomingChallenge : null

  const levelSummaries = useMemo(
    () => LEVELS.map((l) => ({ id: l.id, title: l.title, chapter: l.chapter })),
    [],
  )

  // Keeps a shareable challenge link stable across a refresh mid-attempt, but a
  // reload shouldn't re-show "you've been challenged" as if it just arrived.
  useEffect(() => {
    if (incomingChallenge) clearChallengeFromLocation()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    void (async () => {
      setLevelWon(false)
      setCommandCount(0)
      setScaffoldDismissed(false)
      setChapterJustCompleted(undefined)
      setConflicts([])
      setDuelResult(null)
      setLines([{ text: level.story, kind: 'output' }])
      await level.setup(ctx)
      levelStartRef.current = Date.now()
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
    // Web Audio requires a user-gesture to unlock; a returning user with sound
    // already enabled from a prior session gets a fresh, still-locked AudioContext
    // on reload, so re-unlock here rather than only from the mute toggle.
    sound.initAudio()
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
    setConflicts(result.conflicts && result.conflicts.length > 0 ? result.conflicts : getConflictInfo())
    if (result.ok) sound.playSuccess()
    else sound.playError()

    // Stagger the graph's "reward" redraw slightly behind the terminal's instant
    // text feedback so the two payoffs read as distinct beats, not one flash.
    const delay = result.ok ? 350 : 0
    window.setTimeout(() => setRefreshKey((k) => k + 1), delay)

    if (!levelWon) {
      const won = await level.checkWin(ctx).catch(() => false)
      if (won) {
        const stars = computeStars(nextCommandCount, level.parMoves)
        const elapsedSeconds = Math.max(1, Math.round((Date.now() - levelStartRef.current) / 1000))
        setLevelWon(true)
        setWonStars(stars)
        setWonMoves(nextCommandCount)
        setWonSeconds(elapsedSeconds)
        if (activeChallenge) setDuelResult({ moves: nextCommandCount, seconds: elapsedSeconds })
        setCompletions((prev) => {
          if (prev[level.id]) return prev
          const next = { ...prev, [level.id]: { stars } }
          saveCompletions(next)
          return next
        })
        const chapterNowDone = (() => {
          const chapterLevels = LEVELS.filter((l) => l.chapter === level.chapter)
          return chapterLevels.every((l) => l.id === level.id || completions[l.id])
        })()
        setChapterJustCompleted(chapterNowDone ? level.chapter : undefined)
        if (level.milestone && !seenMilestones.includes(level.milestone)) {
          setSeenMilestones((prev) => {
            const next = [...prev, level.milestone!]
            saveSeenMilestones(next)
            return next
          })
        }
        setLines((prev) => [...prev, { text: '✅ Level complete!', kind: 'output' }])
        if (isLastLevel) {
          sound.playChapterComplete()
          setShowSummary(true)
        } else if (chapterNowDone) {
          sound.playChapterComplete()
        } else {
          sound.playLevelComplete()
        }
      }
    }
  }

  function handleResolveConflict(path: string, resolution: 'ours' | 'theirs' | 'manual', manualText?: string) {
    void (async () => {
      const result =
        resolution === 'manual'
          ? await resolveConflictManually(path, manualText ?? '')
          : await runGitCommand(`git checkout --${resolution} ${path}`)
      if (result.output) {
        setLines((prev) => [...prev, { text: result.output, kind: result.ok ? 'output' : 'error' }])
      }
      setConflicts(getConflictInfo())
      setRefreshKey((k) => k + 1)
    })()
  }

  function handleNextLevel() {
    if (levelIndex < LEVELS.length - 1) setLevelIndex(levelIndex + 1)
  }

  const showScaffold =
    !!level.firstCommandSuggestion && !scaffoldDismissed && lines.length <= 1 && !levelWon

  return (
    <>
      <AppShell
        levels={levelSummaries}
        currentLevelId={level.id}
        completions={completions}
        onSelectLevel={handleSelectLevel}
        headerExtra={
          <>
            <Button variant="outline" size="icon-sm" onClick={() => setShowSummary(true)} aria-label="View recap">
              <Trophy className="size-4" />
            </Button>
            <SoundToggle />
          </>
        }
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
      {activeChallenge && (
        <DuelBanner challenge={activeChallenge} result={duelResult} className="mb-4" />
      )}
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

            {conflicts.length > 0 && (
              <div className="mt-3">
                <ConflictEditor conflicts={conflicts} onResolve={handleResolveConflict} />
              </div>
            )}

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
            {levelWon && (
              <ChallengeShare
                levelId={level.id}
                moves={wonMoves}
                seconds={wonSeconds}
                className="mt-3"
              />
            )}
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

      <Onboarding open={showOnboarding} onDismiss={() => setShowOnboarding(false)} />

      <Dialog open={showSummary} onOpenChange={setShowSummary}>
        <DialogContent className="max-w-lg">
          <DialogTitle className="sr-only">Your git-quest recap</DialogTitle>
          <CompletionSummary
            completions={completions}
            levels={levelSummaries}
            onClose={() => setShowSummary(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}

export default App
