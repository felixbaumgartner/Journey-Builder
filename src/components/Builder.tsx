import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import {
  ArrowLeft, Undo2, Redo2, ShieldCheck, MessagesSquare, History, Sparkles, Settings, Rocket, Share2, MoreHorizontal, Pause, Play, Square, CopyPlus, FolderOpen,
  Activity, PencilRuler, FileJson, FlaskConical, BarChart3, Command, Keyboard, Moon, Sun, Cloud, AlertCircle,
} from 'lucide-react';
import { useStore } from '../lib/store';
import { defOf } from '../lib/catalog';
import { validateJourney, computeStats, hasUnpublished } from '../lib/engine';
import type { Issue, JNode } from '../lib/types';
import { TEAM } from '../lib/data';
import { Canvas, NodePicker, type Ctx } from './Canvas';
import { Palette } from './Palette';
import { Inspector } from './Inspector';
import { Composer } from './Composer';
import { ValidationPanel, SimulatorPanel, AnalyticsPanel, VersionsPanel, CommentsPanel, AIPanel, ActivityPanel } from './Panels';
import { SettingsDrawer, PublishDialog, ShareDialog, ImportDialog } from './Dialogs';
import { StatusPill, MenuButton, Seg, timeAgo } from './ui';

function useDataKey(nodes: JNode[], extra: any[]) {
  const ref = useRef<{ datas: any[]; ids: string; extra: any[]; n: number }>({ datas: [], ids: '', extra: [], n: 0 });
  const ids = nodes.map(n => n.id).join();
  const datas = nodes.map(n => n.data);
  const r = ref.current;
  if (ids !== r.ids || datas.some((d, i) => d !== r.datas[i]) || extra.some((x, i) => x !== r.extra[i])) { r.n++; r.ids = ids; r.datas = datas; r.extra = extra; }
  return r.n;
}

function Keys() {
  const st = useStore(); const rf = useReactFlow();
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable;
      const S = useStore.getState();
      const mod = e.metaKey || e.ctrlKey; const key = e.key.toLowerCase();
      if (S.publishOpen || S.cmdkOpen || S.templatesOpen || S.shortcutsOpen || S.shareOpen || S.confirm || S.importOpen || S.settingsOpen) return;
      if (S.composerId) {
        if (!typing && mod && key === 'z' && !e.shiftKey) { e.preventDefault(); S.undo(); }
        else if (!typing && mod && ((key === 'z' && e.shiftKey) || key === 'y')) { e.preventDefault(); S.redo(); }
        return;
      }
      if (mod && key === 'k') { e.preventDefault(); S.set({ cmdkOpen: true }); return; }
      if (typing) return;
      const build = S.mode === 'build' && !S.locked;
      if ((key === 'delete' || key === 'backspace') && build) { e.preventDefault(); S.deleteSelection(); return; }
      if (mod && key === 'z' && !e.shiftKey && build) { e.preventDefault(); S.undo(); }
      else if (mod && ((key === 'z' && e.shiftKey) || key === 'y') && build) { e.preventDefault(); S.redo(); }
      else if (mod && key === 'c') { S.copy(); }
      else if (mod && (key === 'z' || key === 'y') && !build) { /* undo/redo disabled while locked or read-only */ }
      else if (mod && key === 'v' && build) { S.paste(); }
      else if (mod && key === 'd' && build) { e.preventDefault(); const sel = S.cur()?.nodes.filter(n => n.selected).map(n => n.id) || []; S.duplicate(sel); }
      else if (mod && key === 'a') { e.preventDefault(); S.selectAll(); }
      else if (S.locked && (key === 'n' || (e.shiftKey && key === 'l'))) { S.toast('Canvas is locked — unlock it to edit', 'info'); }
      else if (mod && key === 's') { e.preventDefault(); S.saveVersion(''); }
      else if (e.shiftKey && key === 'l' && build) { S.layout(); setTimeout(() => rf.fitView({ padding: 0.18, duration: 300, maxZoom: 1 }), 50); }
      else if (e.shiftKey && (e.code === 'Digit1' || key === '!')) { rf.fitView({ padding: 0.18, duration: 300, maxZoom: 1 }); }
      else if (key === 'n' && !mod && build) { const r = document.querySelector('.canvas-wrap')!.getBoundingClientRect(); S.addNote(rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 })); }
      else if (key === '?') S.set({ shortcutsOpen: true });
      else if (!mod && !e.shiftKey && key === '1') S.set({ mode: 'build' });
      else if (!mod && !e.shiftKey && key === '2') S.set({ mode: 'test' });
      else if (!mod && !e.shiftKey && key === '3') S.set({ mode: 'analytics' });
      else if (key === 'escape') { if (S.picker) S.set({ picker: null }); else if (S.settingsOpen) S.set({ settingsOpen: false }); else if (S.panel) S.set({ panel: null }); else S.select(null); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [rf]);
  return null;
}

