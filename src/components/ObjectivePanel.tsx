import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AutoGlossary } from '@/components/GlossaryTerm'
import { StarRow } from '@/components/StarRow'
import { ChapterBadge } from '@/components/ChapterBadge'
import { cn } from '@/lib/utils'
import type { HintTiers } from '@/levels/types'

export interface ObjectivePanelProps {
  title: string
  story: string
  hints: HintTiers
  metaphorLabel?: string
  success?: boolean
  stars?: 1 | 2 | 3
  /** Set to the chapter name when finishing this level just completed that chapter. */
  chapterJustCompleted?: string
  className?: string
}

export function ObjectivePanel({
  title,
  story,
  hints,
  metaphorLabel,
  success = false,
  stars,
  chapterJustCompleted,
  className,
}: ObjectivePanelProps) {
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2 | 3>(0)

  // Reset hint progress whenever the objective (level) changes.
  useEffect(() => {
    setHintLevel(0)
  }, [title])

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle className="text-base">{title}</CardTitle>
          {metaphorLabel && (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              {metaphorLabel}
            </Badge>
          )}
        </div>
        <AnimatePresence>
          {success && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
            >
              <Check className="size-3.5" strokeWidth={3} />
            </motion.div>
          )}
        </AnimatePresence>
      </CardHeader>

      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          <AutoGlossary text={story} />
        </p>

        <AnimatePresence>
          {success && (
            <motion.div
              key="success-sequence"
              initial="hidden"
              animate="show"
              variants={{
                hidden: {},
                show: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
              }}
              className="flex flex-wrap items-center gap-3"
            >
              {stars && (
                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 6 },
                    show: { opacity: 1, y: 0 },
                  }}
                  className="flex items-center gap-1.5"
                >
                  <span className="text-xs text-muted-foreground">Clean solve:</span>
                  <StarRow stars={stars} animate size="md" />
                </motion.div>
              )}
              {chapterJustCompleted && (
                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 6 },
                    show: { opacity: 1, y: 0 },
                  }}
                >
                  <ChapterBadge chapter={chapterJustCompleted} />
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {hintLevel === 0 && (
          <Button type="button" variant="outline" size="sm" onClick={() => setHintLevel(1)}>
            Nudge me
          </Button>
        )}

        <AnimatePresence initial={false}>
          {hintLevel > 0 && (
            <motion.div
              key="hints"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="overflow-hidden"
            >
              <div className="space-y-2 rounded-lg border border-border bg-muted/50 p-3 text-sm text-foreground">
                {hints.slice(0, hintLevel).map((h, i) => (
                  <p key={i} className={i > 0 ? 'border-t border-border pt-2' : undefined}>
                    <AutoGlossary text={h} />
                  </p>
                ))}
                {hintLevel < 3 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => setHintLevel((l) => (l < 3 ? ((l + 1) as 0 | 1 | 2 | 3) : l))}
                  >
                    Show more
                  </Button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  )
}

export default ObjectivePanel
