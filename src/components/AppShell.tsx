import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LevelSidebar, type LevelSummary } from '@/components/LevelSidebar'
import { ObjectivePanel, type ObjectivePanelProps } from '@/components/ObjectivePanel'
import { cn } from '@/lib/utils'
import type { LevelCompletions } from '@/lib/progress'

const THEME_KEY = 'git-quest-theme'

function useThemeToggle() {
  const [isDark, setIsDark] = useState(() => {
    if (typeof document === 'undefined') return false
    return document.documentElement.classList.contains('dark')
  })

  useEffect(() => {
    try {
      const stored = localStorage.getItem(THEME_KEY)
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches
      const dark = stored ? stored === 'dark' : !!prefersDark
      document.documentElement.classList.toggle('dark', dark)
      setIsDark(dark)
    } catch {
      // ignore storage/env errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function toggle() {
    setIsDark((prev) => {
      const next = !prev
      document.documentElement.classList.toggle('dark', next)
      try {
        localStorage.setItem(THEME_KEY, next ? 'dark' : 'light')
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  return { isDark, toggle }
}

export interface AppShellProps {
  levels: LevelSummary[]
  currentLevelId: string
  completions: LevelCompletions
  onSelectLevel: (id: string) => void
  objective: ObjectivePanelProps
  children: ReactNode
  className?: string
  /** Extra controls rendered in the header, left of the theme toggle (e.g. sound mute, recap). */
  headerExtra?: ReactNode
}

export function AppShell({
  levels,
  currentLevelId,
  completions,
  onSelectLevel,
  objective,
  children,
  className,
  headerExtra,
}: AppShellProps) {
  const { isDark, toggle } = useThemeToggle()
  const [drawerOpen, setDrawerOpen] = useState(false)

  function handleSelect(id: string) {
    onSelectLevel(id)
    setDrawerOpen(false)
  }

  return (
    <div className={cn('flex h-svh w-full flex-col bg-background text-foreground md:flex-row', className)}>
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-sidebar p-3 md:flex md:flex-col">
        <LevelSidebar
          levels={levels}
          currentLevelId={currentLevelId}
          completions={completions}
          onSelect={handleSelect}
        />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              key="scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-40 bg-black/40 md:hidden"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.div
              key="drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 38 }}
              className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[80vw] flex-col border-r border-border bg-sidebar p-3 md:hidden"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold">Levels</span>
                <Button variant="ghost" size="icon-sm" onClick={() => setDrawerOpen(false)} aria-label="Close menu">
                  <X className="size-4" />
                </Button>
              </div>
              <LevelSidebar
                levels={levels}
                currentLevelId={currentLevelId}
                completions={completions}
                onSelect={handleSelect}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open level menu"
            >
              <Menu className="size-4" />
            </Button>
            <span className="text-sm font-semibold tracking-tight">Git Quest</span>
          </div>
          <div className="flex items-center gap-2">
            {headerExtra}
            <motion.div whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={toggle}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              >
                {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </Button>
            </motion.div>
          </div>
        </header>

        <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <ObjectivePanel {...objective} />
          <div className="min-w-0 flex-1">{children}</div>
        </main>
      </div>
    </div>
  )
}

export default AppShell
