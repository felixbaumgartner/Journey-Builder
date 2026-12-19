# Findings from running the sharpened prompt

This is the evidence from two runs of [improvement-prompt.md](improvement-prompt.md). Round one covered the editor (analytics rounding, import repair, accessibility, speed). Round two covered the rest of the prompt: what a published journey guarantees, whether the numbers can be trusted, personalisation, and how many actions real tasks take. Each row can be reproduced with the command shown.

Speed figures are from headless Chromium on one machine. Round-two figures are the median of three runs; round-one figures are single runs.

## Round two: what was found and fixed

Each defect was committed as a failing test first and fixed in the next commit.

| # | Finding | Evidence | Reproduce |
|---|---|---|---|
| 8 | **A traveler could be messaged after leaving the journey.** An email with a smart send time went out at +3 h to a traveler who had met the exit criteria at +1 h, and "exit when the goal is met" was ignored. Exit rules are now re-checked at the moment of sending and during every delay and wait. | Property "a traveler who meets the exit criteria receives nothing afterwards" failed and shrank to a trigger, a delay and one email. | `npm test` |
| 9 | **Nothing said what stops a message being sent twice.** Every step that acts outside the journey (a send, a webhook, a profile update) now carries a key: `journey:version:traveler:entry:step:visit`. Test mode shows it. | Properties: keys are unique per traveler, step and visit; replaying a whole trace any number of times delivers nothing twice; a new version or another traveler gets different keys. | `npm test` |
| 10 | **Publishing a change did not say what happens to travelers already inside.** There is now a stated rule: a traveler in a step that still exists continues from it with the new settings; a traveler in a removed step exits, moves to the next surviving step, or is held, as chosen at publish. The publish dialog shows the count for each outcome before you confirm. | Property "every traveler ends in a step that exists in the new version, or leaves by a stated rule". Browser check reads "2,719 travelers are in the journey now. 1,035 continue from their step, 1,684 exit." | `npm test`, `npm run test:e2e` |
| 11 | **Deleting a step in a two-step loop connected the remaining step to itself.** | Model-based test: random sequences of up to 25 editor commands (add, insert, delete, duplicate, copy and paste, undo, redo) over each template, checking after every command that the journey is one its own import would accept. | `npm test` |
| 12 | **Sample figures were generated per step and could not be traced to travelers.** Every figure in Performance mode now comes from one simulated traveler-by-traveler log, so entries, sends, bookings and revenue reconcile by construction. Performance answers "did this journey cause bookings?": booking rate of everyone assigned to be messaged against the holdout, with a 95% interval. | Properties: totals reconcile on any journey with any exit rules and holdout size; nothing is sent after a booking when booking is an exit criterion. Sample: abandoned checkout, messaged 2.32% against holdout 1.50%, +0.81 points (0.18 to 1.45). | `npm test`, `npm run test:e2e` |
| 13 | **The first version of 12 raised false alarms.** It simulated 12,000 travelers, scaled the counts up to the audience size and ran the statistics on the scaled counts. A fair 50/50 split on a large audience was reported as a sample ratio mismatch, and intervals were too narrow. Statistics now run only on travelers actually simulated (up to 100,000). Every Random split and Experiment gets a sample-ratio check (chi-squared, flagged below 1 in 1,000). | Property "a fair split on an audience larger than the simulation cap is not reported as a sample ratio mismatch" failed on the win-back template. | `npm test` |
| 14 | **A mistyped field rendered as a blank.** The regular-expression renderer is replaced by a real Liquid engine in strict mode: an unknown field, an unknown filter or broken syntax is an error in the editor, and a traveler whose message cannot be rendered is shown as "Not sent" in Test mode. Triggers, conditions and message fields are all checked against the one tracking plan. | 7 tests, including "never throws, whatever the text" and "a mistyped field, an unknown filter and broken syntax are errors, not blanks". | `npm test`, `npm run test:e2e` |
| 15 | **7 of the 12 templates, and the default push link, used a field some travelers do not have, with no fallback.** Those travelers would have received no message. Each now has a default. | Property "every token in every template resolves for every test traveler, or has a default". | `npm test` |
| 16 | **Message previews failed contrast checks** in four places the first audit never opened: the email footer, the WhatsApp button, the web push caption and the chat-app header. The audit now opens every step's panel and every channel's editor. | 116 audits (was 20), 0 serious or critical. | `npm run build && npm run test:a11y` |
| 17 | **Findings 12 and 14 made typing slow on large journeys.** The journey checks re-parsed every message and re-walked the journey for every message on every keystroke: 36 ms at 500 steps. Each distinct text is now parsed once and connections are indexed once: 3.7 ms. | Typing at 500 steps 79.8 → 48 ms per key (budget 60); drag, worst 5% of frames, 42.5 → 37.6 ms (budget 50). | `npm run build && npm run test:perf` |
| 18 | **A blank journey opened with an error on screen** before the marketer had done anything (an Event trigger with no event chosen). See the entry-type experiment below. | Task script: errors shown before any input 1 → 0. | `npm run build && npm run test:tasks` |

