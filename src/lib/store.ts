import { create } from 'zustand';
import { applyNodeChanges, applyEdgeChanges, type NodeChange, type EdgeChange, type Connection } from '@xyflow/react';
import type { Journey, JNode, JEdge, JourneySettings, JourneyStatus } from './types';
import { defOf, uid, sanitizeJourneyGraph } from './catalog';
import { seedWorkspace, blankJourney, journeyFromTemplate, TEMPLATES } from './templates';
import { autoLayout, descendants, nodeWidth } from './layout';
import type { SimStep } from './engine';

type Snap = { nodes: JNode[]; edges: JEdge[]; settings: JourneySettings };
export type Mode = 'build' | 'analytics' | 'test';
export type Panel = null | 'validation' | 'versions' | 'comments' | 'ai' | 'activity';
interface Toast { id: string; msg: string; kind: 'ok' | 'err' | 'info'; action?: { label: string; fn: () => void } }

interface S {
  journeys: Journey[];
  currentId: string | null;
  mode: Mode; panel: Panel;
  composerId: string | null; settingsOpen: boolean; settingsTab: string; publishOpen: boolean; cmdkOpen: boolean; shortcutsOpen: boolean; templatesOpen: boolean; shareOpen: boolean;
  theme: 'light' | 'dark'; minimap: boolean; snap: boolean; range: number; paletteOpen: boolean;
  simProfile: string; simSteps: SimStep[]; simIndex: number;
  past: Snap[]; future: Snap[]; lastPushKey: string; lastPushAt: number;
  clipboard: { nodes: JNode[]; edges: JEdge[] } | null;
  toasts: Toast[];
  picker: null | { x: number; y: number; source?: string; handle?: string; edgeId?: string; flowPos?: { x: number; y: number } };
  confirm: null | { title: string; body: string; ok: string; danger?: boolean; fn: () => void };
  focusNode: string | null;
  locked: boolean; hoverEdge: string | null; pointer: { x: number; y: number } | null; importOpen: boolean; smallDismissed: boolean;
  deleteSelection: () => void; unarchiveJourney: (id: string) => void; logEdit: (what: string) => void;
  // derived helpers
  cur: () => Journey | undefined;
  set: (p: Partial<S>) => void;
  toast: (msg: string, kind?: Toast['kind'], action?: Toast['action']) => void;
  openJourney: (id: string) => void; goHome: () => void;
  createJourney: (tid?: string, name?: string, j?: Journey) => string;
  duplicateJourney: (id: string) => void; deleteJourney: (id: string) => void; archiveJourney: (id: string) => void;
  patchJourney: (p: Partial<Journey>, history?: boolean) => void;
  patchSettings: (fn: (s: JourneySettings) => JourneySettings) => void;
  push: (key?: string) => void; undo: () => void; redo: () => void;
  onNodesChange: (c: NodeChange<JNode>[]) => void; onEdgesChange: (c: EdgeChange<JEdge>[]) => void; onConnect: (c: Connection) => void;
  addNode: (kind: string, opts?: { pos?: { x: number; y: number }; source?: string; handle?: string; edgeId?: string; config?: any; label?: string }) => string;
  addNote: (pos: { x: number; y: number }) => void;
  updateNode: (id: string, patch: Partial<JNode['data']>, key?: string) => void;
  updateConfig: (id: string, patch: Record<string, any>, key?: string) => void;
  deleteNodes: (ids: string[]) => void; duplicate: (ids: string[]) => void; copy: () => void; paste: (pos?: { x: number; y: number }) => void;
  select: (id: string | null) => void; selectAll: () => void;
  layout: () => void;
  setStatus: (s: JourneyStatus, what?: string) => void;
  saveVersion: (note: string) => void; restoreVersion: (vid: string) => void; publish: (opts: { note: string; start?: string }) => void;
  addComment: (text: string, nodeId?: string) => void; reply: (cid: string, text: string) => void; resolve: (cid: string) => void;
  log: (what: string) => void;
}

