import React, { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow, Background, BackgroundVariant, MiniMap, Handle, Position, useReactFlow, useViewport, getSmoothStepPath, BaseEdge, EdgeLabelRenderer,
  type NodeProps, type EdgeProps, NodeResizer, MarkerType,
} from '@xyflow/react';
import {
  Plus, Minus, Maximize, LayoutGrid, StickyNote, Map as MapIcon, Grid3x3, Copy, Trash2, Ban, MessagesSquare, Pencil, Search, Lock, Unlock,
  AlertCircle, AlertTriangle, Users, ClipboardPaste, MousePointerClick, CopyPlus, Edit3,
} from 'lucide-react';
import { useStore, pointerRef, useHover } from '../lib/store';
import { defOf, CATEGORIES, NODE_DEFS, catColor } from '../lib/catalog';
import type { JNode, JEdge, Issue } from '../lib/types';
import { fmt, pct, money } from '../lib/data';
import type { NodeStats } from '../lib/engine';
import { nodeWidth } from '../lib/layout';

const ENTRY_EXAMPLES: Record<string, string> = {
  trigger_event: 'When a traveler does something, e.g. abandons checkout',
  trigger_segment: 'Everyone in a segment, once or on a schedule, e.g. lapsed travelers every Tuesday',
  trigger_date: 'Relative to a date, e.g. 7 days before check-in or on a birthday',
  trigger_audience_change: 'When someone joins or leaves a segment, e.g. reaches Level 2',
  trigger_geo: 'On arrival somewhere, e.g. landing at the destination airport',
  trigger_api: 'From your own systems, e.g. a failed payment',
};
/** Above this many steps only on-screen steps are mounted. Measured in docs/findings.md: by 150 steps, mounting everything is over the typing budget. */
export const VIRTUALIZE_ABOVE = 100;
export interface Ctx {
  mode: 'build' | 'analytics' | 'test';
  issues: Record<string, Issue[]>;
  stats?: Record<string, NodeStats>;
  edgeFlow?: Record<string, number>;
  maxFlow: number;
  est: Record<string, number>;
  sim?: { active?: string; visited: Set<string>; edges: Set<string> };
  comments: Record<string, number>;
  connected: Set<string>;
  readOnly: boolean;
}
export const CanvasCtx = createContext<Ctx>({ mode: 'build', issues: {}, est: {}, comments: {}, connected: new Set(), readOnly: false, maxFlow: 1 });

