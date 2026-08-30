import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export interface ObjectivePanelProps {
  title: string
  story: string
  hint: string
  success?: boolean
  className?: string
}

export function ObjectivePanel({ title, story, hint, success = false, className }: ObjectivePanelProps) {
  const [hintOpen, setHintOpen] = useState(false)

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <CardTitle className="text-base">{title}</CardTitle>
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
        <p className="text-sm text-muted-foreground">{story}</p>

        {!hintOpen && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setHintOpen(true)}
          >
            Show hint
          </Button>
        )}

        <AnimatePresence initial={false}>
          {hintOpen && (
            <motion.div
              key="hint"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="overflow-hidden"
            >
              <div className="rounded-lg border border-border bg-muted/50 p-3 text-sm text-foreground">
                {hint}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  )
}

export default ObjectivePanel
