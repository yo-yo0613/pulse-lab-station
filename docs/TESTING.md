# SHYS Testing Guide

## Test Layout
- `tests/unit/` — Pure logic, hooks, schema validation, DTW scoring, MIDI mapping, gesture cooldowns, timeline bounds.
- `tests/integration/` — Component/hook/engine integration (`KineticTypography`, `VoiceTunerPanel`, DTW gating, `MatsCaptionCore`).
- `tests/regression/` — Historical bug guards (`REG-01` silent score != 37%, `REG-02` explosion envelope lifecycle, `REG-03` focal peak scale <= 1.24).
- `tests/e2e/` — Playwright end-to-end flows, permissions, 6 RWD viewports, and local YouTube DOM fixture.
- `tests/stress/` — Rapid navigation & configurable soak (`SOAK_MINUTES=30 npm run test:stress`).
- `tests/performance/` — Load timing, FPS estimate, and JS heap baseline.
- `tests/fixtures/` — Reproducible audio curves, JSON effect presets, and local YouTube HTML fixture.

## Mock vs. Real Hardware
Automated Vitest and Playwright runs use mocked Web MIDI, synthetic audio curves, and a local HTML YouTube fixture. Always complete `docs/EXHIBITION_CHECKLIST.md` on physical hardware before live demos.
