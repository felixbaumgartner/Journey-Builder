import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { simulate } from '../src/lib/engine';
import { TEST_PROFILES } from '../src/lib/data';
import { scenarioArb } from './arbitraries';

const RUNS = { numRuns: Number(process.env.FC_RUNS) || 300 };
const traveler = (base: number, events: any[], consent: boolean[]) => {
  const p = structuredClone(TEST_PROFILES[base]);
  p.events = [...events].sort((a, b) => a.at - b.at);
  p.segments = [...new Set([...p.segments, 'seg_all'])];
  ['email_opt_in', 'push_enabled', 'sms_opt_in', 'whatsapp_opt_in', 'app_installed'].forEach((k, i) => (p.attrs[k] = consent[i]));
  return p;
};

describe('execution contract of a published journey', () => {
  it('a traveler is in one step at a time: the trace is a single path through the journey', () => {
    fc.assert(fc.property(scenarioArb({ cyclic: true }), ({ j, events, base, consent }) => {
      const steps = simulate(j, traveler(base, events, consent));
      for (let i = 1; i < steps.length; i++) {
        const a = steps[i - 1], b = steps[i];
        const prev = j.nodes.find(n => n.id === a.nodeId)!;
        const linked = j.edges.some(e => e.source === a.nodeId && e.target === b.nodeId) || (prev.data.kind === 'jump' && prev.data.config.target === b.nodeId) || (b.kind === 'end' && b.nodeId === a.nodeId);
        expect(linked, `${a.label} → ${b.label} is not a connection`).toBe(true);
      }
    }), RUNS);
  });

  it('a traveler who meets the exit criteria receives nothing afterwards', () => {
    fc.assert(fc.property(scenarioArb({ cyclic: true }), ({ j, exitEvents, events, base, consent }) => {
      const p = traveler(base, events, consent);
      const exitAt = Math.min(...p.events.filter(e => exitEvents.includes(e.key)).map(e => e.at), Infinity);
      for (const s of simulate(j, p)) {
        if (!hasSideEffect(s.kind)) continue;
        const acted = s.tone === 'msg' || (s.tone === 'ok' && s.outcome !== 'Skipped');
        if (acted) expect(s.t, `“${s.label}” acted at +${s.t}h, after the traveler met the exit criteria at +${exitAt}h`).toBeLessThan(exitAt);
      }
    }), RUNS);
  });
});

import { deliver, migrateTraveler, type RemovedStepPolicy } from '../src/lib/engine';
import { defOf, hasSideEffect } from '../src/lib/catalog';
import { journeyArb, mkNode } from './arbitraries';

describe('once-only sends (idempotency keys)', () => {
  it('every step that acts outside the journey carries a key, unique per traveler, step and visit', () => {
    fc.assert(fc.property(scenarioArb({ cyclic: true }), ({ j, events, base, consent }) => {
      const steps = simulate(j, traveler(base, events, consent)); const keys = new Set<string>();
      for (const s of steps) {
        const acted = hasSideEffect(s.kind) && (s.tone === 'msg' || s.tone === 'ok');
        expect(!!s.key, `${s.label}: ${acted ? 'acted without a key' : 'has a key but did not act'}`).toBe(acted);
        if (s.key) { expect(keys.has(s.key), `duplicate key ${s.key}`).toBe(false); keys.add(s.key); }
      }
    }), RUNS);
  });

  it('retrying a whole trace, any number of times, sends nothing twice', () => {
    fc.assert(fc.property(scenarioArb({ cyclic: true }), fc.integer({ min: 1, max: 4 }), ({ j, events, base, consent }, retries) => {
      const p = traveler(base, events, consent); const ledger = new Set<string>();
      const first = deliver(ledger, simulate(j, p)).length;
      for (let i = 0; i < retries; i++) expect(deliver(ledger, simulate(j, p))).toEqual([]);
      expect(ledger.size).toBe(first);
    }), RUNS);
  });

  it('a different traveler, or a new published version, gets different keys', () => {
    fc.assert(fc.property(scenarioArb(), ({ j, events, consent }) => {
      const a = simulate(j, traveler(0, events, consent)).filter(s => s.key).map(s => s.key);
      const b = simulate(j, traveler(1, events, consent)).filter(s => s.key).map(s => s.key);
      const c = simulate({ ...j, liveVersion: 2 }, traveler(0, events, consent)).filter(s => s.key).map(s => s.key);
      for (const k of a) { expect(b).not.toContain(k); expect(c).not.toContain(k); }
    }), { numRuns: 100 });
  });
});