function TopBar({ issues, dirty }: { issues: Issue[]; dirty: boolean }) {
  const st = useStore(); const j = st.cur()!;
  const errs = issues.filter(i => i.level === 'error').length;
  // An empty journey has nothing wrong with it yet: say so plainly instead of opening with an error count.
  const empty = j.nodes.length === 0;
  const checkLabel = empty ? 'No steps yet' : errs ? `${errs} error${errs > 1 ? 's' : ''}` : issues.length ? `${issues.length} warning${issues.length > 1 ? 's' : ''}` : 'Ready';
  const openComments = j.comments.filter(c => !c.resolved).length;
  const live = ['live', 'paused', 'scheduled'].includes(j.status);
  return (
    <header className="topbar">
      <button className="btn icon ghost tip tip-b" data-tip="All journeys" aria-label="Back to all journeys" onClick={st.goHome}><ArrowLeft size={18} /></button>
      <div className="crumb">
        <input className="name-input" value={j.name} aria-label="Journey name" onChange={e => st.patchJourney({ name: e.target.value })} />
        <span className="hide-xs"><StatusPill s={j.status} /></span>
        <span className="saved hide-md" title="Changes are saved automatically"><Cloud size={13} />Saved {timeAgo(j.updatedAt)}</span>
      </div>
      <span className="spacer" />
      <Seg value={st.mode} onChange={v => st.set({ mode: v, simSteps: v === 'test' ? st.simSteps : [], simIndex: v === 'test' ? st.simIndex : -1 })} label="Mode" options={[
        { v: 'build', a: 'Build mode (1)', l: <span className="hide-lg">Build</span>, icon: <PencilRuler size={14} /> },
        { v: 'test', a: 'Test mode (2)', l: <span className="hide-lg">Test</span>, icon: <FlaskConical size={14} /> },
        { v: 'analytics', a: 'Performance mode (3)', l: <span className="hide-lg">Performance</span>, icon: <BarChart3 size={14} /> },
      ]} />
      <span className="spacer" />
      <div className="row" style={{ gap: 2 }}>
        <button className="btn icon ghost tip tip-b hide-xs" data-tip="Undo (Ctrl+Z)" aria-label="Undo" disabled={!st.past.length} onClick={st.undo}><Undo2 size={17} /></button>
        <button className="btn icon ghost tip tip-b hide-xs" data-tip="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!st.future.length} onClick={st.redo}><Redo2 size={17} /></button>
        <span className="vsep hide-sm" />
        <button className={'btn ghost sm tip tip-b' + (st.panel === 'validation' ? ' active' : '')} data-tip="Journey checks" data-errors={empty ? 0 : errs} aria-label={`${checkLabel} — journey checks`} onClick={() => st.set({ panel: st.panel === 'validation' ? null : 'validation' })} style={{ color: empty ? 'var(--ink-2)' : errs ? 'var(--err-ink)' : issues.length ? 'var(--warn-ink)' : 'var(--ok-ink)' }}>
          {errs && !empty ? <AlertCircle size={16} /> : <ShieldCheck size={16} />}<span className="hide-sm">{checkLabel}</span>
        </button>
        <button className={'btn icon ghost tip tip-b' + (st.panel === 'comments' ? ' active' : '')} data-tip="Comments" aria-label={openComments ? `${openComments} open comments` : 'Comments'} onClick={() => st.set({ panel: st.panel === 'comments' ? null : 'comments', focusNode: null })} style={{ position: 'relative' }}>
          <MessagesSquare size={17} />{openComments > 0 && <span className="jn-badge c" style={{ position: 'absolute', top: -2, right: -4, height: 16, minWidth: 16, fontSize: 10 }}>{openComments}</span>}
        </button>
        <button className={'btn icon ghost tip tip-b hide-sm' + (st.panel === 'versions' ? ' active' : '')} data-tip="Version history" aria-label="Version history" onClick={() => st.set({ panel: st.panel === 'versions' ? null : 'versions' })}><History size={17} /></button>
        <button className={'btn icon ghost tip tip-b hide-xs' + (st.panel === 'ai' ? ' active' : '')} data-tip="AI assistant" aria-label="AI assistant" onClick={() => st.set({ panel: st.panel === 'ai' ? null : 'ai' })} style={{ color: '#7048e8' }}><Sparkles size={17} /></button>
        <MenuButton className="btn icon ghost" icon={<MoreHorizontal size={18} />} title="More actions" align="right" width={240}>
          {close => <>
            {j.status === 'live' && <button onClick={() => { st.setStatus('paused', 'Paused the journey'); st.toast('Journey paused — travelers hold at their current step'); close(); }}><Pause size={15} />Pause journey</button>}
            {j.status === 'paused' && <button onClick={() => { st.setStatus('live', 'Resumed the journey'); st.toast('Journey resumed'); close(); }}><Play size={15} />Resume journey</button>}
            {live && <button className="danger" onClick={() => { close(); st.set({ confirm: { title: 'Stop this journey?', body: 'No new travelers will enter and everyone currently inside will exit. Travelers who exit cannot be put back; you can republish the journey later as a new version.', ok: 'Stop journey', danger: true, fn: () => { st.setStatus('stopped', 'Stopped the journey'); st.toast('Journey stopped'); } } }); }}><Square size={15} />Stop journey</button>}
            {live && <div className="sep" />}
            <button onClick={() => { st.set({ settingsOpen: true }); close(); }}><Settings size={15} />Journey settings</button>
            <button onClick={() => { st.set({ panel: 'ai' }); close(); }}><Sparkles size={15} />AI assistant</button>
            <button onClick={() => { st.set({ shareOpen: true }); close(); }}><Share2 size={15} />Share</button>
            <button onClick={() => { st.set({ panel: 'activity' }); close(); }}><Activity size={15} />Activity log</button>
            <button onClick={() => { st.set({ panel: 'versions' }); close(); }}><History size={15} />Version history</button>
            <button onClick={() => { st.duplicateJourney(j.id); close(); }}><CopyPlus size={15} />Duplicate journey</button>
            <button onClick={() => { const data = JSON.stringify({ format: 'journey-studio/v1', name: j.name, description: j.description, nodes: j.nodes.map(n => ({ ...n, selected: false, measured: undefined })), edges: j.edges, settings: j.settings }, null, 2); navigator.clipboard?.writeText(data).then(() => st.toast('Journey JSON copied — paste it into Import in any workspace'), () => st.toast('Clipboard blocked by browser', 'err')); close(); }}><FileJson size={15} />Copy as JSON</button>
            <button onClick={() => { st.set({ importOpen: true } as any); close(); }}><FileJson size={15} />Import JSON…</button>
            <button onClick={() => { st.set({ cmdkOpen: true }); close(); }}><Command size={15} />Command palette<kbd>Ctrl K</kbd></button>
            <button onClick={() => { st.set({ shortcutsOpen: true }); close(); }}><Keyboard size={15} />Keyboard shortcuts<kbd>?</kbd></button>
            <button onClick={() => { st.set({ theme: st.theme === 'dark' ? 'light' : 'dark' }); close(); }}>{st.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}{st.theme === 'dark' ? 'Light theme' : 'Dark theme'}</button>
            <div className="sep" />
            {j.status === 'archived' ? <button onClick={() => { st.unarchiveJourney(j.id); close(); }}><FolderOpen size={15} />Unarchive</button>
              : <button onClick={() => { close(); st.archiveJourney(j.id); }}><FolderOpen size={15} />Archive</button>}
          </>}
        </MenuButton>
        <span className="vsep hide-md" />
        <div className="avatars hide-md" style={{ margin: '0 4px' }} title="Collaborators">{TEAM.slice(0, 3).map(t => <span className="avatar" key={t.id} style={{ background: t.color }} title={t.name}>{t.initials}</span>)}</div>
        <button className="btn icon ghost tip tip-b hide-md" data-tip="Share" aria-label="Share" onClick={() => st.set({ shareOpen: true })}><Share2 size={17} /></button>
        <button className="btn icon ghost tip tip-b hide-xs" data-tip="Journey settings" aria-label="Journey settings" onClick={() => st.set({ settingsOpen: true })}><Settings size={17} /></button>
        <button className="btn primary" onClick={() => st.set({ publishOpen: true })} disabled={(live && !dirty) || j.status === 'archived'} title={live && !dirty ? 'No unpublished changes' : ''} aria-label={live ? 'Publish changes' : j.status === 'in_review' ? 'Review & publish' : j.status === 'stopped' ? 'Republish' : 'Publish'}>
          <Rocket size={15} /><span className="hide-sm">{live ? 'Publish changes' : j.status === 'in_review' ? 'Review & publish' : j.status === 'stopped' ? 'Republish' : 'Publish'}</span>
        </button>
      </div>
    </header>
  );
}