const KEY = 'journey-studio-v3';
/** Last pointer position on the canvas in flow coordinates (kept outside React state to avoid re-renders). */
export const pointerRef: { current: { x: number; y: number } | null } = { current: null };
let hoverT: any;
export const useHover = create<{ id: string | null; enter: (id: string) => void; leave: (id: string) => void }>((set, get) => ({
  id: null,
  enter: id => { clearTimeout(hoverT); if (get().id !== id) set({ id }); },
  leave: id => { clearTimeout(hoverT); hoverT = setTimeout(() => { if (get().id === id) set({ id: null }); }, 350); },
}));
function load(): { journeys: Journey[]; theme: 'light' | 'dark' } | null {
  try {
    const hot = (window as any).claude?.hot?.data;
    if (hot?.journeys?.length) return hot;
    const raw = localStorage.getItem(KEY); if (!raw) return null;
    const d = JSON.parse(raw); return d?.journeys?.length ? d : null;
  } catch { return null; }
}
function repair(d: { journeys: Journey[]; theme: 'light' | 'dark' } | null) {
  if (!d) return null;
  try {
    const journeys = d.journeys.filter(j => j && typeof j.id === 'string').map(j => {
      const g = sanitizeJourneyGraph(j.nodes, j.edges);
      return { ...j, nodes: g.nodes, edges: g.edges, versions: Array.isArray(j.versions) ? j.versions : [], comments: Array.isArray(j.comments) ? j.comments : [], activity: Array.isArray(j.activity) ? j.activity : [], tags: Array.isArray(j.tags) ? j.tags : [] } as Journey;
    });
    return journeys.length ? { ...d, journeys } : null;
  } catch { return null; }
}
const loaded = repair(load());
const prefersDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

const snapOf = (j: Journey): Snap => ({ nodes: j.nodes, edges: j.edges, settings: j.settings });
const clean = (nodes: JNode[]) => nodes.map(n => ({ ...n, selected: false }));

