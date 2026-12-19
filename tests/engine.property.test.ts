import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { validateJourney, computeStats, simulate, behaviourSig } from '../src/lib/engine';
import { sanitizeJourneyGraph, defOf } from '../src/lib/catalog';
import { autoLayout, nodeWidth } from '../src/lib/layout';
import { TEMPLATES } from '../src/lib/templates';
import { TEST_PROFILES } from '../src/lib/data';
import { journeyArb, mkJourney } from './arbitraries';

const RUNS = { numRuns: Number(process.env.FC_RUNS) || 300 };

describe('analytics (computeStats)', () => {
  it('never loses or invents travelers, on any journey a marketer can draw', () => {
    fc.assert(fc.property(journeyArb(), fc.constantFrom(7, 30, 90), (j, days) => {
      const s = computeStats(j, days);
      for (const n of j.nodes) {
        const st = s.byNode[n.id]; expect(st, n.id).toBeTruthy();
        const nums = [st.entered, st.current, st.sent, st.delivered, st.opened, st.clicked, st.converted, st.revenue, st.exited].filter(v => v !== undefined) as number[];
        for (const v of nums) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); }
        const out = Object.values(st.branch || {}).reduce((a, b) => a + b, 0);
        expect(out, `${n.data.kind}: more travelers leave than entered`).toBeLessThanOrEqual(st.entered);
        if (st.sent !== undefined) {
          expect(st.sent).toBeLessThanOrEqual(st.entered);
          expect(st.delivered!).toBeLessThanOrEqual(st.sent);
          expect(st.opened!).toBeLessThanOrEqual(st.delivered!);
          expect(st.clicked!).toBeLessThanOrEqual(st.opened!);
          expect(st.converted!).toBeLessThanOrEqual(st.delivered!);
        }
      }
      // what flows along a connection is what the next step receives
      const inflow = new Map<string, number>();
      for (const e of j.edges) inflow.set(e.target, (inflow.get(e.target) || 0) + (s.edgeFlow[e.id] ?? 0));
      for (const n of j.nodes) if (n.data.kind === 'jump' && n.data.config.target) inflow.set(n.data.config.target, (inflow.get(n.data.config.target) || 0) + (s.edgeFlow['jump_' + n.id] ?? 0));
      for (const n of j.nodes) if (!defOf(n.data.kind)!.isEntry) expect(s.byNode[n.id].entered).toBe(inflow.get(n.id) || 0);
      expect(s.totals.conversions).toBeLessThanOrEqual(Math.max(s.totals.sent, s.totals.entered));
    }), RUNS);
  });

  it('is deterministic: the same journey always reports the same numbers', () => {
    fc.assert(fc.property(journeyArb(), j => { expect(computeStats(j, 30)).toEqual(computeStats(structuredClone(j), 30)); }), { numRuns: 100 });
  });

  it('survives loops and doubled connections without throwing or producing NaN', () => {
    fc.assert(fc.property(journeyArb({ cyclic: true }), j => {
      const s = computeStats(j, 30);
      for (const st of Object.values(s.byNode)) expect(Number.isFinite(st.entered) && st.entered >= 0).toBe(true);
      expect(Number.isFinite(s.totals.revenue)).toBe(true);
    }), RUNS);
  });
});

describe('validation and simulation', () => {
  it('validateJourney never throws and every issue points at a real step', () => {
    fc.assert(fc.property(journeyArb({ cyclic: true }), j => {
      const ids = new Set(j.nodes.map(n => n.id));
      for (const i of validateJourney(j)) { expect(['error', 'warning']).toContain(i.level); if (i.nodeId) expect(ids.has(i.nodeId)).toBe(true); }
    }), RUNS);
  });

  it('simulate always terminates, visits only real steps, and time never runs backwards', () => {
    fc.assert(fc.property(journeyArb({ cyclic: true }), fc.constantFrom(...TEST_PROFILES), (j, p) => {
      const ids = new Set(j.nodes.map(n => n.id));
      const steps = simulate(j, p);
      expect(steps.length).toBeLessThanOrEqual(62);
      let t = 0;
      for (const s of steps) { expect(ids.has(s.nodeId)).toBe(true); expect(Number.isFinite(s.t)).toBe(true); expect(s.t).toBeGreaterThanOrEqual(t); t = s.t; }
    }), RUNS);
  });

  it('a traveler who entered always ends with an explicit outcome', () => {
    fc.assert(fc.property(journeyArb(), fc.constantFrom(...TEST_PROFILES), (j, p) => {
      const steps = simulate(j, p);
      if (steps.length && steps[0].outcome === 'Entered' && steps.length < 60) expect(steps[steps.length - 1].tone === 'exit' || !!steps[steps.length - 1].outcome, JSON.stringify(steps[steps.length - 1])).toBe(true);
    }), RUNS);
  });
});

