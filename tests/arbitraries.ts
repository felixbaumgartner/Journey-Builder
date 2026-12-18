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
