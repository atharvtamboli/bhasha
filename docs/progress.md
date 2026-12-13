# BHASHA progress

## Phase 1.5

- Implemented fixed lesson and assessment plans, exact resume, sequential unlock, Continue, accuracy stars and review eligibility.
- Added course-specific journey legs and passport stamps. Kannada exercises the same map with a single preview leg.
- Removed approximate block-shift familiar script, revised the flagged phrases and added unreviewed seed audio to the builds.
- Added an API and Pages replay test and tests for gates, checkpoints, placement, stamps and journey data.

## Gate evidence

| Check | Evidence |
| --- | --- |
| Lint and typecheck | Ruff and TypeScript pass locally. |
| Unit, API and Pages replay | 16 tests pass locally. Coverage is 93% across the original CI coverage targets. |
| Full-stack and Pages builds | Local Next.js builds and GitHub Actions verify the two configurations. |
| Phone widths | Playwright checks 320, 390 and 430 px and writes route and recall screenshots to each test’s output directory. The Actions run attaches them as `bhasha-phone-screenshots`. |
| Seed audio | CI bundles the clips and tests playback for Tamil and Telugu. The public deployment is verified separately. |

## Open items

- Native review of romanization, examples, Telugu familiar script and all synthetic speech.
- Record final browser and deployment evidence in the phase handoff. The local Windows browser launch reached an Edge Crashpad error before assertions.
- Phase 2 is out of scope.

[Review and ten-minute manual check](phase-1.5-review.md)
