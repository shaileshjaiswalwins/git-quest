import { useState } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { ConflictInfo } from '@/lib/git-commands'

export type { ConflictInfo }

export interface ConflictEditorProps {
  conflicts: ConflictInfo[]
  onResolve: (path: string, resolution: 'ours' | 'theirs' | 'manual', manualText?: string) => void
  className?: string
}

/** Raw `<<<<<<< ours / ======= / >>>>>>> theirs` markers, for the "edit manually" fallback. */
function conflictMarkerText(conflict: ConflictInfo): string {
  return `<<<<<<< yours\n${conflict.ours}\n=======\n${conflict.theirs}\n>>>>>>> theirs`
}

function ConflictFile({
  conflict,
  onResolve,
}: {
  conflict: ConflictInfo
  onResolve: ConflictEditorProps['onResolve']
}) {
  const [editing, setEditing] = useState(false)
  const [manualText, setManualText] = useState(() => conflictMarkerText(conflict))
  const [resolved, setResolved] = useState<'ours' | 'theirs' | 'manual' | null>(null)

  function pick(resolution: 'ours' | 'theirs') {
    setResolved(resolution)
    onResolve(conflict.path, resolution)
  }

  function submitManual() {
    setResolved('manual')
    onResolve(conflict.path, 'manual', manualText)
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-2 rounded-lg border border-border bg-muted/40 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <code className="text-xs font-medium text-foreground">{conflict.path}</code>
        {resolved && (
          <Badge variant="outline" className="font-normal text-accent-foreground">
            resolved: {resolved === 'manual' ? 'manual edit' : resolved}
          </Badge>
        )}
      </div>

      {!editing ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => pick('ours')}
              className={cn(
                'rounded-lg border border-border bg-background p-2 text-left text-xs transition-colors hover:border-primary/50',
                resolved === 'ours' && 'border-primary ring-1 ring-primary/40',
              )}
            >
              <div className="mb-1 font-medium text-muted-foreground">Yours</div>
              <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[0.7rem] text-foreground">
                {conflict.ours || '(empty)'}
              </pre>
            </button>
            <button
              type="button"
              onClick={() => pick('theirs')}
              className={cn(
                'rounded-lg border border-border bg-background p-2 text-left text-xs transition-colors hover:border-primary/50',
                resolved === 'theirs' && 'border-primary ring-1 ring-primary/40',
              )}
            >
              <div className="mb-1 font-medium text-muted-foreground">Theirs</div>
              <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[0.7rem] text-foreground">
                {conflict.theirs || '(empty)'}
              </pre>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => pick('ours')}>
              Use Yours
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => pick('theirs')}>
              Use Theirs
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
              Edit manually
            </Button>
          </div>
        </>
      ) : (
        <div className="space-y-2">
          <textarea
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            rows={8}
            className="w-full resize-y rounded-lg border border-border bg-background p-2 font-mono text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            spellCheck={false}
          />
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={submitManual}>
              Save resolution
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </motion.div>
  )
}

/** Surfaces a real merge conflict for the player to resolve — two labeled panels
 *  (Yours / Theirs) first, raw conflict-marker editing as an opt-in fallback. */
export function ConflictEditor({ conflicts, onResolve, className }: ConflictEditorProps) {
  if (conflicts.length === 0) return null

  return (
    <Card className={cn('overflow-hidden border-destructive/30', className)}>
      <CardHeader className="flex flex-row items-center gap-2">
        <AlertTriangle className="size-4 text-destructive" />
        <CardTitle className="text-base">Merge conflict</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Both branches changed the same lines. Pick a side for each file below, or edit it by
          hand, then <code className="text-xs">git add</code> and{' '}
          <code className="text-xs">git commit</code> to finish the merge.
        </p>
        {conflicts.map((c) => (
          <ConflictFile key={c.path} conflict={c} onResolve={onResolve} />
        ))}
      </CardContent>
    </Card>
  )
}

export default ConflictEditor
