# Findings from running the sharpened prompt

This is the evidence from a first, partial run of [improvement-prompt.md](improvement-prompt.md). Each row can be reproduced with the command shown. Performance figures are single runs in headless Chromium on one machine and vary by roughly ±15% between runs.

## What the experiments found and fixed

| # | Finding | Evidence | Reproduce |
|---|---|---|---|
| 1 | **The analytics invented travelers.** A two-way split of 25,061 entrants reported 25,062 leaving, because each path was rounded on its own. Paths are now split with the largest-remainder method. | Property "never loses or invents travelers" failed after 3 generated journeys and shrank to a trigger plus one Experiment step. Passes on 6,000 journeys now. | `npm test` |
| 2 | **Import repair kept invalid connections**: two from one output, connections into entry triggers, and connections from outputs that do not exist. The editor forbids all three, and the first double-counted traffic. | Property "keeps at most one connection per output" failed after 5 cases. | `npm test` |
| 3 | **SMS could report more opens than deliveries** (the sample open rate could exceed 100%). | Same conservation property, second counterexample: one trigger and one SMS. | `npm test` |
| 4 | **302 elements failed WCAG A/AA checks** that three manual QA passes had missed, across 6 rules: labels on elements with no role (the output dots), accessible names that did not contain the visible text, a tab list containing a select, an unnamed list box, and contrast (step-type labels in the panel header, dimmed steps in Test mode, selected items in dark theme). Now 0. | axe-core in 10 app states × 2 themes. | `npm run build && npm run test:a11y` |
| 5 | **Typing and dragging slowed sharply on large journeys.** Two fixes were prototyped behind a flag and measured in all four combinations; both were adopted (table below). | Probe on synthetic journeys of 50, 200 and 500 steps. | `npm run build && npm run test:perf` |
| 6 | **A regression introduced by fix 5 was caught and removed.** Deferring recalculation made a newly inserted step appear without its connections in 6 of 160 fresh sessions (previous build: 0 of 160). Bisection pointed at the deferral (0 of 240 without it). Cause: a second, later copy of every step object reached the canvas before the new step had been measured. Step objects are now cached per step, so deferred work never replaces them: 0 of 240, with the speed-up kept. An earlier attempt (size hints so the minimap could draw unmounted steps) raised the rate to 7 of 40 and was dropped; the minimap works without it. | Failure rate over fresh browser sessions, per build. | Not in the repository yet (see "Not done"). |
| 7 | The "Editing a draft" banner could cover the minimap. The minimap now moves down when a banner shows. | Screenshot during the investigation of 6. | Manual |

### Performance, before and after

| Steps | Typing, ms per key | Drag, worst 5% of frames (ms) | Auto-arrange (ms) | Open (ms) |
|---|---|---|---|---|
| 50 | 43 → 31 | 29 → 28 | 91 → 94 | 253 → 207 |
| 200 | 95 → 45 | 49 → 35 | 202 → 70 | 402 → 337 |
| 500 | 184 → 62 | 105 → 41 | 379 → 72 | 790 → 609 |

The four variants at 500 steps, which is what the choice was based on:

| Variant | Typing, ms per key | Drag, worst 5% (ms) | Auto-arrange (ms) |
|---|---|---|---|
| Baseline | 184 | 105 | 379 |
| Mount only on-screen steps | 73 | 44 | 86 |
| Defer validation, estimates and analytics | 100 | 101 | 333 |
| Both (adopted) | 59 | 42 | 86 |

Mounting only on-screen steps applies above 100 steps. Below that every step stays in the page, so keyboard users can Tab to each one; above it, off-screen steps are reached with the command palette's "Go to step".

## What now checks the app without a person

Every push and pull request runs, in GitHub Actions, before anything is deployed:

1. Typecheck.
2. 23 property-based tests: 11 properties over randomly generated journeys (analytics conservation and determinism, validation, simulation termination, import repair, auto-arrange) and one test per template.
3. A production build.
4. The axe-core audit in 20 state and theme combinations; any serious or critical violation fails the run.

## Not done from the prompt

- **Execution contract (item 1).** Simulation is tested for termination, valid steps and time never running backwards. "Nothing is sent after exit criteria", the idempotency key and the in-flight versioning rule are not specified or tested.
- **Measurement validity (item 2).** No interval on lift, no sample-ratio-mismatch check, and figures are still seeded per step rather than derived from one event log.
- **Real Liquid (item 3).** The regular-expression renderer is unchanged.
- **Task timing (item 5).** Not measured.
- **Browser regression in CI.** The 17-check interaction script and the session-rate script used for finding 6 were run locally and are not in the repository.
- **Model-based tests of the store** (undo, redo, copy, paste) are not written; `store.ts` reads browser storage on import and needs a small seam first.

## Choices left for you

These are product or preference decisions that no experiment settles.

- **Where to invest next:** the editor, a real orchestration engine, or decisioning. [reframe.md](reframe.md) describes the three.
- **Blank journeys:** start with an Event trigger already placed (today), or an entry-type picker. This one can be measured on the "build from blank" task; whether you want it is yours.
- **Travelers in a deleted step on publish:** exit, hold, or move to the nearest step.
- **Test mode look:** steps off the traveler's path used to fade; they now turn grey with a dashed outline so their text stays readable. Say if you prefer the fade.
- **Fit to screen** always shows the whole journey, which is tiny on large ones. The alternative is fitting the width and scrolling.
