import { useState } from 'react';
import { Search, PanelLeftClose, Layers, ChevronDown, ChevronRight } from 'lucide-react';
import { CATEGORIES, NODE_DEFS } from '../lib/catalog';
import { useStore } from '../lib/store';
import { useReactFlow } from '@xyflow/react';

export function Palette({ readOnly: ro }: { readOnly: boolean }) {
  const locked = useStore(s => s.locked); const readOnly = ro || locked;
  const open = useStore(s => s.paletteOpen); const set = useStore(s => s.set); const addNode = useStore(s => s.addNode);
  const [q, setQ] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const rf = useReactFlow();
  if (!open) return (
    <aside className="palette closed" aria-label="Step library (collapsed)">
      <div className="palette-mini">
        <button className="btn icon ghost tip" data-tip="Open step library" aria-label="Open step library" onClick={() => set({ paletteOpen: true })} style={{ marginBottom: 6 }}><Layers size={18} /></button>
        {CATEGORIES.map(c => {
          const d = NODE_DEFS.find(n => n.category === c.id)!; const Icon = d.icon;
          return <button key={c.id} className="btn icon ghost tip" data-tip={c.label} aria-label={c.label} style={{ color: c.color }} onClick={() => set({ paletteOpen: true })}><Icon size={17} /></button>;
        })}
      </div>
    </aside>
  );
  const items = NODE_DEFS.filter(d => !q || (d.label + ' ' + (d.keywords || '')).toLowerCase().includes(q.toLowerCase()) || d.desc.toLowerCase().split(/[^a-z]+/).some(w => w.startsWith(q.toLowerCase())));
  const addAtCenter = (kind: string) => {
    if (readOnly) return;
    const el = document.querySelector('.canvas-wrap')!.getBoundingClientRect();
    const p = rf.screenToFlowPosition({ x: el.left + el.width / 2, y: el.top + el.height / 2 });
    addNode(kind, { pos: { x: p.x - 140, y: p.y - 60 } });
  };
  return (
    <aside className="palette" aria-label="Step library">
      <div className="palette-h">
        <div className="row"><b style={{ fontSize: 14 }}>Steps</b><span className="spacer" /><span className="tiny muted">{NODE_DEFS.length} available</span>
          <button className="btn icon sm ghost" aria-label="Collapse step library" title="Collapse" onClick={() => set({ paletteOpen: false })}><PanelLeftClose size={16} /></button></div>
        <div className="search"><Search size={15} /><input className="input" placeholder="Search steps…" value={q} onChange={e => setQ(e.target.value)} aria-label="Search steps" /></div>
        <div className="tiny muted">{locked ? 'Canvas is locked — unlock it to add steps' : 'Drag onto the canvas, or click to add'}</div>
      </div>
      <div className="palette-list">
        {CATEGORIES.map(c => {
          const list = items.filter(d => d.category === c.id); if (!list.length) return null;
          const isC = collapsed[c.id] && !q;
          return (
            <div className="pgroup" key={c.id}>
              <button className="pgroup-h" aria-expanded={!isC} onClick={() => setCollapsed(x => ({ ...x, [c.id]: !x[c.id] }))}>
                {isC ? <ChevronRight size={14} /> : <ChevronDown size={14} />}<span className="sw" style={{ background: c.color }} />{c.label}<span className="spacer" /><span className="faint">{list.length}</span>
              </button>
              {!isC && list.map(d => {
                const Icon = d.icon;
                return (
                  <button key={d.kind} className="pitem" draggable={!readOnly} disabled={readOnly}
                    onDragStart={e => { e.dataTransfer.setData('application/journey-node', d.kind); e.dataTransfer.effectAllowed = 'move'; }}
                    onClick={() => addAtCenter(d.kind)} title={d.desc} data-testid={`palette-${d.kind}`}>
                    <span className="pi" style={{ background: `color-mix(in srgb, ${c.color} 13%, var(--surface))`, color: c.color }}><Icon size={16} /></span>
                    <span><div className="pt">{d.label}</div><div className="pd">{d.desc}</div></span>
                  </button>
                );
              })}
            </div>
          );
        })}
        {!items.length && <div className="empty small">No steps match “{q}”</div>}
      </div>
    </aside>
  );
}
