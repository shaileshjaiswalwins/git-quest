import { motion } from 'framer-motion'
import { Award } from 'lucide-react'
import { cn } from '@/lib/utils'

const CHAPTER_TITLES: Record<string, string> = {
  'Chapter 1: The Basics': 'Save Point Starter',
  'Chapter 2: Parallel Timelines': 'Timeline Master',
  'Chapter 3: Time Travel': 'Time Traveler',
}

export function chapterBadgeName(chapter: string): string {
  return CHAPTER_TITLES[chapter] ?? chapter
}

export function ChapterBadge({ chapter, className }: { chapter: string; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 24 }}
      className={cn(
        'flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground',
        className,
      )}
      title={`Chapter complete: ${chapterBadgeName(chapter)}`}
    >
      <Award className="size-3.5 text-primary" strokeWidth={2.2} />
      {chapterBadgeName(chapter)}
    </motion.div>
  )
}

export default ChapterBadge
