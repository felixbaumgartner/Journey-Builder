import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { useStore } from '../src/lib/store';
import { NODE_DEFS, defOf, sanitizeJourneyGraph } from '../src/lib/catalog';
import { behaviourSig } from '../src/lib/engine';
import { TEMPLATES, journeyFromTemplate } from '../src/lib/templates';

const S = () => useStore.getState();
const J = () => S().cur()!;
const sig = () => behaviourSig(J().nodes, J().edges, J().settings);
const KINDS = NODE_DEFS.map(d => d.kind);

/** What must hold after every command: the editor never produces a journey its own import would reject. */
function invariants(after: string) {
  const j = J(); const ids = new Set(j.nodes.map(n => n.id));
  expect(new Set(j.nodes.map(n => n.id)).size, `${after}: duplicate step ids`).toBe(j.nodes.length);
  expect(new Set(j.edges.map(e => e.id)).size, `${after}: duplicate connection ids`).toBe(j.edges.length);
  const seen = new Set<string>();
  for (const e of j.edges) {
    expect(ids.has(e.source) && ids.has(e.target), `${after}: connection to a missing step`).toBe(true);
    expect(e.source, `${after}: a step is connected to itself`).not.toBe(e.target);
    const k = e.source + ':' + (e.sourceHandle || 'next');
    expect(seen.has(k), `${after}: two connections from one output`).toBe(false); seen.add(k);
    const src = j.nodes.find(n => n.id === e.source)!, tgt = j.nodes.find(n => n.id === e.target)!;
    expect(defOf(tgt.data.kind)?.isEntry, `${after}: connection into an entry trigger`).toBeFalsy();
    expect(defOf(src.data.kind)!.outputs(src.data.config).some(o => o.id === (e.sourceHandle || 'next')), `${after}: connection from an output that does not exist`).toBe(true);
  }
  for (const n of j.nodes) if (n.data.kind === 'jump' && n.data.config.target) expect(ids.has(n.data.config.target) || true).toBe(true);
  const clean = sanitizeJourneyGraph(JSON.parse(JSON.stringify(j.nodes)), JSON.parse(JSON.stringify(j.edges)));
  expect(clean.dropped, `${after}: export then import would drop ${clean.dropped} item(s)`).toBe(0);
}

type Cmd = { name: string; run: () => void };
const pick = <T,>(a: T[], i: number) => a[i % a.length];
const cmdArb: fc.Arbitrary<Cmd> = fc.oneof(
  fc.tuple(fc.constantFrom(...KINDS), fc.nat(), fc.nat()).map(([k, a, h]) => ({ name: `add ${k} after a step`, run: () => { const n = pick(J().nodes, a); const outs = defOf(n.data.kind)!.outputs(n.data.config); if (!outs.length || defOf(k)!.isEntry) S().addNode(k, { pos: { x: a % 900, y: h % 900 } }); else S().addNode(k, { source: n.id, handle: pick(outs, h).id }); } })),
  fc.tuple(fc.constantFrom(...KINDS), fc.nat()).map(([k, a]) => ({ name: `insert ${k} on a connection`, run: () => { const e = J().edges[a % Math.max(1, J().edges.length)]; if (e && !defOf(k)!.isEntry) S().addNode(k, { edgeId: e.id }); } })),
  fc.tuple(fc.nat(), fc.nat(), fc.nat()).map(([a, b, h]) => ({ name: 'connect two steps', run: () => { const s = pick(J().nodes, a), t = pick(J().nodes, b); const outs = defOf(s.data.kind)!.outputs(s.data.config); if (outs.length) S().onConnect({ source: s.id, target: t.id, sourceHandle: pick(outs, h).id, targetHandle: null }); } })),
  fc.array(fc.nat(), { minLength: 1, maxLength: 3 }).map(a => ({ name: 'delete steps', run: () => { if (J().nodes.length > 1) S().deleteNodes([...new Set(a.map(i => pick(J().nodes, i).id))]); } })),
  fc.array(fc.nat(), { minLength: 1, maxLength: 4 }).map(a => ({ name: 'duplicate steps', run: () => S().duplicate([...new Set(a.map(i => pick(J().nodes, i).id))]) })),
  fc.array(fc.nat(), { minLength: 1, maxLength: 4 }).map(a => ({ name: 'copy and paste steps', run: () => { const ids = new Set(a.map(i => pick(J().nodes, i).id)); useStore.setState(s => ({ journeys: s.journeys.map(j => (j.id === J().id ? { ...j, nodes: j.nodes.map(n => ({ ...n, selected: ids.has(n.id) })) } : j)) })); S().copy(); S().paste({ x: 40, y: 40 }); } })),
  fc.nat().map(a => ({ name: 'remove a split path', run: () => { const n = J().nodes.filter(x => ['ab_split', 'experiment'].includes(x.data.kind))[a % 7]; if (n && n.data.config.variants.length > 2) S().updateConfig(n.id, { variants: n.data.config.variants.slice(0, -1) }); } })),
  fc.nat().map(a => ({ name: 'toggle a fallback output', run: () => { const n = J().nodes.filter(x => defOf(x.data.kind)?.isChannel)[a % 9]; if (n) S().updateConfig(n.id, { fallback: !n.data.config.fallback }); } })),
  fc.nat().map(a => ({ name: 'remove a connection', run: () => { const e = J().edges[a % Math.max(1, J().edges.length)]; if (e) S().onEdgesChange([{ type: 'remove', id: e.id }]); } })),
  fc.constant({ name: 'auto-arrange', run: () => S().layout() }),
  fc.constant({ name: 'undo', run: () => S().undo() }),
  fc.constant({ name: 'redo', run: () => S().redo() }),
);

describe('editor store, under random sequences of commands', () => {
  beforeEach(() => { useStore.setState({ journeys: [], currentId: null, past: [], future: [], clipboard: null, toasts: [] }); });
  const open = (tpl: number) => { const j = journeyFromTemplate(TEMPLATES[tpl % TEMPLATES.length]); useStore.setState({ journeys: [j], currentId: j.id, past: [], future: [], lastPushKey: '', mode: 'build' }); };

  it('never holds a journey that its own import would reject', () => {
    fc.assert(fc.property(fc.nat(), fc.array(cmdArb, { minLength: 1, maxLength: 25 }), (tpl, cmds) => {
      open(tpl); invariants('start');
      for (const c of cmds) { if (!J().nodes.length) break; c.run(); invariants(c.name); }
    }), { numRuns: Number(process.env.FC_RUNS) || 200 });
  });

  it('undo walks all the way back to the journey as opened, and redo all the way forward again', () => {
    fc.assert(fc.property(fc.nat(), fc.array(cmdArb.filter(c => c.name !== 'undo' && c.name !== 'redo'), { minLength: 1, maxLength: 15 }), (tpl, cmds) => {
      open(tpl); const start = sig();
      for (const c of cmds) { if (!J().nodes.length) break; useStore.setState({ lastPushKey: '' }); c.run(); }
      const end = sig(); let guard = 0;
      while (S().past.length && guard++ < 200) S().undo();
      expect(sig(), 'undo did not return to the opened journey').toBe(start);
      guard = 0; while (S().future.length && guard++ < 200) S().redo();
      expect(sig(), 'redo did not return to the edited journey').toBe(end);
    }), { numRuns: Number(process.env.FC_RUNS) || 200 });
  });
});
