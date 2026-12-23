# SHYS QA Verification Report

Date: 2026-12-23  
Branch: `main` (local only — **not pushed**, **not deployed**)  
Reference: `docs/QUALITY_GATE_PROPOSAL.md` (`1-A, 2-A, 3-A, 4-A, 5-A`)

## 1. Automated Verification Results
| Command | Status | Details |
| --- | --- | --- |
| `npm run lint` | **PASS** | `oxlint src extension` — **0 errors, 27 warnings** |
| `npm run typecheck` | **PASS** | `tsc -b --pretty false` — exit 0 |
| `npm run format:check` | **PASS** | Scoped Prettier check — all matched files formatted |
| `npm run test:unit` | **PASS** | 8 files, **34 / 34 tests** (`tests/unit` incl. `useOmniInput.test.ts` + `tests/regression`) |
| `npm run test:integration` | **PASS** | 4 files, **11 / 11 tests** |
| `npm run test:e2e` | **PASS** | **11 / 11 tests** (`chromium-granted` + `chromium-restricted` + 6 RWD viewports + YouTube local DOM fixture) |
| `npm run test:stress` | **PASS** | **1 / 1 test** (100 rapid keyboard switch events, 0 page errors) |
| `npm run test:performance` | **PASS** | **1 / 1 test** (`domContentLoaded: 268ms`, `loadEvent: 268ms`, `approxFps: 45.8`, `jsHeap: 9.54 MB` in headless Chromium) |
| `npm run build` | **PASS** | `tsc -b && vite build` — exit 0 |
| `npm run verify` | **PASS** | Daily quality gate exited 0 |
| `npm run test:coverage` | **FAIL (threshold)** | All **45 / 45 tests passed**; overall coverage jumped from **52.68%** to **68.48% Stmts / 59.01% Branch / 71.08% Funcs / 69.95% Lines** (threshold **80% / 70%** — not lowered) |
| `npm run security:audit` | **WARN (2 dev/build advisories)** | `source-map-js` (1.0.0–1.2.1, **high**) and `vite` (8.3.0–8.3.6, **critical**, dev-server advisories); both have `npm audit fix` available |

## 2. Coverage Breakdown (Vitest v8)
| File | Stmts | Branch | Funcs | Lines |
| --- | ---: | ---: | ---: | ---: |
| `src/core/matsPhysics.ts` | 100% | 100% | 100% | 100% |
| `src/core/textEffectSchema.ts` | 94.33% | 95.45% | 100% | 94.23% |
| `src/hooks/useOmniInput.ts` | 93.28% | 72.61% | 81.81% | 93.07% |
| `src/utils/audioDTW.ts` | 92.47% | 72.58% | 100% | 95.12% |
| `src/hooks/useWebcamGesture.ts` | 65.94% | 54.76% | 70% | 67.69% |
| `src/hooks/useVoiceTuner.ts` | 57.14% | 47% | 74.07% | 58.73% |
| `extension/matsCaptionCore.js` | 0%* | 0%* | 0%* | 0%* |
| **All files** | **68.48%** | **59.01%** | **71.08%** | **69.95%** |

\* Executed via `vm.runInNewContext` in Node tests; v8 coverage does not instrument VM contexts directly.

## 3. Double Verification & Bug Fixes Log
- **Round 1 + Round 2 (`research` subagent)**: Fixed all CRITICAL/HIGH/MEDIUM/LOW items:
  - `src/App.tsx`: Fixed 25 pre-existing `rules-of-hooks` errors.
  - `src/utils/audioDTW.ts`: Silent all-0 -> `0%`, `NaN`/`Infinity` sanitization, empty ref curve guards.
  - `src/hooks/useVoiceTuner.ts`: Unconditional audio cleanup `useEffect`; synchronous `ccMapRef` / `learningParamRef` updates; intercepted default nav CC button releases (`value=0`) so they never hijack auto-learn.
  - `extension/content.js`: Cleared stale SVG filter on previous `lastBurstTargetSpan`; deduplicated `play` listeners via `WeakSet`; latched `activeBurstScale` at trigger time; guarded missing `MatsCaptionCore`; guarded `globalThis.chrome?.storage` for standalone DOM fixture tests.
  - `playwright.config.ts`: Removed `--autoplay-policy=document-user-gesture-required` flag that crashed Chromium Headless Shell 161 on `chromium-restricted`.

## 4. Remaining Manual Hardware Checks
**NOT RUN** (complete on-site using `docs/EXHIBITION_CHECKLIST.md`):
- Physical `KORG nanoKONTROL2` faders, transport buttons, and USB hot-unplug/replug.
- Live laptop/USB microphone gain and quiet room `0%` check.
- HDMI big-screen / projector (`1920x1080` / `3840x2160`) and venue lighting for Webcam gestures.
- Live Chrome/Edge unpacked `extension/` test on real YouTube CC videos & ads.
