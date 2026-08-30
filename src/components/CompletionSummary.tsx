import { useMemo, useRef, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

export interface CompletionSummaryLevel {
  id: string
  title: string
  chapter: string
}

export interface CompletionSummaryProps {
  completions: Record<string, { stars: number }>
  levels: CompletionSummaryLevel[]
  onClose?: () => void
  /** 'full' for an end-of-game screen, 'recap' for a compact per-chapter checkpoint. */
  variant?: 'full' | 'recap'
}

/** Derives a plausible git-command "skill" name from a level id/title, best-effort, additive-only. */
const COMMAND_SKILL_MAP: { match: RegExp; skill: string }[] = [
  { match: /init/i, skill: 'init' },
  { match: /add/i, skill: 'add' },
  { match: /commit/i, skill: 'commit' },
  { match: /branch/i, skill: 'branch' },
  { match: /merge|collision/i, skill: 'merge' },
  { match: /rebase/i, skill: 'rebase' },
  { match: /cherry/i, skill: 'cherry-pick' },
  { match: /stash/i, skill: 'stash' },
  { match: /tag/i, skill: 'tag' },
  { match: /reset|rescue|reflog/i, skill: 'reset' },
  { match: /push/i, skill: 'push' },
  { match: /pull|fetch/i, skill: 'pull' },
  { match: /clone/i, skill: 'clone' },
]

function deriveSkills(completions: Record<string, { stars: number }>, levels: CompletionSummaryLevel[]): string[] {
  const done = new Set(Object.keys(completions))
  const skills = new Set<string>()
  for (const lvl of levels) {
    if (!done.has(lvl.id)) continue
    const haystack = `${lvl.id} ${lvl.title}`
    for (const { match, skill } of COMMAND_SKILL_MAP) {
      if (match.test(haystack)) skills.add(skill)
    }
  }
  return Array.from(skills)
}

function buildShareText(completedCount: number, total: number, totalStars: number, skills: string[]): string {
  return [
    `I just cleared ${completedCount}/${total} levels of git-quest`,
    `⭐ ${totalStars} stars earned`,
    `Skills unlocked: ${skills.join(', ') || 'getting started'}`,
    `A personal keepsake, not an accredited certificate.`,
  ].join('\n')
}

function drawCard(
  canvas: HTMLCanvasElement,
  opts: { completedCount: number; total: number; totalStars: number; skills: string[] },
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height

  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#0f172a')
  bg.addColorStop(1, '#1e293b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  ctx.strokeStyle = 'rgba(255,255,255,0.15)'
  ctx.lineWidth = 4
  ctx.strokeRect(16, 16, w - 32, h - 32)

  ctx.fillStyle = '#f8fafc'
  ctx.font = 'bold 44px system-ui, sans-serif'
  ctx.fillText('git-quest', 48, 96)

  ctx.fillStyle = '#94a3b8'
  ctx.font = '20px system-ui, sans-serif'
  ctx.fillText('Completion Recap', 48, 128)

  ctx.fillStyle = '#f8fafc'
  ctx.font = 'bold 32px system-ui, sans-serif'
  ctx.fillText(`${opts.completedCount} / ${opts.total} levels complete`, 48, 190)
  ctx.fillText(`⭐ ${opts.totalStars} stars`, 48, 232)

  ctx.fillStyle = '#94a3b8'
  ctx.font = '18px system-ui, sans-serif'
  ctx.fillText('Skills unlocked:', 48, 280)

  ctx.font = '16px system-ui, sans-serif'
  let x = 48
  let y = 316
  for (const skill of opts.skills) {
    const label = skill
    const metrics = ctx.measureText(label)
    const chipW = metrics.width + 24
    if (x + chipW > w - 48) {
      x = 48
      y += 36
    }
    ctx.fillStyle = 'rgba(99,102,241,0.25)'
    ctx.beginPath()
    ;(ctx as CanvasRenderingContext2D & { roundRect: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect(
      x,
      y - 22,
      chipW,
      30,
      15,
    )
    ctx.fill()
    ctx.fillStyle = '#c7d2fe'
    ctx.fillText(label, x + 12, y)
    x += chipW + 10
  }

  ctx.fillStyle = '#64748b'
  ctx.font = '13px system-ui, sans-serif'
  ctx.fillText('A personal keepsake, not an accredited certificate.', 48, h - 32)
}

/** End-of-game or per-chapter recap card: stats, skill chips, PNG export, shareable text. */
export function CompletionSummary({ completions, levels, onClose, variant = 'full' }: CompletionSummaryProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [copied, setCopied] = useState(false)

  const total = levels.length
  const completedCount = useMemo(
    () => levels.filter((lvl) => completions[lvl.id]).length,
    [levels, completions],
  )
  const totalStars = useMemo(
    () => Object.values(completions).reduce((sum, c) => sum + (c.stars ?? 0), 0),
    [completions],
  )
  const skills = useMemo(() => deriveSkills(completions, levels), [completions, levels])

  const handleDownload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 500
    drawCard(canvas, { completedCount, total, totalStars, skills })
    const url = canvas.toDataURL('image/png')
    const img = new Image()
    img.src = url
    if (canvasRef.current) {
      const displayCtx = canvasRef.current.getContext('2d')
      canvasRef.current.width = canvas.width
      canvasRef.current.height = canvas.height
      if (displayCtx) displayCtx.drawImage(canvas, 0, 0)
    }
    // Viewer sandboxes may block script-driven downloads; render to the visible
    // canvas above as a fallback so the image is always at least viewable/save-as-able.
    const link = document.createElement('a')
    link.href = url
    link.download = 'git-quest-recap.png'
    link.click()
  }

  const handleCopy = async () => {
    const text = buildShareText(completedCount, total, totalStars, skills)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard unavailable — no-op
    }
  }

  const isFull = variant === 'full'

  return (
    <Card className={isFull ? 'mx-auto w-full max-w-lg' : 'w-full'}>
      <CardHeader>
        <CardTitle>{isFull ? 'Your git-quest recap' : 'Chapter recap'}</CardTitle>
        <CardDescription>
          {completedCount} / {total} levels complete · ⭐ {totalStars} stars
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Git skills unlocked</p>
          <div className="flex flex-wrap gap-1.5">
            {skills.length > 0 ? (
              skills.map((skill) => (
                <Badge key={skill} variant="secondary">
                  {skill}
                </Badge>
              ))
            ) : (
              <span className="text-sm text-muted-foreground">Complete a level to unlock your first skill.</span>
            )}
          </div>
        </div>

        <canvas ref={canvasRef} className="hidden w-full rounded-lg ring-1 ring-foreground/10 sm:block" />

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={handleDownload}>
            Download PNG
          </Button>
          <Button size="sm" variant="outline" onClick={handleCopy}>
            {copied ? 'Copied!' : 'Copy shareable text'}
          </Button>
          {onClose && (
            <Button size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
          )}
        </div>

        <p className="text-xs text-muted-foreground">A personal keepsake, not an accredited certificate.</p>
      </CardContent>
    </Card>
  )
}