function Inner() {
  const st = useStore(); const j = st.cur()!;
  const liveKey = useDataKey(j.nodes, [j.edges, j.settings]);
  const deferredKey = useDeferredValue(liveKey);
  // Validation, reach estimates and analytics recompute in a deferred render, so typing and dragging stay responsive on large journeys.
  const key = deferredKey;
  const issues = useMemo(() => validateJourney(j), [key]);
  const issuesBy = useMemo(() => { const m: Record<string, Issue[]> = {}; issues.forEach(i => { if (i.nodeId) (m[i.nodeId] ||= []).push(i); }); return m; }, [issues]);
  // Reach estimates come from the same traveler log as Performance mode, so the two always agree. The log is rebuilt
  // after a pause in editing rather than on every keystroke (measured: see docs/findings.md).
  const reach = (jj: typeof j) => { const o: Record<string, number> = {}; Object.entries(computeStats(jj, 30).byNode).forEach(([k, v]) => (o[k] = v.entered)); return o; };
  const [est, setEst] = useState<Record<string, number>>(() => reach(j));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => setEst(reach(useStore.getState().cur() || j)), 350);
    return () => clearTimeout(t);
  }, [key]);
  const stats = useMemo(() => (st.mode === 'analytics' ? computeStats(j, st.range) : null), [key, st.mode, st.range]);
  const connected = useMemo(() => new Set(j.edges.map(e => `${e.source}:${e.sourceHandle || 'next'}`)), [j.edges]);
  const comments = useMemo(() => { const m: Record<string, number> = {}; j.comments.forEach(c => { if (c.nodeId && !c.resolved) m[c.nodeId] = (m[c.nodeId] || 0) + 1; }); return m; }, [j.comments]);
  const sim = useMemo(() => {
    if (st.mode !== 'test' || !st.simSteps.length) return undefined;
    const upto = st.simSteps.slice(0, st.simIndex + 1);
    const visited = new Set(upto.map(s => s.nodeId)); const edges = new Set<string>();
    for (let i = 1; i < upto.length; i++) { const e = j.edges.find(x => x.source === upto[i - 1].nodeId && x.target === upto[i].nodeId); if (e) edges.add(e.id); }
    return { active: st.simSteps[st.simIndex]?.nodeId, visited, edges };
  }, [st.simSteps, st.simIndex, st.mode, j.edges]);
  const maxFlow = stats ? Math.max(1, ...Object.values(stats.edgeFlow)) : 1;
  const dirty = useMemo(() => hasUnpublished(j), [key, j.status, j.versions, j.liveVersion]);
  const ctx: Ctx = useMemo(() => ({ mode: st.mode, issues: issuesBy, stats: stats?.byNode, edgeFlow: stats?.edgeFlow, maxFlow, est, sim, comments, connected, readOnly: st.mode !== 'build' }), [st.mode, issuesBy, stats, est, sim, comments, connected, maxFlow]);

  const selected = j.nodes.filter(n => n.selected);
  const single = selected.length === 1 && selected[0].type === 'journey' ? selected[0] : null;
  useEffect(() => { if (single && st.panel && st.panel !== 'comments') st.set({ panel: null }); if (single && window.innerWidth < 1280 && st.paletteOpen) { const t = setTimeout(() => useStore.getState().set({ paletteOpen: false }), 450); return () => clearTimeout(t); } }, [single?.id]);

  let right: React.ReactNode = null;
  if (st.panel === 'validation') right = <ValidationPanel issues={issues} />;
  else if (st.panel === 'versions') right = <VersionsPanel />;
  else if (st.panel === 'comments') right = <CommentsPanel />;
  else if (st.panel === 'ai') right = <AIPanel />;
  else if (st.panel === 'activity') right = <ActivityPanel />;
  else if (st.mode === 'test') right = <SimulatorPanel />;
  else if (single) right = <Inspector key={single.id} node={single} issues={issuesBy[single.id] || []} stats={stats?.byNode[single.id]} mode={st.mode} />;
  else if (st.mode === 'analytics') right = <AnalyticsPanel />;

  const liveV = j.versions.find(v => v.number === j.liveVersion);
  return (
    <div className="app">
      <Keys />
      <TopBar issues={issues} dirty={dirty} />
      {!st.smallDismissed && <div className="smallnote" role="note">Journey Studio works best on a screen at least 1024px wide.<button className="btn sm ghost" onClick={() => st.set({ smallDismissed: true })}>Dismiss</button></div>}
      <div className="builder" style={{ gridTemplateColumns: `${st.mode === 'build' ? 'auto' : ''} 1fr auto` }}>
        {st.mode === 'build' && <Palette readOnly={false} />}
        <div className={dirty || (st.mode === 'test' && !st.simSteps.length) ? 'has-banner' : undefined} style={{ position: 'relative', minWidth: 0, minHeight: 0, display: 'grid' }}>
          {dirty && (
            <div className="draftbar" role="status"><span>Editing a draft — <b>v{j.liveVersion}</b> keeps running until you publish</span>
              {liveV && <button className="btn sm ghost" onClick={() => st.set({ confirm: { title: 'Discard draft changes?', body: `Your edits since v${j.liveVersion} will be replaced with the live version.`, ok: 'Discard changes', danger: true, fn: () => { st.push(); st.patchJourney({ nodes: structuredClone(liveV.snapshot.nodes), edges: structuredClone(liveV.snapshot.edges), settings: structuredClone(liveV.snapshot.settings) }); st.log(`Discarded draft changes (back to v${liveV.number})`); st.toast('Draft discarded — back to the live version', 'info', { label: 'Undo', fn: () => st.undo() }); } } })}>Discard</button>}
              <button className="btn sm primary" onClick={() => st.set({ publishOpen: true })}>Publish changes</button></div>
          )}
          {st.mode === 'test' && !st.simSteps.length && <div className="draftbar" role="status"><FlaskConical size={15} />Pick a test traveler on the right and run the simulation</div>}
          <Canvas ctx={ctx} />
        </div>
        {right}
      </div>
      <NodePicker />
      {st.composerId && <Composer />}
      {st.settingsOpen && <SettingsDrawer />}
      {st.publishOpen && <PublishDialog issues={issues} />}
      {st.shareOpen && <ShareDialog />}
      {(st as any).importOpen && <ImportDialog />}
    </div>
  );
}

export function Builder() {
  const id = useStore(s => s.currentId);
  return <ReactFlowProvider key={id}><Inner /></ReactFlowProvider>;
}
