# Papercuts

Small frictions whose plausible fixes would change version-controlled files in this repository. Logged via `papercuts`.

2026-12-13T16:58:50.105Z - gpt-6 - Jamison Dance

pnpm exec tsc --noEmit fails in vite.config.ts because the project lacks Node types for path and __dirname. Declare the Node type dependency so the whole-project check can run.
