import fc from 'fast-check';
import { NODE_DEFS, defOf } from '../src/lib/catalog';
import { defaultSettings } from '../src/lib/templates';
import type { Journey, JNode, JEdge } from '../src/lib/types';

const ENTRY = NODE_DEFS.filter(d => d.isEntry).map(d => d.kind);
const OTHER = NODE_DEFS.filter(d => !d.isEntry).map(d => d.kind);

export const mkNode = (id: string, kind: string, i = 0): JNode => {
  const d = defOf(kind)!;
  return { id, type: 'journey', position: { x: (i % 5) * 320, y: Math.floor(i / 5) * 220 }, data: { kind, label: `${d.label} ${i}`, config: d.defaults() } };
};

export const mkJourney = (nodes: JNode[], edges: JEdge[], seed = 7): Journey => ({
  id: 'j_test', name: 'Test', description: '', status: 'draft', tags: [], folder: 'Unsorted', owner: 'u1', createdAt: 0, updatedAt: 0,
  nodes, edges, settings: defaultSettings(), versions: [], comments: [], activity: [], seed,
});

/** A random journey: one or two entry triggers, then 0–24 other steps. `cyclic` also allows back-edges and several edges per output. */
export const journeyArb = (opts: { cyclic?: boolean } = {}) =>
  fc.record({
    entries: fc.array(fc.constantFrom(...ENTRY), { minLength: 1, maxLength: 2 }),
    kinds: fc.array(fc.constantFrom(...OTHER), { minLength: 0, maxLength: 24 }),
    picks: fc.array(fc.tuple(fc.nat(), fc.nat(), fc.nat(), fc.boolean()), { minLength: 0, maxLength: 60 }),
    seed: fc.nat(999),
  }).map(({ entries, kinds, picks, seed }) => {
    const nodes = [...entries, ...kinds].map((k, i) => mkNode('n' + i, k, i));
    const edges: JEdge[] = []; const used = new Set<string>();
    for (const [a, b, h, back] of picks) {
      if (nodes.length < 2) break;
      let si = a % nodes.length, ti = b % nodes.length;
      if (!opts.cyclic) { if (si === ti) continue; if (si > ti) [si, ti] = [ti, si]; } else if (!back && si > ti) [si, ti] = [ti, si];
      const s = nodes[si], t = nodes[ti];
      if (s.id === t.id) continue;
      if (defOf(t.data.kind)!.isEntry) continue;
      const outs = defOf(s.data.kind)!.outputs(s.data.config); if (!outs.length) continue;
      const handle = outs[h % outs.length].id;
      if (!opts.cyclic && used.has(s.id + ':' + handle)) continue; // the editor allows one connection per output
      used.add(s.id + ':' + handle);
      edges.push({ id: 'e' + edges.length, source: s.id, sourceHandle: handle, target: t.id, type: 'journey' });
    }
    return mkJourney(nodes, edges, seed);
  });

/** Steps that do something outside the journey: a message, or an action another system sees. */
export const SIDE_EFFECT_KINDS = new Set([...NODE_DEFS.filter(d => d.isChannel).map(d => d.kind), 'ads', 'webhook', 'voucher', 'loyalty', 'wallet', 'agent_task', 'update_profile', 'add_to_segment']);

const EXIT_EVENTS = ['booking_confirmed', 'booking_cancelled', 'unsubscribed', 'checked_out', 'review_submitted'];

/** A journey with random exit rules and message timing options, plus a traveler with a random future. */
export const scenarioArb = (opts: { cyclic?: boolean } = {}) =>
  fc.record({
    j: journeyArb(opts),
    exitEvents: fc.subarray(EXIT_EVENTS),
    exitOnGoal: fc.boolean(),
    goalEvent: fc.constantFrom(...EXIT_EVENTS),
    quiet: fc.boolean(),
    flags: fc.array(fc.tuple(fc.boolean(), fc.boolean(), fc.boolean()), { minLength: 30, maxLength: 30 }),
    base: fc.nat(4),
    events: fc.array(fc.record({ at: fc.integer({ min: 1, max: 400 }), key: fc.constantFrom(...EXIT_EVENTS, 'email_clicked', 'push_opened', 'taxi_booked') }), { maxLength: 8 }),
    consent: fc.array(fc.boolean(), { minLength: 5, maxLength: 5 }),
  }).map(({ j, exitEvents, exitOnGoal, goalEvent, quiet, flags, base, events, consent }) => {
    j.settings.exitCriteria.events = exitEvents;
    j.settings.goal = { ...j.settings.goal, event: goalEvent, exitOnGoal };
    j.settings.delivery.quietHours = quiet;
    j.settings.entry.exclusionSegments = [];
    j.nodes.forEach((n, i) => {
      const d = defOf(n.data.kind)!; const [a, b, c] = flags[i % flags.length];
      if (d.isChannel) n.data.config = { ...n.data.config, sto: a, messageType: b ? 'transactional' : 'marketing', fallback: c };
      if (d.isEntry && n.data.kind === 'trigger_event') n.data.config = { ...n.data.config, event: 'search_performed' };
      if (d.isEntry && n.data.kind === 'trigger_segment') n.data.config = { ...n.data.config, segment: 'seg_all' };
    });
    return { j, exitEvents: [...new Set([...exitEvents, ...(exitOnGoal ? [goalEvent] : [])])], events, base, consent };
  });