describe('import repair (sanitizeJourneyGraph)', () => {
  const junkNode = fc.oneof(
    fc.anything(),
    fc.record({ id: fc.oneof(fc.string(), fc.integer(), fc.constant(undefined)), type: fc.constantFrom('journey', 'note', 'x', undefined), position: fc.anything(), data: fc.oneof(fc.anything(), fc.record({ kind: fc.constantFrom('email', 'ab_split', 'condition', 'multi_split', 'jump', 'nope', undefined), label: fc.anything(), config: fc.anything() })) }),
  );
  const junkEdge = fc.oneof(fc.anything(), fc.record({ id: fc.anything(), source: fc.anything(), target: fc.anything(), sourceHandle: fc.anything() }));

  it('accepts any JSON without throwing, and the result is always safe to render, validate, measure and simulate', () => {
    fc.assert(fc.property(fc.oneof(fc.anything(), fc.array(junkNode)), fc.oneof(fc.anything(), fc.array(junkEdge)), (nodes, edges) => {
      const g = sanitizeJourneyGraph(nodes as any, edges as any);
      const j = mkJourney(g.nodes, g.edges);
      for (const n of g.nodes) if (n.type === 'journey') { const d = defOf(n.data.kind)!; d.summary(n.data.config); d.outputs(n.data.config); d.validate(n.data.config); nodeWidth(n); }
      validateJourney(j); computeStats(j, 30); simulate(j, TEST_PROFILES[0]); autoLayout(j.nodes, j.edges);
    }), RUNS);
  });

  it('is idempotent and leaves a valid journey untouched', () => {
    fc.assert(fc.property(journeyArb({ cyclic: true }), j => {
      const once = sanitizeJourneyGraph(j.nodes, j.edges);
      const twice = sanitizeJourneyGraph(once.nodes, once.edges);
      expect(twice.nodes).toEqual(once.nodes); expect(twice.edges).toEqual(once.edges); expect(twice.dropped).toBe(0);
      expect(once.nodes.map(n => n.id)).toEqual(j.nodes.map(n => n.id));
    }), { numRuns: 150 });
  });

  it('keeps at most one connection per output, as the editor does', () => {
    fc.assert(fc.property(journeyArb({ cyclic: true }), j => {
      const g = sanitizeJourneyGraph(j.nodes, j.edges); const seen = new Set<string>();
      for (const e of g.edges) { const k = e.source + ':' + e.sourceHandle; expect(seen.has(k), 'two connections from one output').toBe(false); seen.add(k); }
    }), { numRuns: 150 });
  });
});

describe('auto-arrange', () => {
  it('never places two steps on top of each other', () => {
    fc.assert(fc.property(journeyArb({ cyclic: true }), j => {
      const out = autoLayout(j.nodes, j.edges);
      for (let a = 0; a < out.length; a++) for (let b = a + 1; b < out.length; b++) {
        const A = out[a], B = out[b];
        const overlapX = A.position.x < B.position.x + nodeWidth(B) && B.position.x < A.position.x + nodeWidth(A);
        const overlapY = Math.abs(A.position.y - B.position.y) < 132;
        expect(overlapX && overlapY, `${A.id} overlaps ${B.id}`).toBe(false);
      }
    }), RUNS);
  });

  it('does not change what the journey does', () => {
    fc.assert(fc.property(journeyArb(), j => { expect(behaviourSig(autoLayout(j.nodes, j.edges), j.edges, j.settings)).toBe(behaviourSig(j.nodes, j.edges, j.settings)); }), { numRuns: 100 });
  });
});

describe('templates', () => {
  for (const t of TEMPLATES) it(`“${t.name}” builds with no errors and runs for every test traveler`, () => {
    const g = t.build(); const j = mkJourney(g.nodes, g.edges);
    expect(validateJourney(j).filter(i => i.level === 'error')).toEqual([]);
    expect(sanitizeJourneyGraph(g.nodes, g.edges).dropped).toBe(0);
    for (const p of TEST_PROFILES) expect(simulate(j, p).length).toBeGreaterThan(0);
    const s = computeStats(j, 30); expect(s.totals.entered).toBeGreaterThan(0);
  });
});
