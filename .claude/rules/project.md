---
paths:
  - "**/*.{ts,css,json,html}"
  - "package.json"
---
# Project: lumber

- Stack: Vite + TypeScript (no UI framework), three.js with three-mesh-bvh and three-bvh-csg
- Package manager: npm
- Backend: none; a static single-page app
- Dev server: `npm run dev` on port 5173 (.claude/launch.json)
- Deploy: GitHub Pages from `dist/` on every green push to main (.github/workflows/ci.yml)
- Entry: `src/main.ts`
- Tests: Vitest, colocated `src/*.test.ts`; Playwright smoke tests in `e2e/`
- Design notes: ARCHITECTURE.md