/* ------------------------------------------------------------ nodes */
const JourneyNode = memo(({ id, data, selected }: NodeProps<JNode>) => {
  const ctx = useContext(CanvasCtx);
  const d = defOf(data.kind);
  const set = useStore(s => s.set);
  if (!d) return null;
  const Icon = d.icon; const color = catColor(d.category);
  const outs = d.outputs(data.config);
  const iss = ctx.issues[id] || [];
  const errs = iss.filter(i => i.level === 'error').length; const warns = iss.length - errs;
  const st = ctx.stats?.[id];
  const lines = d.summary(data.config);
  const simOn = ctx.sim?.active === id; const simDone = ctx.sim?.visited.has(id);
  const dim = ctx.mode === 'test' && ctx.sim && ctx.sim.visited.size > 0 && !simDone;
  const w = nodeWidth({ data, type: 'journey' } as any);
  const openPicker = (e: React.MouseEvent, handle: string) => {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    set({ picker: { x: r.left + r.width / 2, y: r.bottom + 6, source: id, handle } });
  };
  const ariaDesc = `${d.label}: ${data.label}. ${lines.join('. ')}${errs ? `. ${errs} error${errs > 1 ? 's' : ''}` : ''}`;
  return (
    <div className={'jn' + (errs && ctx.mode === 'build' ? ' err' : '') + (data.disabled ? ' disabled' : '') + (simOn ? ' sim-on' : simDone ? ' sim-done' : '') + (dim ? ' dim' : '')}
      style={{ ['--c' as any]: color, ['--w' as any]: w + 'px' }} title={ariaDesc} data-testid={`node-${data.kind}`}>
      {!d.isEntry && <Handle type="target" position={Position.Top} isConnectable={!ctx.readOnly} />}
      <div className="jn-badges">
        {ctx.mode === 'build' && iss.length > 0 && <span className="sr">{errs ? `${errs} error${errs > 1 ? 's' : ''}` : `${warns} warning${warns > 1 ? 's' : ''}`}: {iss.map(i => i.msg).join('; ')}</span>}
        {ctx.mode === 'build' && errs > 0 && <span className="jn-badge e" aria-hidden="true" title={iss.filter(i => i.level === 'error').map(i => i.msg).join('\n')}><AlertCircle size={11} />{errs}</span>}
        {ctx.mode === 'build' && !errs && warns > 0 && <span className="jn-badge w" aria-hidden="true" title={iss.map(i => i.msg).join('\n')}><AlertTriangle size={11} />{warns}</span>}
        {ctx.comments[id] > 0 && <span className="jn-badge c" title="Comments"><MessagesSquare size={11} />{ctx.comments[id]}</span>}
        {data.disabled && <span className="jn-badge d">Paused</span>}
      </div>
      {selected && !ctx.readOnly && <NodeToolbar id={id} isChannel={!!d.isChannel} disabled={!!data.disabled} />}
      <div className="jn-h">
        <div className="jn-ic"><Icon size={17} /></div>
        <div className="jn-t">
          <div className="jn-k">{d.isEntry ? 'Entry · ' : ''}{d.label}</div>
          <div className="jn-l">{data.label}</div>
        </div>
      </div>
      <div className="jn-b">{lines.map((l, i) => <div className="ln" key={i} title={l}>{l}</div>)}</div>
      {outs.length > 1 && (
        <div className="jn-outs">{outs.map(o => <div className="jn-out" key={o.id}><span className={'ol ' + (o.tone || '')} title={o.label}>{o.label}{ctx.mode === 'analytics' && st?.branch && st.entered ? ` · ${pct((st.branch[o.id] || 0) / st.entered, 0)}` : ''}</span></div>)}</div>
      )}
      {ctx.mode === 'analytics' && st ? (
        d.isChannel && st.sent != null ? (
          <div className="jn-stats">
            <div><b>{fmt(st.sent)}</b><span>Sent</span></div>
            <div><b>{pct((st.opened || 0) / Math.max(1, st.delivered || 1), 1)}</b><span>{data.kind === 'sms' ? 'Delivered' : 'Opened'}</span></div>
            <div><b>{pct((st.clicked || 0) / Math.max(1, st.delivered || 1), 1)}</b><span>Clicked</span></div>
            <div><b>{money(st.revenue || 0)}</b><span>Revenue</span></div>
          </div>
        ) : (
          <div className="jn-stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div><b>{fmt(st.entered)}</b><span>Entered</span></div>
            <div><b>{fmt(st.current)}</b><span>In step now</span></div>
            <div><b>{data.kind === 'goal' || data.kind === 'wait_event' ? fmt(st.converted || 0) : fmt(st.exited || 0)}</b><span>{data.kind === 'goal' ? 'Converted' : data.kind === 'wait_event' ? 'Did event' : 'Exited'}</span></div>
          </div>
        )
      ) : (
        <div className="jn-f">
          <span className="est" title="Estimated travelers reaching this step in 30 days"><Users size={12} /><b>~{fmt(ctx.est[id] || 0)}</b> / 30d</span>
          {d.isChannel && data.config.locales?.length > 0 && <span>{data.config.locales.map((l: string) => l.toUpperCase()).join(' ')}</span>}
        </div>
      )}
      {data.kind === 'jump' && <Handle type="source" id="jump" position={Position.Right} isConnectable={false} style={{ opacity: 0, pointerEvents: 'none' }} />}
      {outs.map((o, i) => (
        <React.Fragment key={o.id}>
          <Handle type="source" id={o.id} position={Position.Bottom} isConnectable={!ctx.readOnly} style={{ left: `${((i + 0.5) / outs.length) * 100}%` }} title={`Output: ${o.label}`} />
          {ctx.mode === 'build' && !ctx.readOnly && !ctx.connected.has(`${id}:${o.id}`) && (
            <button className="addbtn nodrag" style={{ left: `${((i + 0.5) / outs.length) * 100}%` }} onClick={e => openPicker(e, o.id)} aria-label={`Add step after ${data.label} – ${o.label}`} title={`Add step to “${o.label}”`}><Plus size={14} /></button>
          )}
        </React.Fragment>
      ))}
    </div>
  );
});

