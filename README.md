# Journey Studio

**Open it:** https://felixbaumgartner.github.io/Journey-Builder/ · **Feature guide:** https://felixbaumgartner.github.io/Journey-Builder/features/

A customer-journey builder (marketing automation canvas) for an online travel agency.
React 18 + TypeScript + [@xyflow/react](https://reactflow.dev) v12 + zustand, built with Vite into a single self-contained `dist/index.html`.

```bash
npm install
npm run dev        # local dev server
npm run build      # single-file build → dist/index.html
npm run typecheck
npm test           # property-based tests of the engine, import repair, auto-arrange, templates
npm run test:a11y  # axe-core audit of the built app (run npm run build first)
npm run test:perf  # load, drag and typing timings on 50, 200 and 500-step journeys
```

## Layout

| Path | What it holds |
| --- | --- |
| `src/lib/data.ts` | Sample OTA workspace: events, attributes, segments, predictive models, test travelers, team |
| `src/lib/catalog.ts` | The 35 step types: defaults, outputs, canvas summary and validation for each |
| `src/lib/templates.ts` | 12 travel journey templates, default journey settings, seed workspace |
| `src/lib/engine.ts` | Validation rules, deterministic sample analytics, traveler simulation |
| `src/lib/store.ts` | zustand store: journeys, undo/redo history, canvas operations, versions, comments, persistence |
| `src/lib/layout.ts` | Auto-arrange (tidy top-down tree that handles merges) |
| `src/components/` | Home, Builder shell, Canvas (nodes, edges, picker), Palette, Inspector, RuleBuilder, Composer, Panels, Dialogs |
| `features/index.html` | Customer-facing feature guide (standalone page) |
| `tests/` | Property-based tests (vitest + fast-check) and the random-journey generator |
| `scripts/` | Accessibility audit and performance probe, run against the built app with Playwright |
| `docs/` | [The expert vocabulary](docs/reframe.md), [the sharpened improvement prompt](docs/improvement-prompt.md) and [what running it found](docs/findings.md) |

All travelers, metrics and results are sample data; nothing is sent. State is saved to `localStorage` (`journey-studio-v3`).

## Deployment

Every push and pull request is typechecked, tested, built and audited for accessibility. A push to `main` that passes is then deployed to GitHub Pages (`.github/workflows/deploy.yml`): the builder at the site root and the feature guide at `/features/`.
