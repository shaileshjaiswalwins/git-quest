import { useState } from 'react'
import { motion } from 'framer-motion'
import { Swords, Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { buildChallengeUrl, formatDuration, loadNickname, saveNickname } from '@/lib/duel'

export interface ChallengeShareProps {
  levelId: string
  moves: number
  seconds: number
  className?: string
}

/** After a clean level win, lets the player mint a "beat my score" link to send a friend. */
export function ChallengeShare({ levelId, moves, seconds, className }: ChallengeShareProps) {
  const [name, setName] = useState(() => loadNickname())
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  function handleGenerate() {
    const trimmed = name.trim() || 'A friend'
    saveNickname(trimmed)
    const url = buildChallengeUrl({ l: levelId, m: moves, s: seconds, n: trimmed })
    setLink(url)
    setCopied(false)
  }

  async function handleCopy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard unavailable — the link is still visible/selectable in the input below
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className={className}
    >
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 p-2.5">
        <Swords className="size-4 shrink-0 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">
          You beat this in {moves} moves / {formatDuration(seconds)}.
        </span>
        {!link ? (
          <div className="ml-auto flex items-center gap-1.5">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="h-7 w-28 text-xs"
              maxLength={24}
            />
            <Button type="button" size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={handleGenerate}>
              Challenge a friend
            </Button>
          </div>
        ) : (
          <div className="ml-auto flex w-full items-center gap-1.5 sm:w-auto">
            <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="h-7 min-w-0 flex-1 text-xs sm:w-56" />
            <Button type="button" size="sm" variant="secondary" className="h-7 shrink-0 px-2 text-xs" onClick={handleCopy}>
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  )
}

export default ChallengeShare