function NodeToolbar({ id, isChannel, disabled }: { id: string; isChannel: boolean; disabled: boolean }) {
  const s = useStore.getState();
  return (
    <div className="jn-hover nodrag" onMouseDown={e => e.stopPropagation()}>
      {isChannel && <button title="Edit content" aria-label="Edit content" onClick={() => s.set({ composerId: id })}><Edit3 size={15} /></button>}
      <button title="Duplicate (Ctrl+D)" aria-label="Duplicate" onClick={() => s.duplicate([id])}><CopyPlus size={15} /></button>
      <button title={disabled ? 'Resume step' : 'Pause step (skip)'} aria-label={disabled ? 'Resume step' : 'Pause step'} onClick={() => s.updateNode(id, { disabled: !disabled })}><Ban size={15} /></button>
      <button title="Comment" aria-label="Comment" onClick={() => s.set({ panel: 'comments', focusNode: id })}><MessagesSquare size={15} /></button>
      <button className="del" title="Delete (Del)" aria-label="Delete step" onClick={() => s.deleteNodes([id])}><Trash2 size={15} /></button>
    </div>
  );
}

const NoteNode = memo(({ id, data, selected }: NodeProps<JNode>) => {
  const updateConfig = useStore(s => s.updateConfig);
  const ctx = useContext(CanvasCtx);
  const colors = ['yellow', 'blue', 'green', 'pink'];
  return (
    <>
      <NodeResizer isVisible={selected && !ctx.readOnly} minWidth={180} minHeight={90} lineStyle={{ borderColor: 'var(--primary)' }} handleStyle={{ width: 8, height: 8, borderRadius: 2 }} />
      <div className={'note ' + data.config.color}>
        <div className="nh"><StickyNote size={11} />Note
          {selected && <span className="row nodrag" style={{ marginLeft: 'auto', gap: 4 }}>{colors.map(c => <button key={c} aria-label={`${c} note`} onClick={() => updateConfig(id, { color: c })} className={'note ' + c} style={{ width: 14, height: 14, minHeight: 0, padding: 0, borderRadius: 4, border: data.config.color === c ? '2px solid currentColor' : '1px solid rgba(0,0,0,.2)' }} />)}</span>}
        </div>
        <textarea className="nodrag" aria-label="Note text" placeholder="Write a note for your team…" value={data.config.text} readOnly={ctx.readOnly} onChange={e => updateConfig(id, { text: e.target.value }, 'note:' + id)} />
      </div>
    </>
  );
});

