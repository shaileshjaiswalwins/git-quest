// Duel mode: an async, no-backend "beat my score" challenge. The challenger's
// result (level, move count, time) rides entirely in the URL as a compact
// base64 payload — no server, no accounts. Whoever opens the link gets
// dropped into the same seeded level with a target to beat.

export interface DuelPayload {
  /** Level id being challenged on. */
  l: string
  /** Challenger's move count (commands issued) for their winning run. */
  m: number
  /** Challenger's time-to-solve, in whole seconds. */
  s: number
  /** Challenger's display name, free text, best-effort — never trusted as an identity. */
  n: string
}

const PARAM = 'duel'
const NICKNAME_KEY = 'git-quest:nickname'

function toBase64Url(json: string): string {
  const b64 = btoa(unescape(encodeURIComponent(json)))
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): string {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  return decodeURIComponent(escape(atob(padded)))
}

export function buildChallengeUrl(payload: DuelPayload): string {
  const encoded = toBase64Url(JSON.stringify(payload))
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set(PARAM, encoded)
  return url.toString()
}

/** Reads a challenge payload from the current page URL, if present and well-formed. */
export function parseChallengeFromLocation(): DuelPayload | null {
  try {
    const url = new URL(window.location.href)
    const raw = url.searchParams.get(PARAM)
    if (!raw) return null
    const parsed = JSON.parse(fromBase64Url(raw)) as Partial<DuelPayload>
    if (typeof parsed.l !== 'string' || typeof parsed.m !== 'number' || typeof parsed.s !== 'number') {
      return null
    }
    return {
      l: parsed.l,
      m: parsed.m,
      s: parsed.s,
      n: typeof parsed.n === 'string' && parsed.n.trim() ? parsed.n.trim().slice(0, 24) : 'A friend',
    }
  } catch {
    return null
  }
}

/** Strips the duel param from the visible URL without a reload, so a page refresh
 *  mid-attempt doesn't re-trigger the "you've been challenged" banner. */
export function clearChallengeFromLocation() {
  try {
    const url = new URL(window.location.href)
    url.searchParams.delete(PARAM)
    window.history.replaceState(null, '', url.toString())
  } catch {
    // no-op — non-browser environment or blocked history API
  }
}

export function loadNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveNickname(name: string) {
  try {
    localStorage.setItem(NICKNAME_KEY, name.trim().slice(0, 24))
  } catch {
    // ignore storage errors
  }
}

export function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = Math.round(totalSeconds % 60)
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}
