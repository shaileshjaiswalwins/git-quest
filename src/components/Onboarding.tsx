import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

const SEEN_KEY = 'git-quest:onboarding-seen'

const STEPS = [
  {
    title: 'A real sandbox',
    body: "This is a real git sandbox running in your browser — nothing to install, nothing you can break permanently.",
  },
  {
    title: 'Type to play',
    body: 'Type commands in the terminal below; a highlighted suggestion shows you the first one.',
  },
  {
    title: 'Your progress',
    body: 'Progress saves in this browser only — finish the game for a shareable recap.',
  },
]

function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return true
  }
}

function markOnboardingSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    // ignore storage errors
  }
}

export interface OnboardingProps {
  open: boolean
  onDismiss: () => void
}

/** Dismissible 3-step coachmark walkthrough. Advisory overlay only — never gates the terminal underneath. */
export function Onboarding({ open, onDismiss }: OnboardingProps) {
  const [step, setStep] = useState(0)

  if (!open) return null

  const finish = () => {
    markOnboardingSeen()
    onDismiss()
  }

  const isLast = step === STEPS.length - 1
  const current = STEPS[step]

  return (
    <AnimatePresence>
      <motion.div
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 sm:bottom-6 sm:justify-end sm:pr-6"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
      >
        <Card className="pointer-events-auto w-full max-w-sm shadow-lg ring-1 ring-foreground/10">
          <CardContent className="flex flex-col gap-3">
            <div className="flex items-center gap-1.5">
              {STEPS.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i === step ? 'w-6 bg-primary' : 'w-1.5 bg-muted-foreground/30'
                  }`}
                />
              ))}
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{current.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{current.body}</p>
            </div>
            <div className="flex items-center justify-between pt-1">
              <Button variant="ghost" size="sm" onClick={finish}>
                Skip
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (isLast) finish()
                  else setStep((s) => s + 1)
                }}
              >
                {isLast ? "Let's go" : 'Next'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </AnimatePresence>
  )
}

/** Reads the component's own "seen" localStorage flag. Use to decide the initial `open` value. */
export function shouldShowOnboarding(): boolean {
  return !hasSeenOnboarding()
}
