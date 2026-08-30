import { motion } from 'framer-motion'
import { Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSound } from '@/hooks/useSound'
import { cn } from '@/lib/utils'

/** Self-contained speaker icon toggle. No props required. */
export function SoundToggle({ className }: { className?: string }) {
  const { enabled, toggle } = useSound()

  return (
    <motion.div whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
      <Button
        variant="outline"
        size="icon-sm"
        onClick={toggle}
        aria-label={enabled ? 'Mute sound' : 'Unmute sound'}
        aria-pressed={enabled}
        className={cn(className)}
      >
        {enabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
      </Button>
    </motion.div>
  )
}
