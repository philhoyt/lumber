# lumber — working agreements

A 3D planner for projects made of construction lumber and sheet goods: build it from the stock you buy. A static Vite + TypeScript app on three.js, deployed to GitHub Pages. See README.md for the product and ARCHITECTURE.md for the design.

## Commands

- `npm run dev` — Vite dev server on port 5173
- `npm run check` — typecheck, lint, format check, duplication check (jscpd), unit tests. Runs before every commit (the commit hook enforces it).
- `npm run build` — production build into `dist/`
- `npm run test:e2e` — Playwright smoke tests against the production build (CI runs these after `check`)

## Working agreements

- `npm run check` passes before every commit; the commit hook enforces it.
- Formatting is Prettier's job and style is ESLint's job; fix what they report.
- Logic ships with a colocated `*.test.ts` (as `src/*.test.ts` already do); presentation code does not need one.
- Architectural choices get a short entry in ARCHITECTURE.md (context, decision, consequences).

## Invariants

- TypeScript strict with `noUncheckedIndexedAccess`; ESLint `strictTypeChecked`. No `any` without a comment saying what the untyped boundary is.
