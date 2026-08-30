import { Fragment } from 'react'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { GLOSSARY, type GlossaryEntry } from '@/levels/glossary'

/** Wraps a single git term with a dotted-underline trigger showing its plain-English + metaphor gloss. */
export function GlossaryTerm({ entry, children }: { entry: GlossaryEntry; children: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="cursor-help underline decoration-dotted decoration-muted-foreground/70 underline-offset-2 hover:text-foreground"
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-64 flex-col items-start gap-1 text-left">
        <span className="block font-semibold">{entry.metaphor}</span>
        <span className="block text-background/80">{entry.plain}</span>
      </TooltipContent>
    </Tooltip>
  )
}

// Longest-first so multi-word terms (e.g. "detached HEAD") match before their
// component words do.
const GLOSSARY_PATTERN = new RegExp(
  `\\b(${Object.values(GLOSSARY)
    .map((e) => e.term)
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})\\b`,
  'gi',
)

const TERM_BY_LOWER = new Map(Object.values(GLOSSARY).map((e) => [e.term.toLowerCase(), e]))

/** Scans plain text for known glossary terms and wraps each match in a GlossaryTerm popover. */
export function AutoGlossary({ text }: { text: string }) {
  const parts: (string | { match: string; entry: GlossaryEntry })[] = []
  let lastIndex = 0
  GLOSSARY_PATTERN.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = GLOSSARY_PATTERN.exec(text))) {
    const entry = TERM_BY_LOWER.get(m[0].toLowerCase())
    if (!entry) continue
    if (m.index > lastIndex) parts.push(text.slice(lastIndex, m.index))
    parts.push({ match: m[0], entry })
    lastIndex = m.index + m[0].length
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex))

  return (
    <>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <GlossaryTerm key={i} entry={p.entry}>
            {p.match}
          </GlossaryTerm>
        ),
      )}
    </>
  )
}

export default GlossaryTerm
