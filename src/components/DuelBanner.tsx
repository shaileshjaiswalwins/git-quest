import { motion } from 'framer-motion'
import { Swords, Trophy } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatDuration, type DuelPayload } from '@/lib/duel'

export interface DuelBannerProps {
  challenge: DuelPayload
  /** Present once the player has won the challenged level this run. */
  result?: { moves: number; seconds: number } | null
  className?: string
}

/** Shows an incoming async challenge before/while playing, then the head-to-head result once won. */
export function DuelBanner({ challenge, result, className }: DuelBannerProps) {
  const won = result ? result.moves <= challenge.m || result.seconds <= challenge.s : null
  const tie = result ? result.moves === challenge.m && result.seconds === challenge.s : false

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className={className}
    >
      <Card className="border-accent/40 bg-accent/5">
        <CardContent className="flex flex-col gap-2 py-3">
          <div className="flex items-center gap-2">
            <Swords className="size-4 text-accent-foreground" />
            <p className="text-sm font-medium text-foreground">
              {challenge.n} challenged you on this level
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            Beat{' '}
            <span className="font-mono text-foreground">
              {challenge.m} moves / {formatDuration(challenge.s)}
            </span>{' '}
            to win the duel.
          </p>

          {result && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="mt-1 flex items-center gap-2"
            >
              <Trophy className={won ? 'size-4 text-accent-foreground' : 'size-4 text-muted-foreground'} />
              <Badge variant={won ? 'default' : 'secondary'}>
                {tie ? "It's a tie!" : won ? 'You won the duel 🎉' : 'They win this round'}
              </Badge>
              <span className="text-xs text-muted-foreground">
                your run: {result.moves} moves / {formatDuration(result.seconds)}
              </span>
            </motion.div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}

export default DuelBanner