describe('publishing a new version never strands a traveler in flight', () => {
  // a new version: some steps removed, some reconfigured, connections redrawn
  const editArb = fc.record({ j: journeyArb({ cyclic: true }), cuts: fc.array(fc.nat(), { maxLength: 8 }), tweaks: fc.array(fc.nat(), { maxLength: 6 }), drop: fc.array(fc.nat(), { maxLength: 10 }), swap: fc.array(fc.nat(), { maxLength: 3 }) })
    .map(({ j, cuts, tweaks, drop, swap }) => {
      const gone = new Set(cuts.map(c => j.nodes[c % j.nodes.length].id));
      const swapped = new Set(swap.map(c => j.nodes[c % j.nodes.length].id));
      const tweaked = new Set(tweaks.map(c => j.nodes[c % j.nodes.length].id));
      const nodes = j.nodes.filter(n => !gone.has(n.id)).map((n, i) => swapped.has(n.id) && !defOf(n.data.kind)!.isEntry ? { ...mkNode(n.id, n.data.kind === 'delay' ? 'email' : 'delay', i) } : tweaked.has(n.id) ? { ...n, data: { ...n.data, config: { ...n.data.config, _edited: true } } } : n);
      const dropped = new Set(drop.map(d => j.edges[d % Math.max(1, j.edges.length)]?.id));
      const edges = j.edges.filter(e => !gone.has(e.source) && !gone.has(e.target) && !dropped.has(e.id));
      return { oldV: j, newV: { nodes, edges }, gone, swapped };
    });

  it('every traveler ends in a step that exists in the new version, or leaves by a stated rule', () => {
    fc.assert(fc.property(editArb, fc.constantFrom<RemovedStepPolicy>('exit', 'nearest', 'hold'), ({ oldV, newV, gone, swapped }, removed) => {
      const ids = new Map(newV.nodes.map(n => [n.id, n]));
      for (const n of oldV.nodes) {
        const m = migrateTraveler(oldV, newV, n.id, { mode: 'move', removed });
        const survives = !gone.has(n.id) && !(swapped.has(n.id) && !defOf(n.data.kind)!.isEntry);
        if (survives) { expect(m.to, 'a traveler in a surviving step must stay in it').toBe(n.id); expect(['unchanged', 'reconfigured', 'rewired']).toContain(m.reason); continue; }
        if (m.to === null) { expect(m.reason).toBe(removed === 'hold' ? 'held' : 'exited'); if (removed === 'exit') expect(m.reason).toBe('exited'); continue; }
        expect(removed).toBe('nearest'); expect(m.reason).toBe('moved_to_next');
        const t = ids.get(m.to); expect(t, 'moved to a step that does not exist').toBeTruthy();
        expect(defOf(t!.data.kind)!.isEntry, 'moved into an entry trigger').toBeFalsy();
        expect(oldV.nodes.find(x => x.id === m.to)!.data.kind, 'moved to a step whose type changed').toBe(t!.data.kind);
      }
    }), RUNS);
  });

  it('"finish on the current version" moves nobody', () => {
    fc.assert(fc.property(editArb, ({ oldV, newV }) => {
      for (const n of oldV.nodes) expect(migrateTraveler(oldV, newV, n.id, { mode: 'keep', removed: 'exit' })).toEqual({ to: n.id, reason: 'kept_on_old_version' });
    }), { numRuns: 100 });
  });
});
