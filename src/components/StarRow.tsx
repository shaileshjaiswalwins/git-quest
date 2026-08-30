import { motion } from 'framer-motion'
import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'

export function StarRow({
  stars,
  size = 'sm',
  animate = false,
  className,
}: {
  stars: 1 | 2 | 3
  size?: 'sm' | 'md'
  animate?: boolean
  className?: string
}) {
  const dim = size === 'sm' ? 'size-3' : 'size-4'
  return (
    <div className={cn('flex items-center gap-0.5', className)} aria-label={`${stars} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <motion.span
          key={n}
          initial={animate ? { opacity: 0, scale: 0 } : false}
          animate={{ opacity: 1, scale: 1 }}
          transition={
            animate
              ? { type: 'spring', stiffness: 420, damping: 20, delay: n * 0.09 }
              : undefined
          }
        >
          <Star
            className={cn(dim, n <= stars ? 'fill-primary text-primary' : 'text-muted-foreground/30')}
            strokeWidth={1.5}
          />
        </motion.span>
      ))}
    </div>
  )
}

export default StarRow
