import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { computeStats, srmCheck, chi2Tail, rateDiff, apportion } from '../src/lib/analytics';
import { defOf } from '../src/lib/catalog';
import { TEMPLATES } from '../src/lib/templates';
import { journeyArb, scenarioArb, mkJourney } from './arbitraries';

const RUNS = { numRuns: Number(process.env.FC_RUNS) || 150 };
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

function reconciles(j: ReturnType<typeof mkJourney>, days: number) {
  const s = computeStats(j, days); const T = s.totals; const flow = j.nodes.filter(n => n.type === 'journey');
  const st = (id: string) => s.byNode[id];
  // every traveler who arrives at a step leaves it exactly one way
  for (const n of flow) { const x = st(n.id); expect(x.entered, `${n.data.kind}: entered != left by an output + still waiting + exited`).toBe(sum(Object.values(x.branch || {})) + x.current + (x.exited || 0)); }
  // what a connection carries is what the next step receives
  const inflow = new Map<string, number>();
  for (const e of j.edges) inflow.set(e.target, (inflow.get(e.target) || 0) + (s.edgeFlow[e.id] ?? 0));
  for (const n of flow) if (n.data.kind === 'jump' && n.data.config.target) inflow.set(n.data.config.target, (inflow.get(n.data.config.target) || 0) + (s.edgeFlow['jump_' + n.id] ?? 0));
  for (const n of flow) if (!defOf(n.data.kind)!.isEntry) expect(st(n.id).entered).toBe(inflow.get(n.id) || 0);
  // the population
  expect(T.entered).toBe(T.treated + T.holdout);
  expect(sum(flow.filter(n => defOf(n.data.kind)!.isEntry).map(n => st(n.id).entered))).toBe(T.treated);
  expect(sum(T.series.map(d => d.entered))).toBe(T.entered);
  expect(sum(flow.map(n => st(n.id).current))).toBe(T.active);
  // messages
  const ch = flow.filter(n => defOf(n.data.kind)!.isChannel).map(n => st(n.id));
  expect(sum(ch.map(x => x.sent!))).toBe(T.sent);
  for (const x of ch) { expect(x.sent!).toBeLessThanOrEqual(x.entered); expect(x.delivered!).toBeLessThanOrEqual(x.sent!); expect(x.opened!).toBeLessThanOrEqual(x.delivered!); expect(x.clicked!).toBeLessThanOrEqual(x.opened!); expect(x.bounced).toBe(x.sent! - x.delivered!); }
  // bookings and revenue: every treated booking is attributed to exactly one message, or to none
  expect(sum(ch.map(x => x.converted!)) + T.unattributed).toBe(T.conversions);
  expect(sum(T.series.map(d => d.converted))).toBe(T.conversions);
  expect(Math.abs(sum(ch.map(x => x.revenue!)) + T.unattributedRevenue - T.revenue)).toBeLessThanOrEqual(flow.length + 1); // each step's revenue is rounded to whole euros
  expect(T.conversions).toBeLessThanOrEqual(T.treated); expect(T.holdoutConversions).toBeLessThanOrEqual(T.holdout);
  if (T.treated) expect(T.convRate).toBeCloseTo(T.conversions / T.treated, 12);
  if (T.holdout) expect(T.controlRate).toBeCloseTo(T.holdoutConversions / T.holdout, 12);
  expect(T.ci[0]).toBeLessThanOrEqual(T.diff); expect(T.ci[1]).toBeGreaterThanOrEqual(T.diff);
  // intervals are computed on the travelers actually simulated, never on scaled counts
  expect(T.simulated * T.weight).toBe(T.entered);
  const raw = rateDiff(T.conversions / T.weight, T.treated / T.weight, T.holdoutConversions / T.weight, T.holdout / T.weight);
  expect(T.diff).toBeCloseTo(raw.diff, 12); expect(T.ci[0]).toBeCloseTo(raw.ci[0], 12); expect(T.ci[1]).toBeCloseTo(raw.ci[1], 12);
  // every figure is a whole number of travelers
  for (const n of flow) for (const v of [st(n.id).entered, st(n.id).current, st(n.id).sent ?? 0, st(n.id).converted ?? 0]) expect(Number.isInteger(v) && v % T.weight === 0).toBe(true);
  // splits: the arms are the step's outputs, and bookings never exceed entrants
  for (const sp of s.splits) for (const a of sp.arms) { expect(a.entered).toBe(st(sp.nodeId).branch![a.id]); expect(a.bookings).toBeLessThanOrEqual(a.entered); }
  return s;
}

