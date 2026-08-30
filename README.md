# Git Quest

Learn Git by playing, right in your browser. No installs, no fake commands —
real Git runs in a sandbox repo powered by [isomorphic-git](https://isomorphic-git.org/)
and [lightning-fs](https://github.com/isomorphic-git/lightning-fs), an in-browser
virtual filesystem. Every level seeds a real repo, you type real `git` commands
into a terminal, and a live commit-graph visualizer redraws as you go.

**Play it: [https://shaileshjaiswalwins.github.io/git-quest/](https://shaileshjaiswalwins.github.io/git-quest/)**

Inspired by the pedagogy of [Oh My Git!](https://github.com/git-learning-game/oh-my-git)
(a Godot desktop game) — reimplemented from scratch for the web so it's
instantly playable, no download required.

## What's here (MVP)

- **6 levels** across 3 chapters: first commits, branching, merging, detached
  HEAD, and a basic two-branch conflict scenario.
- A **terminal** that runs real `git` commands (`add`, `commit`, `branch`,
  `checkout`, `merge`, `log`, `status`, `diff`, `reset`, `rebase`, `stash`,
  `cherry-pick`, `tag`) against an actual git object graph in the browser.
- A **live commit graph** — nodes, edges, and branch labels animate in with
  spring physics as the repo changes.
- Progress tracked locally (no account needed), dark/light theme.

## Stack

Vite + React + TypeScript + Tailwind v4 + [shadcn/ui](https://ui.shadcn.com/)
+ [framer-motion](https://motion.dev/) for the microinteractions +
isomorphic-git + lightning-fs for the real git engine.

## Local development

```bash
npm install
npm run dev
```

## Deployment

Pushes to `main` build and deploy automatically to GitHub Pages via
`.github/workflows/deploy.yml`.
