import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { simulate } from '../src/lib/engine';
import { TEST_PROFILES } from '../src/lib/data';
import { scenarioArb, SIDE_EFFECT_KINDS } from './arbitraries';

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
        if (!SIDE_EFFECT_KINDS.has(s.kind)) continue;
        const acted = s.tone === 'msg' || (s.tone === 'ok' && s.outcome !== 'Skipped');
        if (acted) expect(s.t, `“${s.label}” acted at +${s.t}h, after the traveler met the exit criteria at +${exitAt}h`).toBeLessThan(exitAt);
      }
    }), RUNS);
  });
});