describe('sample analytics: every figure comes from one traveler log', () => {
  it('totals reconcile on any journey, with any exit rules and control group size', () => {
    fc.assert(fc.property(scenarioArb({ cyclic: true }), fc.constantFrom(7, 30, 90), fc.integer({ min: 0, max: 30 }), ({ j }, days, control) => {
      j.settings.audience.controlGroupPct = control; reconciles(j, days);
    }), RUNS);
  });

  it('nothing is sent to a traveler after they book, when booking is an exit criterion', () => {
    // a goal step right after the wait counts bookers; every message after that must show zero bookers arriving booked
    fc.assert(fc.property(journeyArb(), j => {
      j.settings.exitCriteria.events = [j.settings.goal.event]; const s = computeStats(j, 30);
      // travelers who booked during a wait leave by "event happened"; the step that receives them may not send
      for (const n of j.nodes.filter(x => x.data.kind === 'wait_event' && x.data.config.event === j.settings.goal.event)) {
        const e = j.edges.find(x => x.source === n.id && x.sourceHandle === 'yes'); if (!e) continue;
        const t = j.nodes.find(x => x.id === e.target)!; const only = j.edges.filter(x => x.target === t.id).length === 1;
        if (only && defOf(t.data.kind)!.isChannel) expect(s.byNode[t.id].sent, 'a message was sent to travelers who had already booked').toBe(0);
      }
    }), RUNS);
  });

  it('the holdout receives nothing and is measured on the same baseline', () => {
    fc.assert(fc.property(journeyArb(), j => {
      j.settings.audience.controlGroupPct = 100; const s = computeStats(j, 30);
      expect(s.totals.treated).toBe(0); expect(s.totals.sent).toBe(0); expect(s.totals.holdout).toBe(s.totals.entered);
    }), { numRuns: 60 });
  });

  for (const t of TEMPLATES) it(`“${t.name}” reconciles and its fixed-ratio splits pass the sample ratio check`, () => {
    const g = t.build(); const j = mkJourney(g.nodes, g.edges, 7); j.settings.audience.controlGroupPct = 5;
    const s = reconciles(j, 30);
    for (const sp of s.splits) if (sp.srm) expect(sp.srm.p, 'a correctly randomised split was flagged').toBeGreaterThan(0.0005);
    expect(s.totals.entered).toBeGreaterThan(0);
  });
});

describe('scaled audiences', () => {
  it('a fair split on an audience larger than the simulation cap is not reported as a sample ratio mismatch', () => {
    // win-back enters ~163k travelers, more than are simulated; over 80 seeds a fair 45/45/10 split may be flagged at most once
    const t = TEMPLATES.find(x => x.id === 't_winback')!; let flagged = 0; let scaled = 0;
    for (let seed = 1; seed <= 80; seed++) { const g = t.build(); const s = computeStats(mkJourney(g.nodes, g.edges, seed), 30); if (s.totals.weight > 1) scaled++; if (s.splits.some(sp => sp.srm && !sp.srm.ok)) flagged++; }
    expect(scaled).toBeGreaterThan(40); expect(flagged).toBeLessThanOrEqual(1);
  });
});

describe('statistics', () => {
  it('chi-squared tail matches known values', () => {
    expect(chi2Tail(3.841, 1)).toBeCloseTo(0.05, 3); expect(chi2Tail(5.991, 2)).toBeCloseTo(0.05, 3); expect(chi2Tail(16, 1)).toBeCloseTo(6.33e-5, 6); expect(chi2Tail(0, 3)).toBe(1); expect(chi2Tail(23.685, 14)).toBeCloseTo(0.05, 3);
  });
  it('sample ratio check passes an exact split and flags a lopsided one', () => {
    expect(srmCheck([4500, 4500, 1000], [45, 45, 10]).ok).toBe(true);
    const bad = srmCheck([5200, 4800], [50, 50]); expect(bad.chi2).toBeCloseTo(16, 6); expect(bad.ok).toBe(false);
    expect(srmCheck([10, 0], [0, 1]).ok).toBe(false);
  });
  it('the sample ratio check is rarely wrong about a fair split', () => {
    // a fair coin, many times: fewer than 1 in 100 false alarms at the 1-in-1000 threshold
    let flagged = 0; let seed = 12345; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 400; k++) { let a = 0; for (let i = 0; i < 2000; i++) if (r() < 0.5) a++; if (!srmCheck([a, 2000 - a], [1, 1]).ok) flagged++; }
    expect(flagged).toBeLessThan(4);
  });
  it('rate difference interval contains the difference and narrows with more travelers', () => {
    fc.assert(fc.property(fc.integer({ min: 50, max: 5000 }), fc.integer({ min: 50, max: 5000 }), fc.double({ min: 0.01, max: 0.5, noNaN: true }), fc.double({ min: 0.01, max: 0.5, noNaN: true }), (n1, n0, p1, p0) => {
      const a = rateDiff(Math.round(n1 * p1), n1, Math.round(n0 * p0), n0); const b = rateDiff(Math.round(n1 * p1) * 4, n1 * 4, Math.round(n0 * p0) * 4, n0 * 4);
      expect(a.ci[0]).toBeLessThanOrEqual(a.diff); expect(a.ci[1]).toBeGreaterThanOrEqual(a.diff); expect(b.ci[1] - b.ci[0]).toBeLessThan(a.ci[1] - a.ci[0] + 1e-12);
    }));
  });
  it('apportion always adds up', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 100000 }), fc.array(fc.double({ min: 0, max: 100, noNaN: true }), { minLength: 1, maxLength: 8 }), (n, sh) => {
      const out = apportion(n, sh); if (sh.some(x => x > 0) && n > 0) expect(sum(out)).toBe(n); else expect(sum(out)).toBe(0);
    }));
  });
});
