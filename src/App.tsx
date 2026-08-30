import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { runGitCommand } from '@/lib/git-commands'
import { git, getFs, resetRepo, REPO_DIR } from '@/lib/git-engine'

type Line = { text: string; kind: 'input' | 'output' | 'error' }

function App() {
  const [lines, setLines] = useState<Line[]>([
    { text: 'Level 1 — make your first commit. Try: git add . && git commit -m "hello"', kind: 'output' },
  ])
  const [input, setInput] = useState('')
  const [won, setWon] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void (async () => {
      await resetRepo()
      const fs = getFs()
      await fs.promises.writeFile(`${REPO_DIR}/README.md`, '# Git Quest\n', 'utf8')
    })()
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [lines])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const command = input
    setInput('')
    setLines((prev) => [...prev, { text: `$ ${command}`, kind: 'input' }])

    const result = await runGitCommand(command)
    if (result.output) {
      setLines((prev) => [...prev, { text: result.output, kind: result.ok ? 'output' : 'error' }])
    }

    const fs = getFs()
    const commits = await git.log({ fs, dir: REPO_DIR }).catch(() => [])
    if (commits.length > 0 && !won) {
      setWon(true)
      setLines((prev) => [...prev, { text: '✅ Level complete — you made your first commit!', kind: 'output' }])
    }
  }

  return (
    <div className="min-h-svh flex items-center justify-center bg-background p-6">
      <div className="w-full max-w-2xl space-y-4">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Git Quest</h1>
          <p className="text-sm text-muted-foreground">Learn Git by playing, right in your browser.</p>
        </motion.div>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">Level 1: First Commit</CardTitle>
          </CardHeader>
          <CardContent>
            <div
              ref={scrollRef}
              className="h-64 overflow-y-auto rounded-md bg-muted/50 p-3 font-mono text-sm space-y-1"
            >
              {lines.map((line, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2 }}
                  className={
                    line.kind === 'input'
                      ? 'text-foreground'
                      : line.kind === 'error'
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                  }
                >
                  {line.text}
                </motion.div>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
              <input
                autoFocus
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="git ..."
                className="flex-1 rounded-md border border-input bg-background px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default App
