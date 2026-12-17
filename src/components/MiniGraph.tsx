import { useMemo } from 'react';
import type { Template } from '../lib/templates';
import type { JNode, JEdge } from '../lib/types';
import { defOf, catColor } from '../lib/catalog';
import { nodeWidth } from '../lib/layout';

const cache = new Map<string, { nodes: JNode[]; edges: JEdge[] }>();

export function MiniGraph({ t, nodes: n0, edges: e0, h = 104, w = 240 }: { t?: Template; nodes?: JNode[]; edges?: JEdge[]; h?: number; w?: number }) {
  const g = useMemo(() => {
    if (n0) return { nodes: n0, edges: e0 || [] };
    if (!cache.has(t!.id)) cache.set(t!.id, t!.build());
    return cache.get(t!.id)!;
  }, [t, n0, e0]);
  const flow = g.nodes.filter(n => n.type === 'journey');
  if (!flow.length) return null;
  const xs = flow.map(n => n.position.x), ys = flow.map(n => n.position.y);
  const minX = Math.min(...xs), maxX = Math.max(...flow.map(n => n.position.x + nodeWidth(n)));
  const minY = Math.min(...ys), maxY = Math.max(...ys) + 130;
  const s = Math.min((w - 16) / (maxX - minX || 1), (h - 16) / (maxY - minY || 1));
  const ox = (w - (maxX - minX) * s) / 2, oy = (h - (maxY - minY) * s) / 2;
  const P = (n: JNode) => ({ x: ox + (n.position.x - minX) * s, y: oy + (n.position.y - minY) * s, w: nodeWidth(n) * s, h: 110 * s });
  const byId = new Map(flow.map(n => [n.id, n]));
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {g.edges.map(e => { const a = byId.get(e.source), b = byId.get(e.target); if (!a || !b) return null; const pa = P(a), pb = P(b); return <path key={e.id} d={`M${pa.x + pa.w / 2},${pa.y + pa.h} C${pa.x + pa.w / 2},${pa.y + pa.h + 14} ${pb.x + pb.w / 2},${pb.y - 14} ${pb.x + pb.w / 2},${pb.y}`} stroke="var(--border-2)" strokeWidth={1.2} fill="none" />; })}
      {flow.map(n => { const p = P(n); const c = catColor(defOf(n.data.kind)?.category || 'end'); return <rect key={n.id} x={p.x} y={p.y} width={p.w} height={Math.max(4, p.h)} rx={Math.max(2, 10 * s)} fill="var(--surface)" stroke={c} strokeWidth={1.4} />; })}
    </svg>
  );
}
