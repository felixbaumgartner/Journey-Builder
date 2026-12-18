# Reframe: the expert words for Journey Studio

Produced with the [`reframe`](https://github.com/cursor/plugins/tree/main/pstack/skills/reframe) skill, starting from the code in this repository and the original brief:

> "Build a journey builder tool/canvas with all of the relevant features which marketers across the world use … for an OTA … with an exceptional UI/UX."

Every link below was opened and checked to use the term in the sense given. This session could only reach GitHub, so all sources are GitHub-hosted; terms whose usual sources (vendor documentation sites) could not be opened are listed without a citation at the end.

## Which problem is this?

The brief could name three different problems.

| Problem | The term that names it | The sign that tells it apart |
|---|---|---|
| A journey **designer** | node-based editor | Success is how fast a marketer can build, read and trust a flow. Data can be simulated. |
| A journey **orchestration engine** | durable execution | Real travelers and real sends. Success is no missed and no duplicated message across restarts and deploys. |
| A **decisioning** system | incrementality | Success is extra bookings against a holdout, not opens or clicks. |

This repository is the first. The brief says "tool/canvas" and "UI/UX"; `src/lib/engine.ts` generates seeded sample analytics; `src/lib/store.ts` saves to the browser; nothing is sent. The words below are still drawn from all three, because a designer is only as good as the engine and the measurement it is a front end for. They are ranked by how much each would change what gets built.

## 1. Twelve terms

| # | Term | Meaning | What it names here | A system that uses it this way | What it lets you ask an agent for |
|---|---|---|---|---|---|
| 1 | **Durable execution** | Running long-lived logic so its state and timers survive crashes, restarts and deploys. | The journey itself: every `delay` and `wait_event` step in `src/lib/catalog.ts`, today only walked by `simulate()` in `src/lib/engine.ts`. | [Temporal](https://github.com/temporalio/temporal) — "a durable execution platform". | "Compile a journey's JSON into a durable workflow where each Delay is a durable timer, and show a traveler mid-wait survives a worker restart." |
| 2 | **Workflow versioning (patching)** | Changing a workflow's definition while runs started on the old one are still in flight, without breaking them. | "Travelers already in the journey: move to the new version / finish on the current version" in the publish dialog (`src/components/Dialogs.tsx`), which today changes nothing. | [Temporal TypeScript versioning docs](https://github.com/temporalio/documentation/blob/main/docs/develop/typescript/workflows/versioning.mdx) — "Update running Workflows without breaking determinism using … Patching APIs". | "Write the rule table for a traveler sitting in a step that was deleted, moved or reconfigured, and test each row." |
| 3 | **Tracking plan** | The agreed list of events and their typed properties that incoming data is checked against. | `EVENTS` and `ATTRIBUTES` in `src/lib/data.ts`: 26 events and 37 attributes that triggers, conditions and personalisation all read. | [Segment Typewriter](https://github.com/segmentio/typewriter) — generates clients from "your centralized Segment Tracking Plans". | "Export `data.ts` as a tracking plan and fail the checks when a trigger filter or token refers to a field that is not in it." |
| 4 | **Idempotency key** | A key sent with a request so a retry cannot perform the action twice. | Message steps, the `webhook` step's `retries: 3`, and `voucher` issuance: a retry today would mean a second SMS or a second code. | [stripe-node](https://github.com/stripe/stripe-node) — "Idempotency keys are added where appropriate to prevent duplication." | "Derive one key per traveler, entry, journey version and step, and prove a retried send is delivered once." |
| 5 | **Holdout** | A share of people deliberately given nothing, kept as the baseline for measuring the effect of everything else. | `settings.audience.controlGroupPct`, `globalHoldout`, and the `control` flag on a Random split. | [GrowthBook holdouts](https://github.com/growthbook/growthbook/blob/main/docs/app/holdouts.mdx) — "maintaining a control group that doesn't receive new functionality … a baseline to measure cumulative effects". | "Report lift as bookings per entrant against the holdout, with an interval, instead of clicks per message." |
| 6 | **Sample ratio mismatch** | The observed split between variants differs from the intended one, which means the experiment is broken and its result cannot be trusted. | The Random split (45 / 45 / 10) and the test table in Performance mode, which shows results with no such check. | [GrowthBook troubleshooting](https://github.com/growthbook/growthbook/blob/main/docs/kb/experiments/troubleshooting-experiments.mdx) — "A clue that the traffic to the experiment isn't balanced is the presence of a Sample Ratio Mismatch error". | "Add a mismatch check to every split and block the result until it passes." |
| 7 | **Uplift modeling** | Predicting how much a treatment changes someone's behaviour, rather than how likely the behaviour is anyway. | `predictive_split` on booking propensity and churn risk: propensity finds people who would book regardless; uplift finds the ones a voucher actually persuades. | [CausalML](https://github.com/uber/causalml) — "A Python Package for Uplift Modeling and Causal Inference with ML". | "In win-back, issue the voucher only where predicted uplift is worth more than the voucher costs." |
| 8 | **Contextual bandit** | A learner that picks an option per person from their context, and keeps exploring while it shifts traffic to what works. | The Experiment step's "Multi-armed bandit" mode and the "Best channel" step (`channel_optimizer`). | [Vowpal Wabbit](https://github.com/VowpalWabbit/vowpal_wabbit) — "several contextual bandit algorithms implemented". | "State the context features, the reward (a booking within 7 days) and the exploration rate for Best channel, and simulate it against a fixed split." |
| 9 | **Exit criteria** | Rules that remove someone from a journey wherever they are in it. | `settings.exitCriteria` and `goal.exitOnGoal`; honoured by `simulate()`. | [Parcelvoy exit criteria](https://github.com/parcelvoy/platform/blob/main/docs/docs/how-to/journeys/examples/exitCriteria.md) — "remove a user from [a journey] if they have performed a certain action". | "For each template, list the events that must remove a traveler and test that nothing is sent after them." |
| 10 | **Liquid** | The template language used for personalisation in most marketing tools. | `render()` in `src/components/Composer.tsx`: a regular expression that handles `{{ field \| default / date / money }}` only. The `{% for %}` loop shown on the Recommendations step is not rendered. | [Shopify Liquid](https://github.com/Shopify/liquid) — "Liquid template engine". | "Replace the regular expression with a real Liquid engine in strict mode, so a mistyped field fails a check instead of rendering blank." |
| 11 | **CRDT** | A data structure that lets several people edit the same thing at once and always converge. | Collaborator avatars, comments and approvals exist, but two people cannot edit one journey: each browser holds its own copy. | [Yjs](https://github.com/yjs/yjs) — "A CRDT framework with a powerful abstraction of shared data". | "Model steps and connections as shared maps so two editors converge without overwriting each other." |
| 12 | **Entity resolution** | Deciding which records refer to the same real person. | The "traveler": the same person searches signed-out on a phone and books signed-in on a laptop; `TEST_PROFILES` assumes one clean profile each. | [Zingg](https://github.com/zinggAI/zingg) — an entity resolution tool. | "Define which identifiers merge into one traveler, and what happens to a signed-out abandoner who signs in mid-journey." |

## 2. Three neighbouring fields

**Workflow engines.** They solved long-running, restartable processes under the name durable execution.
- *Carries over:* durable timers, retries with idempotency keys, versioning of in-flight runs, and replay as a debugging tool (Test mode is a replay).
- *Where it breaks:* engineers want in-flight runs preserved exactly; marketers want to change what in-flight travelers get. Journeys are edited live by non-engineers, and there are millions of small instances rather than thousands of large ones.
- *Terms that come back:* durable timer, versioning, idempotency key, replay.

**Business process modelling (BPMN).** It solved "draw a branching process and check it is sound".
- *Carries over:* an [exclusive gateway](https://github.com/camunda/camunda-docs/blob/main/docs/components/modeler/bpmn/exclusive-gateways/exclusive-gateways.md) ("selects one outgoing sequence flow based on data") is the If / else and Multi-way split; a race between an event and a timer is Wait for event; soundness checks (no dead ends, nothing unreachable) are the Checks panel. [bpmn-js](https://github.com/bpmn-io/bpmn-js) is the equivalent open-source canvas.
- *Where it breaks:* a BPMN process can be in several places at once; a traveler is in one step. BPMN has no notion of consent, quiet hours or message fatigue.
- *Terms that come back:* exclusive gateway, soundness, boundary event (an exit that can fire from anywhere).

**Online controlled experiments, and clinical trials before them.** They solved "did the treatment cause the outcome".
- *Carries over:* the randomisation unit, holdouts, analysing people by the group they were assigned to even if the message never reached them, naming the primary metric before looking, and not stopping early on a good day. GrowthBook's engine lists the standard corrections: ["CUPED, Sequential, Bayesian … SRM checks"](https://github.com/growthbook/growthbook).
- *Where it breaks:* a traveler is in several journeys at once, so treatments interfere; bookings are rare and arrive days later; cancellations undo the outcome after it was counted.
- *Terms that come back:* holdout, sample ratio mismatch, intention-to-treat, sequential testing.

## 3. What the brief did not mention but should care about

- **In-flight travelers on publish.** The dialog offers a choice; nothing defines what it means for a deleted or changed step.
- **Duplicate sends.** Retries exist on webhooks; nothing prevents a second send.
- **Stale offers.** An abandoned-checkout email quotes a price and a room. By send time the price may have changed or the room sold. Content needs a check at send time with a fallback or a skip.
- **Arbitration across journeys.** One traveler can be in three live journeys. Caps and priority exist as settings; there is no view of who actually loses a message and why.
- **Consent by country and channel.** Opt-in rules and quiet-hour laws for SMS and WhatsApp differ by market; the settings assume one rule set.
- **Cost.** SMS, WhatsApp and vouchers cost money per traveler. No step shows cost or enforces a budget.
- **The right outcome.** Net bookings after cancellations per entrant against the holdout, not clicks.
- **Identity.** Signed-out searchers who later sign in.
- **The editor at scale and for everyone.** Measured for the first time in this pass: see [findings.md](findings.md).

Two terms a marketer would expect here were left without a citation because their documentation could not be opened from this session: **frequency capping** (a limit on messages per person per period across all journeys; `settings.delivery.capCount` and `channelCaps`) and **send-time optimisation** (delivering at each person's likely engagement hour; the `sto` flag on message steps).

## 4. The brief, rewritten

> Journey Studio is a node-based editor in which lifecycle marketers at an online travel agency author journey definitions: directed graphs of entry triggers, message steps, durable timers, exclusive gateways and experiments, validated against a tracking plan of traveler events and attributes.
>
> A definition must be runnable by a durable-execution engine. That means it states its exit criteria, an idempotency key for every side effect, and a versioning rule for travelers in flight when a new version is published. Personalisation is real Liquid, checked in strict mode against the tracking plan.
>
> Every journey is measured by incrementality: net bookings per entrant against a holdout, analysed by assignment, with a sample-ratio-mismatch check on every split. Targeting moves from propensity to uplift, and channel and path choices are contextual bandits with a stated reward.
>
> The editor itself is held to measured budgets: no serious accessibility violations, and responsive typing and dragging at 500 steps.
