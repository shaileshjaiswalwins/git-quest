import { motion } from 'framer-motion'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { StarRow } from '@/components/StarRow'
import { ChapterBadge } from '@/components/ChapterBadge'
import { cn } from '@/lib/utils'
import type { LevelCompletions } from '@/lib/progress'

export type LevelSummary = {
  id: string
  title: string
  chapter: string
}

export interface LevelSidebarProps {
  levels: LevelSummary[]
  currentLevelId: string
  completions: LevelCompletions
  onSelect: (id: string) => void
  className?: string
}

export function LevelSidebar({ levels, currentLevelId, completions, onSelect, className }: LevelSidebarProps) {
  const chapters = Array.from(new Set(levels.map((l) => l.chapter)))
  const completedIds = Object.keys(completions)
  const percent = levels.length > 0 ? Math.round((completedIds.length / levels.length) * 100) : 0

  return (
    <nav className={cn('flex h-full w-full flex-col gap-4', className)} aria-label="Level list">
      <div className="space-y-2 px-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-foreground">Progress</span>
          <span className="text-muted-foreground">{percent}%</span>
        </div>
        <Progress value={percent} />
      </div>

      <Separator />

      <div className="flex-1 space-y-5 overflow-y-auto px-1 pb-2">
        {chapters.map((chapter) => {
          const chapterLevels = levels.filter((l) => l.chapter === chapter)
          const chapterDone = chapterLevels.length > 0 && chapterLevels.every((l) => completions[l.id])
          return (
            <div key={chapter} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-2">
                <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                  {chapter}
                </h3>
                {chapterDone && <ChapterBadge chapter={chapter} className="scale-90" />}
              </div>
              <ul className="space-y-1">
                {chapterLevels.map((level) => {
                  const isCurrent = level.id === currentLevelId
                  const completion = completions[level.id]
                  return (
                    <li key={level.id}>
                      <motion.button
                        type="button"
                        onClick={() => onSelect(level.id)}
                        whileTap={{ scale: 0.97 }}
                        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors',
                          isCurrent
                            ? 'bg-primary text-primary-foreground'
                            : 'text-foreground hover:bg-muted',
                        )}
                      >
                        <span className="truncate">{level.title}</span>
                        {completion && (
                          <span className="flex shrink-0 items-center gap-1.5">
                            <StarRow
                              stars={completion.stars}
                              className={isCurrent ? '[&_svg]:text-primary-foreground [&_svg.fill-primary]:fill-primary-foreground' : undefined}
                            />
                            <Badge variant={isCurrent ? 'secondary' : 'outline'} className="shrink-0">
                              Done
                            </Badge>
                          </span>
                        )}
                      </motion.button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </nav>
  )
}

export default LevelSidebar