export const useStore = create<S>((set, get) => ({
  journeys: loaded?.journeys || seedWorkspace(),
  currentId: null,
  mode: 'build', panel: null,
  composerId: null, settingsOpen: false, settingsTab: 'goals', publishOpen: false, cmdkOpen: false, shortcutsOpen: false, templatesOpen: false, shareOpen: false,
  theme: loaded?.theme || (prefersDark ? 'dark' : 'light'), minimap: true, snap: true, range: 30, paletteOpen: typeof window === 'undefined' || window.innerWidth >= 860,
  simProfile: 'tp1', simSteps: [], simIndex: -1,
  past: [], future: [], lastPushKey: '', lastPushAt: 0,
  clipboard: null, toasts: [], picker: null, confirm: null, focusNode: null,
  locked: false, hoverEdge: null, pointer: null, importOpen: false, smallDismissed: false,

  cur: () => get().journeys.find(j => j.id === get().currentId),
  set: p => set(p as any),
  toast: (msg, kind = 'ok', action) => {
    const id = uid('t'); set(s => ({ toasts: [...s.toasts.filter(t => t.msg !== msg).slice(-1), { id, msg, kind, action }] }));
    setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), action ? 6000 : 3000);
  },
  openJourney: id => set({ currentId: id, mode: 'build', panel: null, past: [], future: [], simSteps: [], simIndex: -1, composerId: null, locked: false }),
  goHome: () => set({ currentId: null, composerId: null, settingsOpen: false, publishOpen: false, panel: null }),
  createJourney: (tid, name, j) => {
    const t = TEMPLATES.find(x => x.id === tid);
    const nj = j || (t ? journeyFromTemplate(t, name) : { ...blankJourney(), name: name || 'Untitled journey' });
    nj.status = 'draft'; nj.versions = []; nj.liveVersion = undefined; nj.comments = nj.comments || [];
    set(s => ({ journeys: [nj, ...s.journeys] }));
    get().openJourney(nj.id);
    return nj.id;
  },
  duplicateJourney: id => {
    const j = get().journeys.find(x => x.id === id); if (!j) return;
    const map = new Map<string, string>();
    const nodes = j.nodes.map(n => { const nid = uid('n'); map.set(n.id, nid); return { ...n, id: nid, selected: false }; });
    const edges = j.edges.map(e => ({ ...e, id: uid('e'), source: map.get(e.source)!, target: map.get(e.target)! }));
    nodes.forEach(n => { if (n.data.kind === 'jump' && n.data.config.target) n.data = { ...n.data, config: { ...n.data.config, target: map.get(n.data.config.target) } }; });
    const copy: Journey = { ...structuredClone(j), id: uid('j'), name: j.name + ' (copy)', status: 'draft', nodes, edges, versions: [], liveVersion: undefined, comments: [], approval: undefined, createdAt: Date.now(), updatedAt: Date.now(), activity: [{ at: Date.now(), who: 'You', what: `Duplicated from “${j.name}”` }] };
    set(s => ({ journeys: [copy, ...s.journeys] }));
    get().toast(`Duplicated “${j.name}”`);
  },
  deleteJourney: id => {
    const j = get().journeys.find(x => x.id === id); if (!j) return;
    const idx = get().journeys.indexOf(j);
    set(s => ({ journeys: s.journeys.filter(x => x.id !== id) }));
    get().toast(`Deleted “${j.name}”`, 'info', { label: 'Undo', fn: () => set(s => { const a = [...s.journeys]; a.splice(idx, 0, j); return { journeys: a }; }) });
  },
  archiveJourney: id => {
    const j = get().journeys.find(x => x.id === id); if (!j) return;
    const prev = j.status;
    const doIt = () => {
      set(s => ({ journeys: s.journeys.map(x => (x.id === id ? { ...x, status: 'archived' as const, archivedFrom: prev, activity: [{ at: Date.now(), who: 'You', what: 'Archived the journey' }, ...x.activity] } as Journey : x)) }));
      get().toast(`Archived “${j.name}”`, 'info', { label: 'Undo', fn: () => set(s => ({ journeys: s.journeys.map(x => (x.id === id ? { ...x, status: prev } : x)) })) });
    };
    if (['live', 'paused', 'scheduled'].includes(prev)) set({ confirm: { title: `Archive “${j.name}”?`, body: 'This journey is running. Archiving stops new entries and exits every traveler currently inside. You can unarchive it later as a stopped journey.', ok: 'Archive journey', danger: true, fn: doIt } });
    else doIt();
  },
  unarchiveJourney: id => {
    set(s => ({ journeys: s.journeys.map(x => { if (x.id !== id) return x; const from = (x as any).archivedFrom as Journey['status'] | undefined; const status = !from || ['live', 'paused', 'scheduled'].includes(from) ? (from ? 'stopped' : 'draft') : from; return { ...x, status, activity: [{ at: Date.now(), who: 'You', what: 'Unarchived the journey' }, ...x.activity] } as Journey; }) }));
    get().toast('Journey restored from archive');
  },
  logEdit: what => {
    const j = get().cur(); if (!j) return;
    const last = j.activity[0];
    if (last && last.who === 'You' && last.what === what && Date.now() - last.at < 120000) return;
    get().log(what);
  },

  patchJourney: (p, history = false) => {
    const j = get().cur(); if (!j) return;
    if (history) get().push();
    const liveish = ['live', 'paused', 'scheduled'].includes(j.status);
    const structural = 'nodes' in p || 'edges' in p || 'settings' in p;
    const resetApproval = structural && !('approval' in p) && j.approval && j.approval.state !== 'pending' ? { approval: undefined } : structural && !('approval' in p) && j.approval?.state === 'pending' ? { approval: undefined, status: (j.status === 'in_review' ? 'draft' : j.status) as Journey['status'] } : {};
    if ((resetApproval as any).approval === undefined && j.approval && structural && !('approval' in p)) setTimeout(() => get().toast('Edited after review — approval will be requested again', 'info'), 0);
    set(s => ({ journeys: s.journeys.map(x => (x.id === j.id ? { ...x, ...p, ...resetApproval, updatedAt: Date.now(), hasDraftChanges: x.hasDraftChanges || (liveish && structural) } : x)) }));
  },
  patchSettings: fn => { const j = get().cur(); if (!j) return; get().push('settings'); get().patchJourney({ settings: fn(structuredClone(j.settings)) }); },

  push: key => {
    const j = get().cur(); if (!j) return;
    const now = Date.now();
    if (key && key === get().lastPushKey && now - get().lastPushAt < 1200) { set({ lastPushAt: now }); return; }
    set(s => ({ past: [...s.past.slice(-79), snapOf(j)], future: [], lastPushKey: key || '', lastPushAt: now }));
  },
  undo: () => {
    const j = get().cur(); const { past } = get(); if (!j || !past.length) return;
    const prev = past[past.length - 1];
    set(s => ({ past: s.past.slice(0, -1), future: [snapOf(j), ...s.future], lastPushKey: '' }));
    get().patchJourney({ nodes: prev.nodes, edges: prev.edges, settings: prev.settings });
  },
  redo: () => {
    const j = get().cur(); const { future } = get(); if (!j || !future.length) return;
    const nxt = future[0];
    set(s => ({ future: s.future.slice(1), past: [...s.past, snapOf(j)], lastPushKey: '' }));
    get().patchJourney({ nodes: nxt.nodes, edges: nxt.edges, settings: nxt.settings });
  },

  onNodesChange: changes => {
    const j = get().cur(); if (!j) return;
    const meaningful = changes.some(c => c.type === 'remove' || c.type === 'add' || (c.type === 'position' && c.dragging === false) || (c.type === 'dimensions' && (c as any).resizing));
    const removes = changes.filter(c => c.type === 'remove').map(c => (c as any).id);
    if (removes.length) { get().deleteNodes(removes); changes = changes.filter(c => c.type !== 'remove'); if (!changes.length) return; }
    if (changes.some(c => c.type === 'position' && c.dragging === true) && get().lastPushKey !== 'drag') get().push('drag');
    const nodes = applyNodeChanges(changes, j.nodes);
    const onlyUi = !meaningful && changes.every(c => c.type === 'select' || c.type === 'dimensions' || (c.type === 'position' && c.dragging));
    set(s => ({ journeys: s.journeys.map(x => (x.id === j.id ? { ...x, nodes, ...(onlyUi ? {} : { updatedAt: Date.now(), hasDraftChanges: x.hasDraftChanges || ['live', 'paused', 'scheduled'].includes(x.status) }) } : x)) }));
    if (changes.some(c => c.type === 'position' && c.dragging === false)) set({ lastPushKey: '' });
  },
  deleteSelection: () => {
    const j = get().cur(); if (!j) return;
    const nodeIds = j.nodes.filter(n => n.selected).map(n => n.id);
    if (nodeIds.length) { get().deleteNodes(nodeIds); return; }
    const edgeIds = new Set(j.edges.filter(e => e.selected).map(e => e.id));
    if (!edgeIds.size) return;
    get().push();
    get().patchJourney({ edges: j.edges.filter(e => !edgeIds.has(e.id)) });
    get().toast(`Removed ${edgeIds.size} connection${edgeIds.size > 1 ? 's' : ''}`, 'info', { label: 'Undo', fn: () => get().undo() });
  },
  onEdgesChange: changes => {
    const j = get().cur(); if (!j) return;
    if (changes.some(c => c.type === 'remove')) get().push();
    const edges = applyEdgeChanges(changes, j.edges);
    const onlyUi = changes.every(c => c.type === 'select');
    set(s => ({ journeys: s.journeys.map(x => (x.id === j.id ? { ...x, edges, ...(onlyUi ? {} : { updatedAt: Date.now() }) } : x)) }));
  },
  onConnect: c => {
    const j = get().cur(); if (!j || !c.source || !c.target || c.source === c.target) return;
    const tgt = j.nodes.find(n => n.id === c.target);
    if (tgt && defOf(tgt.data.kind)?.isEntry) { get().toast('Entry triggers can’t receive connections', 'err'); return; }
    get().push();
    const handle = c.sourceHandle || 'next';
    const edges = j.edges.filter(e => !(e.source === c.source && (e.sourceHandle || 'next') === handle));
    edges.push({ id: uid('e'), source: c.source, sourceHandle: handle, target: c.target, targetHandle: c.targetHandle, type: 'journey' });
    get().patchJourney({ edges });
  },

  addNode: (kind, o = {}) => {
    const j = get().cur(); if (!j) return '';
    const d = defOf(kind); if (!d) return '';
    get().push();
    const id = uid('n');
    let pos = o.pos || { x: 0, y: 0 };
    let nodes: JNode[] = j.nodes.map(n => ({ ...n, selected: false }));
    let edges = [...j.edges];
    const node: JNode = { id, type: 'journey', position: pos, selected: true, data: { kind, label: o.label || d.label, config: { ...d.defaults(), ...(o.config || {}) } } };
    const w = nodeWidth(node);
    if (o.edgeId) {
      const e = edges.find(x => x.id === o.edgeId);
      if (e) {
        const s = nodes.find(n => n.id === e.source)!; const t = nodes.find(n => n.id === e.target)!;
        const sh = (s.measured?.height as number) || 130;
        pos = { x: t.position.x + (nodeWidth(t) - w) / 2, y: s.position.y + sh + 90 };
        const down = descendants(e.target, edges); down.add(e.target);
        const dy = 230;
        nodes = nodes.map(n => (down.has(n.id) ? { ...n, position: { x: n.position.x, y: n.position.y + dy } } : n));
        edges = edges.filter(x => x.id !== e.id);
        edges.push({ id: uid('e'), source: e.source, sourceHandle: e.sourceHandle, target: id, type: 'journey' });
        const outs = d.outputs(node.data.config);
        if (outs.length && !d.isEntry) edges.push({ id: uid('e'), source: id, sourceHandle: outs[0].id, target: e.target, type: 'journey' });
      }
    } else if (o.source) {
      const s = nodes.find(n => n.id === o.source)!;
      const sd = defOf(s.data.kind)!; const outs = sd.outputs(s.data.config);
      const idx = Math.max(0, outs.findIndex(x => x.id === o.handle));
      const sw = nodeWidth(s); const sh = (s.measured?.height as number) || 130;
      const hx = s.position.x + (sw / outs.length) * (idx + 0.5);
      pos = { x: hx - w / 2 + (outs.length > 1 ? (idx - (outs.length - 1) / 2) * 60 : 0), y: s.position.y + sh + 100 };
      // avoid overlap
      for (let k = 0; k < 8 && nodes.some(n => Math.abs(n.position.x - pos.x) < w && Math.abs(n.position.y - pos.y) < 120); k++) pos = { ...pos, x: pos.x + (idx >= outs.length / 2 ? 1 : -1) * (w + 40) };
      edges = edges.filter(e => !(e.source === o.source && (e.sourceHandle || 'next') === (o.handle || 'next')));
      edges.push({ id: uid('e'), source: o.source, sourceHandle: o.handle || 'next', target: id, type: 'journey' });
    }
    if (!o.edgeId && !o.source) {
      for (let k = 0; k < 24 && nodes.some(n => n.type === 'journey' && Math.abs(n.position.x - pos.x) < w + 20 && Math.abs(n.position.y - pos.y) < 150); k++) pos = { x: pos.x + (k % 2 ? -(w + 60) * Math.ceil((k + 1) / 2) : (w + 60) * Math.ceil((k + 1) / 2)), y: pos.y + (k > 6 ? 170 : 0) };
    }
    node.position = pos;
    nodes.push(node);
    get().patchJourney({ nodes, edges });
    get().logEdit(`Added step “${node.data.label}”`);
    set({ focusNode: id });
    return id;
  },
  addNote: pos => {
    const j = get().cur(); if (!j) return; get().push();
    get().patchJourney({ nodes: [...clean(j.nodes), { id: uid('note'), type: 'note', position: pos, selected: true, style: { width: 230 }, data: { kind: 'note', label: 'Note', config: { text: '', color: 'yellow' } } }] });
  },
  updateNode: (id, patch, key) => {
    const j = get().cur(); if (!j) return; get().push(key || `node:${id}:${Object.keys(patch).join()}`);
    get().patchJourney({ nodes: j.nodes.map(n => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)) });
    const n = j.nodes.find(x => x.id === id);
    if (n && n.type === 'journey') get().logEdit('disabled' in patch ? `${patch.disabled ? 'Paused' : 'Resumed'} step “${n.data.label}”` : `Edited step “${patch.label ?? n.data.label}”`);
  },
  updateConfig: (id, patch, key) => {
    const j = get().cur(); if (!j) return; get().push(key || `cfg:${id}:${Object.keys(patch).join()}`);
    let edges = j.edges;
    const nodes = j.nodes.map(n => {
      if (n.id !== id) return n;
      const config = { ...n.data.config, ...patch };
      // prune edges from outputs that no longer exist
      const d = defOf(n.data.kind);
      if (d) { const ids = new Set(d.outputs(config).map(o => o.id)); edges = edges.filter(e => e.source !== id || ids.has(e.sourceHandle || 'next')); }
      return { ...n, data: { ...n.data, config } };
    });
    const nn = j.nodes.find(x => x.id === id);
    if (nn && nn.type === 'journey') get().logEdit(`Edited step “${nn.data.label}”`);
    get().patchJourney({ nodes, edges });
  },
  deleteNodes: ids => {
    const j = get().cur(); if (!j || !ids.length) return;
    get().push();
    const set_ = new Set(ids);
    // heal single-in/single-out chains
    let edges = j.edges.filter(e => !set_.has(e.source) && !set_.has(e.target));
    if (ids.length === 1) {
      const ins = j.edges.filter(e => e.target === ids[0]); const outs = j.edges.filter(e => e.source === ids[0]);
      if (ins.length === 1 && outs.length === 1 && ins[0].source !== outs[0].target) edges.push({ id: uid('e'), source: ins[0].source, sourceHandle: ins[0].sourceHandle, target: outs[0].target, type: 'journey' });
    }
    get().patchJourney({ nodes: j.nodes.filter(n => !set_.has(n.id)), edges });
    get().toast(`Deleted ${ids.length} step${ids.length > 1 ? 's' : ''}`, 'info', { label: 'Undo', fn: () => get().undo() });
    get().logEdit(`Deleted ${ids.length === 1 ? `step “${j.nodes.find(n => n.id === ids[0])?.data.label}”` : `${ids.length} steps`}`);
  },
  duplicate: ids => {
    const j = get().cur(); if (!j || !ids.length) return; get().push();
    const map = new Map<string, string>();
    const copies = j.nodes.filter(n => ids.includes(n.id)).map(n => { const nid = uid('n'); map.set(n.id, nid); return { ...structuredClone({ ...n, measured: undefined }), id: nid, selected: true, position: { x: n.position.x + 48, y: n.position.y + 48 }, data: { ...structuredClone(n.data), label: n.data.label + ' (copy)' } }; });
    const ce = j.edges.filter(e => map.has(e.source) && map.has(e.target)).map(e => ({ ...e, id: uid('e'), source: map.get(e.source)!, target: map.get(e.target)!, selected: false }));
    copies.forEach(n => { if (n.data.kind === 'jump' && map.has(n.data.config.target)) n.data.config.target = map.get(n.data.config.target); });
    get().patchJourney({ nodes: [...clean(j.nodes), ...copies], edges: [...j.edges, ...ce] });
  },
  copy: () => {
    const j = get().cur(); if (!j) return;
    const sel = j.nodes.filter(n => n.selected); if (!sel.length) return;
    const ids = new Set(sel.map(n => n.id));
    set({ clipboard: { nodes: structuredClone(sel.map(n => ({ ...n, measured: undefined }))), edges: j.edges.filter(e => ids.has(e.source) && ids.has(e.target)) } });
    get().toast(`Copied ${sel.length} step${sel.length > 1 ? 's' : ''}`, 'info');
  },
  paste: pos => {
    const j = get().cur(); const cb = get().clipboard; if (!j || !cb) return; get().push();
    const minX = Math.min(...cb.nodes.map(n => n.position.x)); const minY = Math.min(...cb.nodes.map(n => n.position.y));
    const at = pos || pointerRef.current;
    const off = at ? { x: at.x - minX, y: at.y - minY } : { x: 60, y: 60 };
    const map = new Map<string, string>();
    const nodes = cb.nodes.map(n => { const id = uid('n'); map.set(n.id, id); return { ...structuredClone(n), id, selected: true, position: { x: n.position.x + off.x, y: n.position.y + off.y } }; });
    const edges = cb.edges.map(e => ({ ...e, id: uid('e'), source: map.get(e.source)!, target: map.get(e.target)!, selected: false }));
    nodes.forEach(n => { if (n.data.kind === 'jump' && map.has(n.data.config.target)) n.data = { ...n.data, config: { ...n.data.config, target: map.get(n.data.config.target) } }; });
    get().patchJourney({ nodes: [...clean(j.nodes), ...nodes], edges: [...j.edges, ...edges] });
    get().logEdit(`Pasted ${nodes.length} step${nodes.length > 1 ? 's' : ''}`);
  },
  select: id => { const j = get().cur(); if (!j) return; set(s => ({ journeys: s.journeys.map(x => (x.id === j.id ? { ...x, nodes: x.nodes.map(n => ({ ...n, selected: n.id === id })) } : x)) })); },
  selectAll: () => { const j = get().cur(); if (!j) return; set(s => ({ journeys: s.journeys.map(x => (x.id === j.id ? { ...x, nodes: x.nodes.map(n => ({ ...n, selected: true })) } : x)) })); },
  layout: () => { const j = get().cur(); if (!j) return; get().push(); get().patchJourney({ nodes: autoLayout(j.nodes, j.edges) }); },

  log: what => { const j = get().cur(); if (!j) return; set(s => ({ journeys: s.journeys.map(x => (x.id === j.id ? { ...x, activity: [{ at: Date.now(), who: 'You', what }, ...x.activity].slice(0, 60) } : x)) })); },
  setStatus: (status, what) => { get().patchJourney({ status }); get().log(what || `Status changed to ${status}`); },
  saveVersion: note => {
    const j = get().cur(); if (!j) return;
    const number = (j.versions[j.versions.length - 1]?.number || 0) + 1;
    get().patchJourney({ versions: [...j.versions, { id: uid('v'), number, note: note || `Saved version ${number}`, at: Date.now(), author: 'You', status: 'saved', snapshot: structuredClone({ nodes: clean(j.nodes), edges: j.edges, settings: j.settings }) }] });
    get().log(`Saved version ${number}`); get().toast(`Version ${number} saved`);
  },
  restoreVersion: vid => {
    const j = get().cur(); const v = j?.versions.find(x => x.id === vid); if (!j || !v) return;
    get().push(); get().patchJourney({ nodes: structuredClone(v.snapshot.nodes), edges: structuredClone(v.snapshot.edges), settings: structuredClone(v.snapshot.settings) });
    get().log(`Restored version ${v.number} into the draft`); get().toast(`Version ${v.number} restored to draft`, 'info', { label: 'Undo', fn: () => get().undo() });
  },
  publish: ({ note, start }) => {
    const j = get().cur(); if (!j) return;
    const number = (j.versions[j.versions.length - 1]?.number || 0) + 1;
    const scheduled = !!start;
    get().patchJourney({
      status: scheduled ? 'scheduled' : 'live', liveVersion: number, hasDraftChanges: false, approval: undefined,
      settings: { ...j.settings, schedule: { ...j.settings.schedule, start: start || j.settings.schedule.start, startMode: scheduled ? 'scheduled' : 'now' } },
      versions: [...j.versions, { id: uid('v'), number, note: note || `Published version ${number}`, at: Date.now(), author: 'You', status: 'published', snapshot: structuredClone({ nodes: clean(j.nodes), edges: j.edges, settings: j.settings }) }],
    });
    set(s => ({ journeys: s.journeys.map(x => (x.id === j.id ? { ...x, hasDraftChanges: false } : x)) }));
    get().log(scheduled ? `Scheduled version ${number} for ${start?.replace('T', ' ')}` : `Published version ${number}`);
    get().toast(scheduled ? `Version ${number} scheduled` : `Version ${number} is live`);
  },
  addComment: (text, nodeId) => { const j = get().cur(); if (!j) return; get().patchJourney({ comments: [...j.comments, { id: uid('c'), nodeId, author: 'You', text, at: Date.now(), replies: [] }] }); },
  reply: (cid, text) => { const j = get().cur(); if (!j) return; get().patchJourney({ comments: j.comments.map(c => (c.id === cid ? { ...c, replies: [...(c.replies || []), { author: 'You', text, at: Date.now() }] } : c)) }); },
  resolve: cid => { const j = get().cur(); if (!j) return; get().patchJourney({ comments: j.comments.map(c => (c.id === cid ? { ...c, resolved: !c.resolved } : c)) }); },
}));

// persistence
let saveT: any;
useStore.subscribe(s => {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const data = { journeys: s.journeys.map(j => ({ ...j, nodes: j.nodes.map(n => ({ ...n, selected: false })) })), theme: s.theme };
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage unavailable */ }
  }, 400);
});
try { (window as any).claude?.hot?.snapshot?.(() => { const s = useStore.getState(); return { journeys: s.journeys, theme: s.theme }; }); } catch { /* not in claude */ }
