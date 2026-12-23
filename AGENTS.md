# AGENTS.md — SHYS (SEE HOW YOU SPEAK) Development & Quality Gate Rules

## Core Mandates
- Follow `docs/QUALITY_GATE.md` and `docs/TESTING.md` on every code change.
- **Never** treat `npm run build` alone as proof that features work.
- **Never** add `eslint-disable`, `@ts-ignore`, `@ts-nocheck`, or lower thresholds to force a pass.
- **Never** delete or `.skip` failing tests to hide failures.
- **Never** fabricate test results, coverage numbers, or performance metrics.
- **Never** claim mock/automated tests prove physical hardware (`KORG nanoKONTROL2`, mic, HDMI big screen, venue lighting) works. Separate automated vs. hardware status explicitly.
- **Never** run `git push` or deploy to production without explicit user confirmation.
- **Never** overwrite teammates' work (`@林科余` home/arc menu, `@妤安` text-effect JSON/intro/carousel, `@耶穌養在地球的魚` copy).

## Quality Gate Workflow
1. Run `npm run verify` during daily development (`lint`, `typecheck`, `format:check`, `test`, `build`).
2. Run `npm run verify:full` before milestones (`verify` + `test:coverage` + `test:e2e` + `test:stress` + `test:performance`).
3. Perform **Double Verification**:
   - **Round 1**: Implementation verification (run actual checks).
   - **Round 2**: Independent code review (`git diff`, race conditions, stale closures, memory leaks, test effectiveness, scope creep).
4. Record outcomes honestly as `PASS`, `FAIL`, `SKIPPED`, or `NOT RUN` in `docs/QA_REPORT.md`.

## Definition of Done (DoD)
A task is complete only when:
- Requirement implemented without out-of-scope edits.
- `lint`, `typecheck`, relevant tests, regression tests, and `build` pass.
- Round-2 review completed and real findings fixed.
- Known limitations and manual hardware checks are documented.
