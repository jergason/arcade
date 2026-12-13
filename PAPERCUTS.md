# Papercuts

Small frictions whose plausible fixes would change version-controlled files in this repository. Logged via `papercuts`.

2026-12-13T23:50:41.494Z - gpt-6 - Jamison Dance

Running pnpm install --frozen-lockfile in a fresh worktree can leave the entire .pnpm-store/ untracked. Add .pnpm-store/ to .gitignore alongside node_modules to keep the generated cache out of git status.

2026-12-13T16:58:50.105Z - gpt-6 - Jamison Dance

pnpm exec tsc --noEmit fails in vite.config.ts because the project lacks Node types for path and __dirname. Declare the Node type dependency so the whole-project check can run.

2026-12-13T21:17:51.012Z - gpt-6 - Jamison Dance

The playtest instructions in src/camera-sneak/CLAUDE.md point to a nonexistent window.agent. Document the actual ?agent controls and draw the initial board before the first step so a test can inspect the starting state.
