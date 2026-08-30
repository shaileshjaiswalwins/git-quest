/**
 * Web Audio sound system — small synthesized cues (oscillators only, no audio files).
 * Default OFF; persisted in localStorage under SOUND_KEY. Call initAudio() from a real
 * user gesture handler (terminal submit / toggle click) to unlock the AudioContext.
 */

export const SOUND_KEY = 'git-quest:sound-enabled'

let ctx: AudioContext | null = null
let enabled = loadEnabled()

function loadEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === 'true'
  } catch {
    return false
  }
}

function persistEnabled(value: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, String(value))
  } catch {
    // ignore storage errors
  }
}

export function isSoundEnabled(): boolean {
  return enabled
}

export function setSoundEnabled(value: boolean) {
  enabled = value
  persistEnabled(value)
}

export function toggleSound(): boolean {
  setSoundEnabled(!enabled)
  return enabled
}

/** Lazily creates (or resumes) the shared AudioContext. Call from a user gesture handler. */
export function initAudio() {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return
      ctx = new Ctor()
    }
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }
  } catch {
    // AudioContext unavailable — no-op
  }
}

/** Plays a single tone with a linear frequency ramp and a short gain envelope. Never throws. */
function tone(
  startFreq: number,
  endFreq: number,
  startTime: number,
  duration: number,
  peakGain = 0.12,
  type: OscillatorType = 'sine',
) {
  if (!ctx) return
  try {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(startFreq, startTime)
    osc.frequency.linearRampToValueAtTime(endFreq, startTime + duration)

    const cappedGain = Math.min(peakGain, 0.15)
    gain.gain.setValueAtTime(0.0001, startTime)
    gain.gain.linearRampToValueAtTime(cappedGain, startTime + duration * 0.2)
    gain.gain.linearRampToValueAtTime(0.0001, startTime + duration)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(startTime)
    osc.stop(startTime + duration + 0.02)
  } catch {
    // no-op
  }
}

function guard(fn: () => void) {
  if (!enabled) return
  if (!ctx) return
  try {
    fn()
  } catch {
    // never throw from sound playback
  }
}

/** Rising sine, ~80ms: 600Hz -> 900Hz. */
export function playSuccess() {
  guard(() => {
    if (!ctx) return
    const t = ctx.currentTime
    tone(600, 900, t, 0.08, 0.12)
  })
}

/** Falling tone, ~120ms: 180Hz -> 120Hz. */
export function playError() {
  guard(() => {
    if (!ctx) return
    const t = ctx.currentTime
    tone(180, 120, t, 0.12, 0.1, 'triangle')
  })
}

/** Two-note rise, ~300ms: C5 -> E5. */
export function playLevelComplete() {
  guard(() => {
    if (!ctx) return
    const t = ctx.currentTime
    tone(523.25, 523.25, t, 0.14, 0.13)
    tone(659.25, 659.25, t + 0.15, 0.15, 0.13)
  })
}

/** Four-note arpeggio, ~700ms: C-E-G-C. */
export function playChapterComplete() {
  guard(() => {
    if (!ctx) return
    const t = ctx.currentTime
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((freq, i) => {
      const start = t + i * 0.17
      tone(freq, freq, start, 0.18, 0.13)
    })
  })
}

/** Rising blip whose pitch climbs with streak length, capped so it never gets shrill. */
export function playStreak(streakIndex: number) {
  guard(() => {
    if (!ctx) return
    const t = ctx.currentTime
    const capped = Math.min(streakIndex, 8)
    const freq = 700 + capped * 40
    tone(freq, freq * 1.15, t, 0.09, 0.1)
  })
}