/* ------------------------------------------------------------ edges */
const JourneyEdge = memo((p: EdgeProps<JEdge>) => {
  const ctx = useContext(CanvasCtx);
  const set = useStore(s => s.set);
  const hovered = useHover(s => s.id === p.id);
  const [path, lx, ly] = getSmoothStepPath({ sourceX: p.sourceX, sourceY: p.sourceY, targetX: p.targetX, targetY: p.targetY, sourcePosition: p.sourcePosition, targetPosition: p.targetPosition, borderRadius: 18, offset: 28 });
  const flow = ctx.edgeFlow?.[p.id];
  const simOn = ctx.sim?.edges.has(p.id);
  const width = ctx.mode === 'analytics' && flow != null ? 1.5 + 9 * Math.sqrt(flow / ctx.maxFlow) : 2;
  const stroke = simOn ? 'var(--primary)' : ctx.mode === 'analytics' ? 'color-mix(in srgb, var(--primary) 45%, var(--dotc))' : p.selected ? 'var(--primary)' : undefined;
  return (
    <>
      <BaseEdge id={p.id} path={path} markerEnd={p.markerEnd} interactionWidth={22} style={{ strokeWidth: width, stroke, opacity: ctx.mode === 'test' && ctx.sim?.visited.size && !simOn ? 0.25 : 1, transition: 'stroke-width .3s' }} />
      <EdgeLabelRenderer>
        <div className={'edge-label nodrag nopan' + (p.selected || hovered ? ' show' : '')} style={{ transform: `translate(${ctx.mode === 'analytics' ? '-50%' : '10px'}, -50%) translate(${lx}px, ${ly}px)` }}
          onMouseEnter={() => useHover.getState().enter(p.id)} onMouseLeave={() => useHover.getState().leave(p.id)}>
          {ctx.mode === 'analytics' && flow != null && <span className="edge-flow">{fmt(flow)}</span>}
          {ctx.mode === 'build' && !ctx.readOnly && (p.selected || hovered) && (
            <button className="edge-plus" aria-label="Insert step on this connection" title="Insert step here" onClick={e => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); set({ picker: { x: r.left + r.width / 2, y: r.bottom + 6, edgeId: p.id } }); }}><Plus size={13} /></button>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
});
const JumpEdge = memo((p: EdgeProps) => {
  const [path] = getSmoothStepPath({ ...p, borderRadius: 24, offset: 60 } as any);
  return <BaseEdge id={p.id} path={path} markerEnd={p.markerEnd} style={{ stroke: '#d97706', strokeDasharray: '6 5', strokeWidth: 1.8 }} />;
});

const nodeTypes = { journey: JourneyNode, note: NoteNode };
const edgeTypes = { journey: JourneyEdge, jump: JumpEdge };

/* ------------------------------------------------------------ picker */
export function NodePicker() {
  const picker = useStore(s => s.picker); const set = useStore(s => s.set); const addNode = useStore(s => s.addNode);
  const [q, setQ] = useState(''); const [i, setI] = useState(0);
  const isEntryCtx = !picker?.source && !picker?.edgeId;
  const items = useMemo(() => {
    const base = NODE_DEFS.filter(d => (isEntryCtx ? true : !d.isEntry));
    if (!q.trim()) return base;
    const t = q.trim().toLowerCase();
    const score = (d: typeof base[0]) => { const l = d.label.toLowerCase(); if (l.startsWith(t)) return 0; if (l.split(/[^a-z]+/).some(w => w.startsWith(t))) return 1; if (l.includes(t)) return 2; if ((d.keywords || '').toLowerCase().split(' ').some(w => w.startsWith(t))) return 3; if (d.desc.toLowerCase().split(/[^a-z]+/).some(w => w.startsWith(t))) return 4; return 9; };
    return base.map(d => [d, score(d)] as const).filter(x => x[1] < 9).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  }, [q, isEntryCtx]);
  useEffect(() => { setQ(''); setI(0); }, [picker]);
  if (!picker) return null;
  const choose = (kind: string) => {
    addNode(kind, picker.edgeId ? { edgeId: picker.edgeId } : picker.source ? { source: picker.source, handle: picker.handle } : { pos: picker.flowPos });
    set({ picker: null });
  };
  const left = Math.min(Math.max(8, picker.x - 160), window.innerWidth - 330);
  const top = Math.min(picker.y, window.innerHeight - 430);
  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 310 }} onMouseDown={() => set({ picker: null })} />
      <div className="picker" style={{ left, top }} role="dialog" aria-label="Add a step">
        <div className="search"><Search size={15} /><input autoFocus className="input" placeholder="Search steps…" value={q} aria-label="Search steps"
          onChange={e => { setQ(e.target.value); setI(0); }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(items.length - 1, x + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); }
            if (e.key === 'Enter' && items[i]) choose(items[i].kind);
            if (e.key === 'Escape') set({ picker: null });
          }} /></div>
        <div className="picker-list" role="listbox" aria-label="Steps">
          {(q.trim() ? [{ id: '_', label: 'Best matches', color: '' }] : CATEGORIES).map(c => {
            const list = q.trim() ? items : items.filter(d => d.category === c.id); if (!list.length) return null;
            return (
              <div key={c.id}>
                <div className="cmdk-group">{c.label}</div>
                {list.map(d => {
                  const idx = items.indexOf(d); const Icon = d.icon; const col = catColor(d.category);
                  return (
                    <button key={d.kind} role="option" aria-selected={idx === i} className={'pitem' + (idx === i ? ' on' : '')} onMouseEnter={() => setI(idx)} onClick={() => choose(d.kind)}>
                      <span className="pi" style={{ background: `color-mix(in srgb, ${col} 13%, var(--surface))`, color: col }}><Icon size={16} /></span>
                      <span><div className="pt">{d.label}</div><div className="pd">{d.desc}</div></span>
                    </button>
                  );
                })}
              </div>
            );
          })}
          {!items.length && <div className="empty small">No steps match “{q}”</div>}
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------ canvas */
export function Canvas({ ctx }: { ctx: Ctx }) {
  const j = useStore(s => s.cur())!;
  const st = useStore();
  const rf = useReactFlow();
  const { zoom } = useViewport();
  const wrap = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<null | { x: number; y: number; node?: JNode; flow: { x: number; y: number } }>(null);
  const locked = useStore(s => s.locked);
  const setLocked = (v: boolean) => useStore.getState().set({ locked: v });
  const readOnly = ctx.readOnly || locked;

  const smartFit = useCallback((duration = 0) => {
    const flow = j.nodes.filter(n => n.type === 'journey'); if (!flow.length || !wrap.current) return;
    const r = wrap.current.getBoundingClientRect();
    if (r.width < 640) { const top = flow.reduce((a, n) => (n.position.y < a.position.y ? n : a), flow[0]); const z = Math.max(0.5, Math.min(0.8, (r.width - 32) / nodeWidth(top))); rf.setViewport({ x: r.width / 2 - (top.position.x + nodeWidth(top) / 2) * z, y: 110 - top.position.y * z, zoom: z }, { duration }); return; }
    const minX = Math.min(...flow.map(n => n.position.x)), maxX = Math.max(...flow.map(n => n.position.x + nodeWidth(n)));
    const minY = Math.min(...flow.map(n => n.position.y)), maxY = Math.max(...flow.map(n => n.position.y + ((n.measured?.height as number) || 130)));
    const zw = (r.width - 80) / (maxX - minX), zh = (r.height - 80) / (maxY - minY);
    if (Math.min(zw, zh) >= 0.62) { rf.fitView({ padding: 0.15, maxZoom: 1, duration }); return; }
    const z = Math.max(0.62, Math.min(1, zw));
    rf.setViewport({ x: r.width / 2 - ((minX + maxX) / 2) * z, y: 92 - minY * z, zoom: z }, { duration });
  }, [j.nodes, rf]);
  useEffect(() => { const t = setTimeout(() => smartFit(0), 80); return () => clearTimeout(t); }, [j.id]);
  useEffect(() => {
    if (!st.focusNode) return;
    const n = j.nodes.find(x => x.id === st.focusNode);
    if (n && wrap.current) {
      const vp = rf.getViewport(); const r = wrap.current.getBoundingClientRect();
      const sx = n.position.x * vp.zoom + vp.x, sy = n.position.y * vp.zoom + vp.y;
      if (sx < 40 || sy < 40 || sx > r.width - 300 || sy > r.height - 160) rf.setCenter(n.position.x + 140, n.position.y + 70, { zoom: Math.max(vp.zoom, 0.8), duration: 350 });
    }
    if (st.panel !== 'comments') st.set({ focusNode: null });
  }, [st.focusNode]);
  // keep the selected step clear of the inspector that opens beside it
  const selId = j.nodes.length && j.nodes.filter(n => n.selected).length === 1 ? j.nodes.find(n => n.selected)!.id : null;
  useEffect(() => {
    if (!selId) return;
    const t = setTimeout(() => {
      const n = j.nodes.find(x => x.id === selId); if (!n || !wrap.current) return;
      const vp = rf.getViewport(); const r = wrap.current.getBoundingClientRect();
      const sx = n.position.x * vp.zoom + vp.x, w = nodeWidth(n) * vp.zoom;
      if (sx + w > r.width - 16) rf.setViewport({ ...vp, x: vp.x - (sx + w - r.width + 48) }, { duration: 250 });
      else if (sx < 16) rf.setViewport({ ...vp, x: vp.x + (16 - sx) + 32 }, { duration: 250 });
    }, 380);
    return () => clearTimeout(t);
  }, [selId]);

  const nameOf = useMemo(() => new Map(j.nodes.map(n => [n.id, n.data.label])), [j.nodes]);
  // Each step object handed to React Flow is cached per store object, so it only changes identity when that step itself
  // changes. Deferred recalculations (validation, estimates) must never replace step objects: a second copy arriving
  // before a new step is measured makes React Flow drop that step's connections.
  const mapped = useRef(new WeakMap<object, any>());
  const nodes = useMemo(() => j.nodes.map(n => {
    let m = mapped.current.get(n);
    if (!m) {
      const d0 = n.type === 'journey' ? defOf(n.data.kind) : null;
      const ariaLabel = n.type === 'journey'
        ? `${d0?.label}: ${n.data.label}. ${d0?.summary(n.data.config).join('. ')}${n.data.disabled ? '. Paused' : ''}`
        : `Sticky note: ${String(n.data.config?.text || 'empty').slice(0, 80)}`;
      m = { ...n, ariaLabel };
      mapped.current.set(n, m);
    }
    return m;
  }), [j.nodes]);
  const edges = useMemo(() => {
    const base = j.edges.map(e => ({ ...e, ariaLabel: `Connection from ${nameOf.get(e.source)}${e.sourceHandle && e.sourceHandle !== 'next' ? ` (${e.sourceHandle.length > 14 ? 'path' : e.sourceHandle})` : ''} to ${nameOf.get(e.target)}`, type: 'journey', markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, markerUnits: 'userSpaceOnUse', color: ctx.sim?.edges.has(e.id) ? 'var(--primary)' : ctx.mode === 'analytics' ? '#8ea2d8' : 'var(--dotc)' } }));
    const jumps = j.nodes.filter(n => n.data.kind === 'jump' && n.data.config.target).map(n => ({ id: 'jump_' + n.id, source: n.id, sourceHandle: 'jump', ariaLabel: `Jump from ${n.data.label} to ${nameOf.get(n.data.config.target)}`, target: n.data.config.target, targetHandle: null, type: 'jump', selectable: false, deletable: false, focusable: false, markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, markerUnits: 'userSpaceOnUse', color: '#d97706' } }));
    return [...base, ...jumps] as any[];
  }, [j.edges, j.nodes, ctx.sim, ctx.mode, nameOf]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const kind = e.dataTransfer.getData('application/journey-node'); if (!kind || readOnly) return;
    const pos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    st.addNode(kind, { pos: { x: pos.x - 140, y: pos.y - 40 } });
  }, [rf, readOnly]);

  const ctxValue = useMemo(() => ({ ...ctx, readOnly }), [ctx, readOnly]);

  return (
    <div className="canvas-wrap" ref={wrap} onMouseMove={e => { pointerRef.current = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }); }} onMouseLeave={() => { pointerRef.current = null; }} onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }} onDrop={onDrop}>
      <CanvasCtx.Provider value={ctxValue}>
        <ReactFlow
          nodes={nodes} edges={edges} nodeTypes={nodeTypes as any} edgeTypes={edgeTypes as any}
          onNodesChange={st.onNodesChange} onEdgesChange={st.onEdgesChange as any} onConnect={st.onConnect}
          nodesDraggable={!readOnly} nodesConnectable={!readOnly} elementsSelectable edgesFocusable={!readOnly}
          deleteKeyCode={null}
          onEdgeMouseEnter={(_, e) => useHover.getState().enter(e.id)} onEdgeMouseLeave={(_, e) => useHover.getState().leave(e.id)} multiSelectionKeyCode={['Shift', 'Meta', 'Control']} selectionKeyCode="Shift"
          onlyRenderVisibleElements={j.nodes.length > VIRTUALIZE_ABOVE}
          snapToGrid={st.snap} snapGrid={[16, 16]} minZoom={0.15} maxZoom={2} zoomOnDoubleClick={false}
          proOptions={{ hideAttribution: true }} panOnScroll={false} selectionOnDrag={false}
          defaultEdgeOptions={{ type: 'journey' }} connectionRadius={36}
          onPaneClick={() => { setMenu(null); }}
          onPaneContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, flow: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) }); }}
          onNodeContextMenu={(e, n) => { e.preventDefault(); st.select(n.id); setMenu({ x: e.clientX, y: e.clientY, node: n as JNode, flow: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) }); }}
          onNodeDoubleClick={(_, n) => { if (defOf((n as JNode).data.kind)?.isChannel && !readOnly) st.set({ composerId: n.id }); }}
          onDoubleClick={e => {
            if (readOnly || !(e.target as HTMLElement).classList.contains('react-flow__pane')) return;
            st.set({ picker: { x: e.clientX, y: e.clientY, flowPos: (() => { const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }); return { x: p.x - 140, y: p.y - 30 }; })() } });
          }}
          aria-label="Journey canvas"
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1.4} color="var(--dot)" />
          {st.minimap && <MiniMap pannable zoomable position="top-right" nodeStrokeWidth={3} nodeBorderRadius={8} style={{ width: 180, height: 120 }}
            nodeColor={n => (n.type === 'note' ? '#facc15' : catColor(defOf((n as JNode).data.kind)?.category || 'end'))} ariaLabel="Mini map" />}
        </ReactFlow>
      </CanvasCtx.Provider>

      {ctx.mode === 'build' && !readOnly && !j.nodes.some(n => n.type === 'journey') && (
        <div className="entry-picker" role="dialog" aria-label="Choose how travelers enter">
          <h2>How do travelers enter this journey?</h2>
          <p className="muted small">Pick a starting point. You can add more entry points later.</p>
          <div className="entry-grid">
            {NODE_DEFS.filter(d => d.isEntry).map(d => { const Icon = d.icon; return (
              <button key={d.kind} onClick={() => { const r = wrap.current!.getBoundingClientRect(); const p = rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + 120 }); st.addNode(d.kind, { pos: { x: p.x - 140, y: p.y } }); }}>
                <span className="pi" style={{ background: 'color-mix(in srgb, #0e9f6e 13%, var(--surface))', color: '#0e9f6e' }}><Icon size={18} /></span>
                <span><b>{d.label}</b><span>{ENTRY_EXAMPLES[d.kind]}</span></span>
              </button>
            ); })}
          </div>
        </div>
      )}
      <div className="ctool" role="toolbar" aria-label="Canvas tools">
        <button className="btn icon sm ghost tip" data-tip="Zoom out" aria-label="Zoom out" onClick={() => rf.zoomOut({ duration: 200 })}><Minus size={16} /></button>
        <span className="zoom" aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button className="btn icon sm ghost tip" data-tip="Zoom in" aria-label="Zoom in" onClick={() => rf.zoomIn({ duration: 200 })}><Plus size={16} /></button>
        <button className="btn icon sm ghost tip" data-tip="Fit to screen (Shift+1)" aria-label="Fit to screen" onClick={() => rf.fitView({ padding: 0.18, duration: 300, maxZoom: 1 })}><Maximize size={15} /></button>
        <span className="vsep" />
        <button className="btn icon sm ghost tip" data-tip="Auto-arrange (Shift+L)" aria-label="Auto-arrange" disabled={readOnly} onClick={() => { st.layout(); setTimeout(() => rf.fitView({ padding: 0.18, duration: 300, maxZoom: 1 }), 50); }}><LayoutGrid size={15} /></button>
        <button className="btn icon sm ghost tip" data-tip="Add sticky note (N)" aria-label="Add sticky note" disabled={readOnly} onClick={() => { const r = wrap.current!.getBoundingClientRect(); const p = rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); st.addNote(p); }}><StickyNote size={15} /></button>
        <span className="vsep" />
        <button className={'btn icon sm ghost tip' + (st.minimap ? ' active' : '')} data-tip="Mini map" aria-label="Toggle mini map" aria-pressed={st.minimap} onClick={() => st.set({ minimap: !st.minimap })}><MapIcon size={15} /></button>
        <button className={'btn icon sm ghost tip' + (st.snap ? ' active' : '')} data-tip="Snap to grid" aria-label="Toggle snap to grid" aria-pressed={st.snap} onClick={() => st.set({ snap: !st.snap })}><Grid3x3 size={15} /></button>
        <button className={'btn icon sm ghost tip' + (locked ? ' active' : '')} data-tip={locked ? 'Unlock canvas' : 'Lock canvas'} aria-label={locked ? 'Unlock canvas' : 'Lock canvas'} aria-pressed={locked} onClick={() => setLocked(!locked)}>{locked ? <Lock size={15} /> : <Unlock size={15} />}</button>
      </div>

      {menu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 290 }} onMouseDown={() => setMenu(null)} onContextMenu={e => { e.preventDefault(); setMenu(null); }} />
          <div className="menu" style={{ left: Math.min(menu.x, window.innerWidth - 230), top: Math.min(menu.y, window.innerHeight - 320) }} role="menu">
            {menu.node ? (
              <>
                <div className="mh">{menu.node.data.label}</div>
                {defOf(menu.node.data.kind)?.isChannel && <button onClick={() => { st.set({ composerId: menu.node!.id }); setMenu(null); }}><Pencil size={15} />Edit content</button>}
                <button disabled={readOnly} onClick={() => { st.duplicate([menu.node!.id]); setMenu(null); }}><CopyPlus size={15} />Duplicate<kbd>Ctrl D</kbd></button>
                <button onClick={() => { st.copy(); setMenu(null); }}><Copy size={15} />Copy<kbd>Ctrl C</kbd></button>
                <button disabled={readOnly} onClick={() => { st.updateNode(menu.node!.id, { disabled: !menu.node!.data.disabled }); setMenu(null); }}><Ban size={15} />{menu.node.data.disabled ? 'Resume step' : 'Pause step'}</button>
                <button onClick={() => { st.set({ panel: 'comments', focusNode: menu.node!.id }); setMenu(null); }}><MessagesSquare size={15} />Comment</button>
                <div className="sep" />
                <button className="danger" disabled={readOnly} onClick={() => { st.deleteNodes([menu.node!.id]); setMenu(null); }}><Trash2 size={15} />Delete<kbd>Del</kbd></button>
              </>
            ) : (
              <>
                <button disabled={readOnly} onClick={() => { st.set({ picker: { x: menu.x, y: menu.y, flowPos: { x: menu.flow.x - 140, y: menu.flow.y - 30 } } }); setMenu(null); }}><Plus size={15} />Add step here</button>
                <button disabled={readOnly} onClick={() => { st.addNote(menu.flow); setMenu(null); }}><StickyNote size={15} />Add note here<kbd>N</kbd></button>
                <button disabled={!st.clipboard || readOnly} onClick={() => { st.paste(menu.flow); setMenu(null); }}><ClipboardPaste size={15} />Paste<kbd>Ctrl V</kbd></button>
                <div className="sep" />
                <button onClick={() => { st.selectAll(); setMenu(null); }}><MousePointerClick size={15} />Select all<kbd>Ctrl A</kbd></button>
                <button disabled={readOnly} onClick={() => { st.layout(); setMenu(null); setTimeout(() => rf.fitView({ padding: 0.18, duration: 300, maxZoom: 1 }), 50); }}><LayoutGrid size={15} />Auto-arrange<kbd>Shift L</kbd></button>
                <button onClick={() => { rf.fitView({ padding: 0.18, duration: 300, maxZoom: 1 }); setMenu(null); }}><Maximize size={15} />Fit to screen<kbd>Shift 1</kbd></button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
