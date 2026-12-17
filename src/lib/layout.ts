import type { JNode, JEdge } from './types';
import { defOf } from './catalog';

export const NODE_W = 280;
const H_GAP = 56;
const V_GAP = 96;

export function nodeWidth(n: JNode) {
  if (n.type === 'note') return (n.measured?.width as number) || 220;
  const d = defOf(n.data.kind);
  const outs = d ? d.outputs(n.data.config).length : 1;
  return Math.max(NODE_W, outs * 128);
}
const nodeHeight = (n: JNode) => (n.measured?.height as number) || 132;

/** Tidy top-down tree layout that tolerates merges (DAG) and multiple entry points. */
export function autoLayout(nodes: JNode[], edges: JEdge[]): JNode[] {
  const flow = nodes.filter(n => n.type !== 'note');
  const byId = new Map(flow.map(n => [n.id, n]));
  const incoming = new Map<string, JEdge[]>();
  const outgoing = new Map<string, JEdge[]>();
  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    (incoming.get(e.target) || incoming.set(e.target, []).get(e.target)!).push(e);
    (outgoing.get(e.source) || outgoing.set(e.source, []).get(e.source)!).push(e);
  }
  // rank via longest path (ignoring back-edges)
  const rank = new Map<string, number>();
  const roots = flow.filter(n => !(incoming.get(n.id)?.length));
  const order: string[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const back = new Set<string>();
  const dfs = (id: string) => {
    visiting.add(id);
    for (const e of outgoing.get(id) || []) {
      if (visiting.has(e.target)) { back.add(e.id); continue; }
      if (!visited.has(e.target)) dfs(e.target);
    }
    visiting.delete(id); visited.add(id); order.push(id);
  };
  roots.forEach(r => dfs(r.id));
  flow.forEach(n => { if (!visited.has(n.id)) dfs(n.id); });
  order.reverse().forEach(id => {
    const r = rank.get(id) ?? 0;
    rank.set(id, r);
    for (const e of outgoing.get(id) || []) if (!back.has(e.id)) rank.set(e.target, Math.max(rank.get(e.target) ?? 0, r + 1));
  });

  // spanning tree: parent = first incoming non-back edge from the deepest-ranked parent
  const children = new Map<string, string[]>();
  const treeParent = new Map<string, string>();
  for (const n of flow) {
    const ins = (incoming.get(n.id) || []).filter(e => !back.has(e.id));
    if (!ins.length) continue;
    const p = ins[0].source;
    treeParent.set(n.id, p);
  }
  const outIndex = (src: string, handle?: string | null) => {
    const sn = byId.get(src)!; const d = defOf(sn.data.kind);
    const outs = d ? d.outputs(sn.data.config) : [];
    const i = outs.findIndex(o => o.id === handle);
    return i < 0 ? 0 : i;
  };
  for (const n of flow) {
    const kids = (outgoing.get(n.id) || []).filter(e => !back.has(e.id) && treeParent.get(e.target) === n.id)
      .sort((a, b) => outIndex(n.id, a.sourceHandle) - outIndex(n.id, b.sourceHandle)).map(e => e.target);
    children.set(n.id, [...new Set(kids)]);
  }
  const width = new Map<string, number>();
  const measure = (id: string): number => {
    const kids = children.get(id) || [];
    const own = nodeWidth(byId.get(id)!);
    const kw = kids.reduce((s, k) => s + measure(k), 0) + Math.max(0, kids.length - 1) * H_GAP;
    const w = Math.max(own, kw);
    width.set(id, w); return w;
  };
  const treeRoots = flow.filter(n => !treeParent.has(n.id));
  treeRoots.forEach(r => measure(r.id));

  // row y offsets
  const maxRank = Math.max(0, ...[...rank.values()]);
  const rowH: number[] = Array(maxRank + 1).fill(0);
  flow.forEach(n => { const r = rank.get(n.id) ?? 0; rowH[r] = Math.max(rowH[r], nodeHeight(n)); });
  const rowY: number[] = []; let acc = 0;
  for (let i = 0; i <= maxRank; i++) { rowY[i] = acc; acc += rowH[i] + V_GAP; }

  const pos = new Map<string, { x: number; y: number }>();
  const place = (id: string, left: number) => {
    const w = width.get(id)!; const nw = nodeWidth(byId.get(id)!);
    pos.set(id, { x: left + (w - nw) / 2, y: rowY[rank.get(id) ?? 0] });
    const kids = children.get(id) || [];
    const kw = kids.reduce((s, k) => s + width.get(k)!, 0) + Math.max(0, kids.length - 1) * H_GAP;
    let x = left + (w - kw) / 2;
    for (const k of kids) { place(k, x); x += width.get(k)! + H_GAP; }
  };
  let x = 0;
  for (const r of treeRoots) { place(r.id, x); x += width.get(r.id)! + H_GAP * 2; }
  // centre around 0
  const minX = Math.min(...[...pos.values()].map(p => p.x));
  const maxX = Math.max(...flow.map(n => (pos.get(n.id)?.x ?? 0) + nodeWidth(n)));
  const shift = -(minX + maxX) / 2;
  return nodes.map(n => (n.type === 'note' || !pos.has(n.id) ? n : { ...n, position: { x: Math.round(pos.get(n.id)!.x + shift), y: Math.round(pos.get(n.id)!.y) } }));
}

/** ids reachable downstream from a node (excluding itself) */
export function descendants(id: string, edges: JEdge[]): Set<string> {
  const out = new Set<string>(); const stack = [id];
  while (stack.length) { const c = stack.pop()!; for (const e of edges) if (e.source === c && !out.has(e.target) && e.target !== id) { out.add(e.target); stack.push(e.target); } }
  return out;
}
