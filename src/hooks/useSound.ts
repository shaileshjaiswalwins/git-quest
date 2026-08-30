import { useCallback, useEffect, useState } from 'react'
import {
  SOUND_KEY,
  initAudio,
  isSoundEnabled,
  playChapterComplete,
  playError,
  playLevelComplete,
  playStreak,
  playSuccess,
  setSoundEnabled,
} from '@/lib/sound'

/**
 * Thin React wrapper around src/lib/sound.ts. Reads/writes the shared localStorage flag
 * and re-renders any component using the hook (e.g. SoundToggle) when it changes.
 */
export function useSound() {
  const [enabled, setEnabled] = useState(isSoundEnabled)

  // Keep in sync if another tab (or another instance of this hook) toggles sound.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SOUND_KEY) setEnabled(isSoundEnabled())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const toggle = useCallback(() => {
    initAudio()
    const next = !isSoundEnabled()
    setSoundEnabled(next)
    setEnabled(next)
    if (next) playSuccess()
  }, [])

  return {
    enabled,
    toggle,
    initAudio,
    playSuccess,
    playError,
    playLevelComplete,
    playChapterComplete,
    playStreak,
  }
}
