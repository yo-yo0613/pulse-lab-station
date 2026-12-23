# SHYS Quality Gate Standard

## Approved Decisions (from `QUALITY_GATE_PROPOSAL.md`)
- **1-A**: Prettier for formatting.
- **2-A**: Scoped `format:check` (`tests`, `extension/matsCaptionCore.js`, `src/core`, `src/utils/audioDTW.ts`, `src/App.tsx`) to avoid diff conflicts with teammates.
- **3-A**: Zero-build dual-use `extension/matsCaptionCore.js` (browser global + CommonJS `module.exports`).
- **4-A**: Fast `npm run verify` vs. comprehensive `npm run verify:full`.
- **5-A**: Independent `research` subagent for Round-2 Code Review.

## Scripts Reference
| Script | Purpose |
| --- | --- |
| `npm run lint` | Oxlint static analysis (ignores `dist/`, `node_modules/`, `public/models/wasm/`, `coverage/`, `playwright-report/`, `test-results/`, `scratch/`) |
| `npm run typecheck` | `tsc -b --pretty false` |
| `npm run format:check` | Scoped Prettier check |
| `npm run test` | Run all Vitest tests |
| `npm run test:unit` | `tests/unit` |
| `npm run test:integration` | `tests/integration` |
| `npm run test:coverage` | Vitest with v8 coverage (thresholds: lines/functions/statements 80%, branches 70%) |
| `npm run test:e2e` | Playwright E2E (`chromium-granted` + `chromium-restricted`) |
| `npm run test:stress` | Playwright stress / optional soak (`SOAK_MINUTES`) |
| `npm run test:performance` | Playwright performance baseline |
| `npm run security:audit` | `npm audit` |
| `npm run verify` | Daily gate: `lint && typecheck && format:check && test && build` |
| `npm run verify:full` | Milestone gate: `verify && test:coverage && test:e2e && test:stress && test:performance` |