### Speed now, median of three runs

| Steps | Typing, ms per key | Drag, worst 5% of frames (ms) | Auto-arrange (ms) | Open (ms) |
|---|---|---|---|---|
| 50 | 25 | 29 | 75 | 296 |
| 200 | 44 | 34 | 72 | 439 |
| 500 | 48 (budget 60) | 38 (budget 50) | 73 | 644 |

A second set of three runs on the same build gave 57 ms per key and 43 ms at 500 steps: inside the budget, but the margin on typing is thin and depends on what else the machine is doing.

## Round two: choices settled by measurement

Each option was built behind a switch, measured, and the losing branch deleted.

**Which Liquid engine.** liquidjs was adopted: it is the only candidate with a strict mode, which finding 14 depends on.

| Engine | Size added (gzipped) | One render | Strict mode | Works without async | Last release |
|---|---|---|---|---|---|
| liquidjs (adopted) | 25.0 kB | 0.075 ms | Yes | Yes | 2026 |
| tinyliquid | 13.5 kB | 0.069 ms | No | No | 2022 |
| liquid-node | Does not bundle for a browser | 0.083 ms | No | No | — |

**Traveler log on every edit, or shortly after.** Shortly after (350 ms after the last edit) was adopted.

| Steps | Typing with the log rebuilt on every edit (ms per key) | Rebuilt after a pause (adopted) |
|---|---|---|
| 50 | 44.5 | 22.8 |
| 200 | 58.1 | 39.8 |
| 500 | 81.2 | 47.9 |

**Above how many steps to draw only what is on screen.** 100 was kept. Up to 100 steps both settings draw every step, so keyboard users can Tab to each one. By 150 steps, drawing everything is already over the typing budget.

| Steps | Typing, all steps drawn (ms per key) | Typing, on-screen only | Drag worst 5%, all drawn (ms) | Drag worst 5%, on-screen only |
|---|---|---|---|---|
| 50 | 22.9 | 20.4 | 27.0 | 26.9 |
| 100 | 44.0 | 34.9 | 30.5 | 28.9 |
| 150 | 61.1 | 41.5 | 38.6 | 32.4 |
| 200 | 55.5 | 39.5 | 44.8 | 32.0 |
| 300 | 72.5 | 43.3 | 56.6 | 33.7 |

**Blank journey: a pre-placed Event trigger, or a choice of entry type.** The choice was adopted. It is listed again under "Choices left for you" because it changes what a new user first sees.

| Task | Pre-placed Event trigger | Choice of six entry types (adopted) |
|---|---|---|
| Start a weekly audience journey | 6 actions, about 16 s | 4 actions, about 12 s |
| Build an event-triggered journey | 15 actions | 15 actions |
| Errors on screen before any input | 1 | 0 |

## Round two: how many actions real tasks take

Six tasks are scripted end to end against the built app. An action is a click, a dropdown choice or a key press such as Enter. Seconds are a keystroke-level estimate for a practised user, not a measurement of people.

| Task | Actions | Characters typed | Estimated seconds |
|---|---|---|---|
| Build abandoned-checkout recovery from blank (5 steps) | 15 | 47 | 53 |
| Start a weekly audience journey from blank | 4 | 0 | 12 |
| Add a German translation to an email | 5 | 0 | 15 |
| Insert a wait between two messages | 3 | 5 | 8 |
| Find out why a traveler did not enter | 3 | 0 | 8 |
| Publish with approval | 5 | 0 | 13 |

**Proposed change that removes the most steps (not built).** In the longest task, 8 of the 15 actions and 20 of the 47 characters go to adding four steps: click "+", type a search, press Enter. Showing two or three likely next steps on the "+" itself (after an Event trigger: Delay, Email, Push; after a message: Wait for event, Delay) would make each of those one click. By the same estimate the task drops from 15 actions to 11 and from about 53 s to about 41 s. It only helps when the step wanted is among the suggestions; search stays for the rest.

## Round one: what the experiments found and fixed

| # | Finding | Evidence | Reproduce |
|---|---|---|---|
| 1 | **The analytics invented travelers.** A two-way split of 25,061 entrants reported 25,062 leaving, because each path was rounded on its own. Paths are now split with the largest-remainder method. | Property "never loses or invents travelers" failed after 3 generated journeys and shrank to a trigger plus one Experiment step. Passes on 6,000 journeys now. | `npm test` |
| 2 | **Import repair kept invalid connections**: two from one output, connections into entry triggers, and connections from outputs that do not exist. The editor forbids all three, and the first double-counted traffic. | Property "keeps at most one connection per output" failed after 5 cases. | `npm test` |
| 3 | **SMS could report more opens than deliveries** (the sample open rate could exceed 100%). | Same conservation property, second counterexample: one trigger and one SMS. | `npm test` |
| 4 | **302 elements failed WCAG A/AA checks** that three manual QA passes had missed, across 6 rules: labels on elements with no role (the output dots), accessible names that did not contain the visible text, a tab list containing a select, an unnamed list box, and contrast (step-type labels in the panel header, dimmed steps in Test mode, selected items in dark theme). Now 0. | axe-core in 10 app states × 2 themes. | `npm run build && npm run test:a11y` |
| 5 | **Typing and dragging slowed sharply on large journeys.** Two fixes were prototyped behind a flag and measured in all four combinations; both were adopted (table below). | Probe on synthetic journeys of 50, 200 and 500 steps. | `npm run build && npm run test:perf` |
| 6 | **A regression introduced by fix 5 was caught and removed.** Deferring recalculation made a newly inserted step appear without its connections in 6 of 160 fresh sessions (previous build: 0 of 160). Bisection pointed at the deferral (0 of 240 without it). Cause: a second, later copy of every step object reached the canvas before the new step had been measured. Step objects are now cached per step, so deferred work never replaces them: 0 of 240, with the speed-up kept. An earlier attempt (size hints so the minimap could draw unmounted steps) raised the rate to 7 of 40 and was dropped; the minimap works without it. | Failure rate over fresh browser sessions, per build. | `npm run build && node scripts/e2e.cjs --sessions=150` (added in round two) |
| 7 | The "Editing a draft" banner could cover the minimap. The minimap now moves down when a banner shows. | Screenshot during the investigation of 6. | Manual |

### Round one performance, before and after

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
2. 73 tests, most of them properties over randomly generated journeys: the execution contract, analytics reconciliation and statistics, the editor store under random command sequences, Liquid rendering and the tracking plan, every template, import repair and auto-arrange.
3. A production build.
4. The axe-core audit: 116 state, panel, editor and theme combinations; any serious or critical violation fails the run.
5. The browser regression: 21 checks against the built app, failing on any page error.
6. The six marketer tasks; the run fails if a task cannot be finished or takes more actions than recorded.
7. The speed probe. It is reported but does not block: shared runners are too uneven to hold a 60 ms budget. Run `npm run test:perf` locally for a pass or fail.

Reliability of inserting a step (finding 6), on the final build of round two: 0 of 150 fresh sessions failed (`npm run build && node scripts/e2e.cjs --sessions=150`).

## Not done, and limits to keep in mind

- **Everything is still simulated.** The contract is tested against the editor's own simulator and the analytics come from generated travelers. Nothing here proves how a real delivery system behaves; it defines what one would have to guarantee.
- **The speed budget is not enforced in CI**, only reported (item 7 above).
- **Estimated seconds are not user testing.** They rank tasks; they do not say how long a new marketer takes.
- **The suggested-next-step change is a proposal**, with an estimate rather than a measurement.
- **No intermittent fault was found this round**, so there is a failure rate for the current build only, not a before and after.

## Choices left for you

These are product or preference decisions. Each has what was observed, and nothing has been decided beyond a default the code needed.

- **Where to invest next: the editor, a real orchestration engine, or decisioning.** [reframe.md](reframe.md) describes the three. Observed: after two rounds the editor's remaining defects are small, while every guarantee in findings 8 to 10 is a statement about an engine that does not exist yet. The contract tests would carry over to one unchanged.
- **Travelers in a step you delete.** All three behaviours are built and chosen per publish; "exit" is the pre-selected one only because something had to be. Observed on the abandoned-checkout sample when its delay is deleted: 2,719 travelers in flight, 1,035 in steps that still exist, 1,684 in the deleted step. Exit loses those 1,684. Move to the next step messages all 1,684 at once, earlier than the journey intended. Hold messages nobody until a person decides.
- **Default holdout size** (5% today). Observed on the same sample, about 31,000 entrants in 30 days and a true effect near 1 point: a 2% holdout cannot tell the effect from zero (interval −0.59 to 1.95), 5% can (0.21 to 1.81), 10% narrows it (0.73 to 1.87), 20% a little more (0.45 to 1.37). The cost is bookings not won from the people held back: roughly 5, 16, 40 and 56 a month.
- **Fit to screen on large journeys.** It always tries to show everything. Observed: a 50-step branching journey fits at 25% zoom, where step names are about 3 px tall; from 200 steps the zoom stops at its 15% floor and the journey no longer fits anyway. The alternative is fitting the width and scrolling.
- **Blank journeys** now open on a choice of entry type (table above). Say if you prefer the pre-placed Event trigger back.
- **Brand, naming and visual style** were not touched. That includes the Test mode look from round one: steps off the traveler's path are grey with a dashed outline rather than faded.
