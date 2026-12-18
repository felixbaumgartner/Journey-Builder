import { useEffect, useMemo, useRef, useState } from 'react';
import { X, AlertCircle, AlertTriangle, CheckCircle2, Play, Pause, SkipForward, RotateCcw, ChevronLeft, Users, Clock, Mail, GitBranch, LogOut, Zap, History, MessagesSquare, Sparkles, Activity, Save, Eye, Check, Copy, Wand2, TrendingUp, Info, ShieldCheck } from 'lucide-react';
import { useStore } from '../lib/store';
import { defOf, NODE_DEFS } from '../lib/catalog';
import type { Issue, Journey } from '../lib/types';
import { TEST_PROFILES, fmt, pct, money, eventLabel, TEAM, segName } from '../lib/data';
import { simulate, fmtHours, computeStats } from '../lib/engine';
import { Avatar, Field, Seg, Select, timeAgo } from './ui';

function Panel({ title, icon, onClose, children, actions }: any) {
  return (
    <aside className="sidepanel" aria-label={typeof title === 'string' ? title : 'Panel'}>
      <div className="sp-h"><h3>{icon}{title}</h3>{actions}<button className="btn icon ghost" aria-label="Close panel" onClick={onClose}><X size={18} /></button></div>
      <div className="sp-b">{children}</div>
    </aside>
  );
}

/* ---------------------------------------------------------------- validation */
export function ValidationPanel({ issues }: { issues: Issue[] }) {
  const st = useStore();
  const errs = issues.filter(i => i.level === 'error'); const warns = issues.filter(i => i.level === 'warning');
  const go = (i: Issue) => { if (i.nodeId) { st.select(i.nodeId); st.set({ focusNode: i.nodeId, panel: null }); } else st.set({ settingsOpen: true }); };
  return (
    <Panel title="Journey checks" icon={<ShieldCheck size={18} />} onClose={() => st.set({ panel: null })}>
      <div className="kpis">
        <div className="kpi"><span>Errors</span><b style={{ color: errs.length ? 'var(--err)' : undefined }}>{errs.length}</b><small className="muted">Block publishing</small></div>
        <div className="kpi"><span>Warnings</span><b style={{ color: warns.length ? 'var(--warn)' : undefined }}>{warns.length}</b><small className="muted">Review recommended</small></div>
      </div>
      {!issues.length && <div className="callout ok"><CheckCircle2 size={16} />Everything looks good. This journey is ready to publish.</div>}
      {[['Errors', errs], ['Warnings', warns]].map(([t, list]: any) => list.length > 0 && (
        <div className="stack tight" key={t}><div className="sect-h">{t}</div>
          {list.map((i: Issue, k: number) => (
            <button className="issue" key={k} onClick={() => go(i)}>
              {i.level === 'error' ? <AlertCircle size={15} className="e" /> : <AlertTriangle size={15} className="w" />}
              <span><b style={{ display: 'block', fontSize: 12, fontWeight: 650 }}>{i.area}</b>{i.msg}</span>
            </button>
          ))}
        </div>
      ))}
    </Panel>
  );
}

/* ---------------------------------------------------------------- simulator */
const toneIcon = { ok: Zap, msg: Mail, wait: Clock, branch: GitBranch, exit: LogOut, warn: AlertTriangle } as any;
export function SimulatorPanel() {
  const st = useStore(); const j = st.cur()!;
  const entries = j.nodes.filter(n => n.type === 'journey' && defOf(n.data.kind)?.isEntry);
  const [entry, setEntry] = useState(entries[0]?.id || '');
  const [playing, setPlaying] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, any>>({});
  const [lookup, setLookup] = useState(''); const [editTxt, setEditTxt] = useState(''); const [editErr, setEditErr] = useState('');
  const base = TEST_PROFILES.find(x => x.id === st.simProfile)!;
  const p = overrides[base.id] ? { ...base, attrs: { ...base.attrs, ...overrides[base.id].attrs }, segments: overrides[base.id].segments || base.segments, predictive: { ...base.predictive, ...(overrides[base.id].predictive || {}) } } : base;
  const found = lookup.trim() ? TEST_PROFILES.filter(tp => [tp.name, tp.attrs.email, tp.id, tp.attrs.booking_id].join(' ').toLowerCase().includes(lookup.trim().toLowerCase())) : null;
  useEffect(() => { if (found && found.length === 1 && found[0].id !== st.simProfile) st.set({ simProfile: found[0].id, simSteps: [], simIndex: -1 }); }, [lookup]);
  const hiddenSelected = !!found && !found.some(f => f.id === st.simProfile);
  const runWith = (prof: typeof p) => { const steps = simulate(j, prof, entry); st.set({ simSteps: steps, simIndex: 0 }); if (steps[0]) st.set({ focusNode: steps[0].nodeId }); };
  const run = () => runWith(p);
  // Why didn't this traveler enter, and what are the one-click fixes?
  const entryNode = j.nodes.find(n => n.id === entry) || entries[0];
  const notEntered = st.simSteps[0]?.outcome === 'Not entered' ? st.simSteps[0] : null;
  const fix = (() => {
    if (!notEntered || !entryNode) return null;
    const c = entryNode.data.config;
    if (entryNode.data.kind === 'trigger_segment' && !p.segments.includes(c.segment)) {
      const qualify = TEST_PROFILES.filter(tp => tp.segments.includes(c.segment) && tp.id !== base.id);
      return { kind: 'segment' as const, seg: c.segment, qualify };
    }
    const ex = (j.settings.entry.exclusionSegments || []).filter(sg => p.segments.includes(sg));
    if (ex.length) return { kind: 'exclusion' as const, seg: ex[0], qualify: TEST_PROFILES.filter(tp => !ex.some(sg => tp.segments.includes(sg)) && tp.id !== base.id) };
    if (entryNode.data.kind === 'trigger_event' && !c.event) return { kind: 'event' as const, seg: '', qualify: [] };
    return null;
  })();
  const withSegments = (segments: string[]) => {
    const next = { attrs: p.attrs, segments, predictive: p.predictive };
    setOverrides(o => ({ ...o, [base.id]: next }));
    runWith({ ...p, segments });
  };
  useEffect(() => { if (!playing) return; if (st.simIndex >= st.simSteps.length - 1) { setPlaying(false); return; } const t = setTimeout(() => { const i = st.simIndex + 1; st.set({ simIndex: i, focusNode: st.simSteps[i]?.nodeId }); }, 900); return () => clearTimeout(t); }, [playing, st.simIndex, st.simSteps]);
  const stepTo = (i: number) => st.set({ simIndex: i, focusNode: st.simSteps[i]?.nodeId });
  const msgs = st.simSteps.filter(s => s.tone === 'msg').length;
  const last = st.simSteps[st.simSteps.length - 1];
  return (
    <Panel title="Test with a traveler" icon={<Eye size={18} />} onClose={() => st.set({ mode: 'build', simSteps: [], simIndex: -1 })}>
      <div className="callout info"><Info size={16} />Simulates the journey for a test profile using their attributes, segments, predictions and scripted future events. Nothing is sent.</div>
      <div className="stack tight">
        <div className="sect-h">Test profile</div>
        <input className="input" placeholder="Look up by name, email, user or booking ID" aria-label="Look up a traveler" value={lookup} onChange={e => setLookup(e.target.value)} />
        {found && !found.length && <div className="small muted">No traveler matches “{lookup}” in the sample workspace.</div>}
        {(found || TEST_PROFILES).map(tp => (
          <button key={tp.id} className="profile" aria-pressed={st.simProfile === tp.id} onClick={() => st.set({ simProfile: tp.id, simSteps: [], simIndex: -1 })}>
            <span className="avatar" style={{ background: tp.color }}>{tp.initials}</span>
            <span style={{ flex: 1 }}><b style={{ fontSize: 13 }}>{tp.name}{overrides[tp.id] ? ' · edited' : ''}</b><div className="tiny muted">{tp.summary}</div></span>
          </button>
        ))}
      </div>
      {entries.length > 1 && <Field label="Entry point"><Select value={entry} onChange={setEntry} options={entries.map(e => ({ v: e.id, l: e.data.label }))} /></Field>}
      <div className="row">
        <button className="btn primary" onClick={run} disabled={hiddenSelected} title={hiddenSelected ? 'Pick a traveler from the search results' : undefined}><Play size={15} />{st.simSteps.length ? 'Re-run' : 'Run simulation'}</button>
        {st.simSteps.length > 0 && <>
          <button className="btn icon" aria-label={playing ? 'Pause' : 'Play step by step'} onClick={() => { if (st.simIndex >= st.simSteps.length - 1) st.set({ simIndex: 0 }); setPlaying(!playing); }}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>
          <button className="btn icon" aria-label="Previous step" disabled={st.simIndex <= 0} onClick={() => stepTo(st.simIndex - 1)}><ChevronLeft size={15} /></button>
          <button className="btn icon" aria-label="Next step" disabled={st.simIndex >= st.simSteps.length - 1} onClick={() => stepTo(st.simIndex + 1)}><SkipForward size={15} /></button>
          <button className="btn icon" aria-label="Show full path" onClick={() => stepTo(st.simSteps.length - 1)}><Check size={15} /></button>
          <button className="btn icon ghost" aria-label="Reset" onClick={() => st.set({ simSteps: [], simIndex: -1 })}><RotateCcw size={15} /></button>
        </>}
      </div>
      {fix && (
        <div className="callout warn" role="status" style={{ display: 'grid', gap: 8 }}>
          <div className="row" style={{ alignItems: 'flex-start' }}><AlertTriangle size={16} />
            <span>{fix.kind === 'segment' ? <><b>{p.name}</b> isn’t in the entry segment “{segName(fix.seg)}”, so the journey never starts for them. This is correct behaviour — to test the steps, use a traveler who qualifies or add {p.name.split(' ')[0]} to the segment for this test only.</>
              : fix.kind === 'exclusion' ? <><b>{p.name}</b> is in the exclusion segment “{segName(fix.seg)}” (Settings → Entry rules), so they are kept out.</>
                : <>The trigger has no event selected yet, so nobody can enter. Choose an event in the trigger’s settings.</>}</span></div>
          <div className="row wrap">
            {fix.kind === 'segment' && fix.qualify.slice(0, 2).map(tp => <button key={tp.id} className="btn sm" onClick={() => { st.set({ simProfile: tp.id }); runWith(overrides[tp.id] ? { ...tp, ...overrides[tp.id], attrs: { ...tp.attrs, ...overrides[tp.id].attrs } } : tp); }}>Test as {tp.name}</button>)}
            {fix.kind === 'segment' && <button className="btn sm" onClick={() => withSegments([...p.segments, fix.seg])}>Add {p.name.split(' ')[0]} to “{segName(fix.seg)}” for this test</button>}
            {fix.kind === 'exclusion' && <button className="btn sm" onClick={() => withSegments(p.segments.filter(sg => sg !== fix.seg))}>Remove {p.name.split(' ')[0]} from it for this test</button>}
            {fix.kind === 'exclusion' && fix.qualify[0] && <button className="btn sm" onClick={() => { st.set({ simProfile: fix.qualify[0].id }); runWith(fix.qualify[0]); }}>Test as {fix.qualify[0].name}</button>}
            {fix.kind === 'event' && <button className="btn sm" onClick={() => { st.set({ mode: 'build' }); st.select(entryNode!.id); }}>Open trigger settings</button>}
          </div>
          {fix.kind === 'segment' && !fix.qualify.length && <div className="tiny muted">None of the sample travelers are in this segment.</div>}
          <div className="tiny muted">Test changes only affect this simulation — the real segment isn’t changed.</div>
        </div>
      )}
      {st.simSteps.length > 0 && (
        <>
          <div className="kpis">
            <div className="kpi"><span>Messages received</span><b>{msgs}</b></div>
            <div className="kpi"><span>Time in journey</span><b>{fmtHours(last?.t || 0).split(' · ')[0]}</b><small className="muted">{last?.outcome || ''}</small></div>
          </div>
          <div className="timeline" role="list">
            {st.simSteps.map((s, i) => {
              const I = toneIcon[s.tone || 'ok'] || Zap;
              return (
                <div key={i} role="listitem" className={`tl ${s.tone} ${i > st.simIndex ? 'future' : ''} ${i === st.simIndex ? 'cur' : ''}`} onClick={() => stepTo(i)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && stepTo(i)}>
                  <span className="dotc"><I size={14} /></span>
                  <div className="tlc" title={s.key ? `Once-only key: ${s.key}` : undefined}><div className="when">{fmtHours(s.t)}{s.key && <span className="faint"> · sends once</span>}</div><b>{s.label}</b><span>{s.detail}{s.outcome ? ` → ${s.outcome}` : ''}</span></div>
                </div>
              );
            })}
          </div>
        </>
      )}
      <details onToggle={e => { if ((e.target as HTMLDetailsElement).open) { setEditTxt(JSON.stringify({ attrs: p.attrs, segments: p.segments, predictive: p.predictive }, null, 2)); setEditErr(''); } }}>
        <summary className="small b" style={{ cursor: 'pointer' }}>View or edit {p.name}’s data</summary>
        <div className="stack tight" style={{ marginTop: 8 }}>
          <textarea className="input mono" rows={10} spellCheck={false} aria-label={`Profile data for ${p.name}`} value={editTxt} onChange={e => { setEditTxt(e.target.value); setEditErr(''); }} />
          {editErr && <div className="small down" role="alert">{editErr}</div>}
          <div className="row">
            <button className="btn sm" onClick={() => { try { const d = JSON.parse(editTxt); if (typeof d !== 'object' || !d.attrs) throw new Error('Expected an object with "attrs"'); setOverrides(o => ({ ...o, [base.id]: d })); st.set({ simSteps: [], simIndex: -1 }); st.toast(`Using edited data for ${p.name} — run the simulation again`, 'info'); } catch (er: any) { setEditErr(er.message || 'Invalid JSON'); } }}>Apply changes</button>
            {overrides[base.id] && <button className="btn sm ghost" onClick={() => { setOverrides(o => { const n = { ...o }; delete n[base.id]; return n; }); st.set({ simSteps: [], simIndex: -1 }); }}>Reset to original</button>}
          </div>
          <div className="tiny muted">Upcoming events: {p.events.length ? p.events.map(e => `+${e.at}h ${eventLabel(e.key)}`).join(', ') : 'none'}</div>
        </div>
      </details>
    </Panel>
  );
}

/* ---------------------------------------------------------------- analytics */
function LineChart({ series }: { series: { entered: number; converted: number }[] }) {
  const ref = useRef<SVGSVGElement>(null); const [w, setW] = useState(340);
  useEffect(() => { const ro = new ResizeObserver(e => setW(e[0].contentRect.width)); if (ref.current) ro.observe(ref.current); return () => ro.disconnect(); }, []);
  const h = 140, pad = 24;
  const max = Math.max(1, ...series.map(s => s.entered));
  const x = (i: number) => pad + (i / Math.max(1, series.length - 1)) * (w - pad - 6);
  const y = (v: number) => h - 18 - (v / max) * (h - 30);
  const line = (k: 'entered' | 'converted', m = 1) => series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s[k] * m).toFixed(1)}`).join('');
  return (
    <svg ref={ref} className="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Daily entries and conversions">
      {[0, 0.5, 1].map(t => <g key={t}><line x1={pad} x2={w} y1={y(max * t)} y2={y(max * t)} stroke="var(--border)" /><text x={0} y={y(max * t) + 4} fontSize="10" fill="var(--faint)">{fmt(max * t)}</text></g>)}
      <path d={line('entered') + `L${x(series.length - 1)},${h - 18}L${x(0)},${h - 18}Z`} fill="color-mix(in srgb, var(--primary) 12%, transparent)" />
      <path d={line('entered')} fill="none" stroke="var(--primary)" strokeWidth="2" />
      <path d={line('converted', 4)} fill="none" stroke="var(--ok)" strokeWidth="2" strokeDasharray="4 3" />
      <text x={pad} y={h - 2} fontSize="10" fill="var(--faint)">{series.length} days ago</text><text x={w - 30} y={h - 2} fontSize="10" fill="var(--faint)">Today</text>
    </svg>
  );
}

export function AnalyticsPanel() {
  const st = useStore(); const j = st.cur()!;
  const s = useMemo(() => computeStats(j, st.range), [j.nodes, j.edges, st.range, j.seed]);
  const T = s.totals;
  const chans = j.nodes.filter(n => defOf(n.data.kind)?.isChannel);
  const agg = chans.reduce((a, n) => { const x = s.byNode[n.id]; if (!x?.sent) return a; a.sent += x.sent; a.delivered += x.delivered!; a.opened += x.opened!; a.clicked += x.clicked!; a.conv += x.converted!; return a; }, { sent: 0, delivered: 0, opened: 0, clicked: 0, conv: 0 });
  const forecast = j.status === 'draft' || j.status === 'in_review';
  const byChannel = NODE_DEFS.filter(d => d.isChannel).map(d => { const ns = chans.filter(n => n.data.kind === d.kind); const rev = ns.reduce((a, n) => a + (s.byNode[n.id]?.revenue || 0), 0); return { d, rev, sent: ns.reduce((a, n) => a + (s.byNode[n.id]?.sent || 0), 0) }; }).filter(x => x.sent);
  const maxRev = Math.max(1, ...byChannel.map(x => x.rev));
  const csv = () => {
    const rows = [['Step', 'Type', 'Entered', 'Sent', 'Delivered', 'Opened', 'Clicked', 'Converted', 'Revenue']];
    j.nodes.filter(n => n.type === 'journey').forEach(n => { const x = s.byNode[n.id] || ({} as any); rows.push([n.data.label, defOf(n.data.kind)!.label, x.entered, x.sent ?? '', x.delivered ?? '', x.opened ?? '', x.clicked ?? '', x.converted ?? '', x.revenue ?? ''].map(String)); });
    navigator.clipboard?.writeText(rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')).then(() => st.toast('Report copied as CSV'), () => st.toast('Clipboard blocked by browser', 'err'));
  };
  return (
    <Panel title="Performance" icon={<TrendingUp size={18} />} onClose={() => st.set({ mode: 'build' })} actions={<button className="btn sm ghost" onClick={csv}><Copy size={14} />CSV</button>}>
      <Seg full value={String(st.range)} onChange={v => st.set({ range: Number(v) })} options={[{ v: '7', l: '7 days' }, { v: '30', l: '30 days' }, { v: '90', l: '90 days' }]} label="Date range" />
      {j.status === 'draft' && <div className="callout warn"><AlertTriangle size={16} />This journey has not been published. Figures below are a forecast from similar journeys.</div>}
      <div className="kpis">
        <div className="kpi"><span>Travelers entered</span><b>{fmt(T.entered)}</b><small className="muted">{fmt(T.active)} in the journey now</small></div>
        <div className="kpi"><span>Bookings</span><b>{fmt(T.conversions)}</b><small className="muted">{pct(T.convRate, 2)} of travelers messaged</small></div>
        <div className="kpi"><span>Revenue</span><b>{money(T.revenue)}</b><small className="muted">{T.revenue ? pct(1 - T.unattributedRevenue / T.revenue, 0) : '0%'} attributed · {j.settings.goal.attribution.toLowerCase()}</small></div>
        <div className="kpi"><span>{forecast ? 'Projected lift' : 'Lift vs holdout'}</span>{T.holdout ? <b className={T.diff >= 0 ? 'up' : 'down'}>{T.diff >= 0 ? '+' : ''}{pct(T.lift, 1)}</b> : <b className="muted">—</b>}<small className="muted">{T.holdout ? (T.significant ? 'Interval excludes zero' : 'Not yet conclusive') : 'No holdout set'}</small></div>
      </div>
      <div className="stack tight" id="incrementality"><div className="sect-h">Did this journey cause bookings?</div>
        {T.holdout ? <>
          <div className="funnel">
            <div className="frow"><span className="small">Messaged</span><div className="fbar"><div style={{ width: `${(T.convRate / Math.max(T.convRate, T.controlRate, 1e-9)) * 100}%` }} /></div><b className="small">{pct(T.convRate, 2)}</b></div>
            <div className="frow"><span className="small">Holdout</span><div className="fbar"><div style={{ width: `${(T.controlRate / Math.max(T.convRate, T.controlRate, 1e-9)) * 100}%`, background: 'var(--muted)' }} /></div><b className="small">{pct(T.controlRate, 2)}</b></div>
          </div>
          <div className={'callout ' + (T.significant && T.diff > 0 ? 'ok' : 'warn')}>{T.significant && T.diff > 0 ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}<span>
            <b>{T.diff >= 0 ? '+' : ''}{(T.diff * 100).toFixed(2)} points</b> in booking rate (95% interval {(T.ci[0] * 100).toFixed(2)} to {(T.ci[1] * 100).toFixed(2)}).
            {' '}That is about <b>{fmt(T.incremental)}</b> extra bookings ({fmt(T.incrementalCi[0])} to {fmt(T.incrementalCi[1])}).
            {!T.significant && ' The interval includes zero, so the effect is not established yet.'}
          </span></div>
          <div className="tiny muted">Bookings per traveler, {fmt(T.treated)} messaged against {fmt(T.holdout)} held out ({pct(T.control, 0)}). Travelers are counted in the group they were assigned to, whether or not a message reached them.{T.weight > 1 ? ` Counts are scaled ×${T.weight} from ${fmt(T.simulated)} simulated travelers; intervals and checks use the simulated travelers.` : ''}</div>
        </> : <div className="callout warn"><AlertTriangle size={16} /><span>No holdout is set, so bookings cannot be separated from what would have happened anyway. Set a control group under Settings → Testing.</span></div>}
      </div>
      <div className="stack tight"><div className="row"><div className="sect-h">Daily trend</div><span className="spacer" /><span className="tiny muted"><span style={{ color: 'var(--primary)' }}>━</span> Entered <span style={{ color: 'var(--ok-ink)', marginLeft: 6 }}>┅</span> Bookings ×4, by entry day</span></div><LineChart series={T.series} /></div>
      <div className="stack tight"><div className="sect-h">Message funnel (all channels)</div>
        <div className="funnel">{[['Sent', agg.sent], ['Delivered', agg.delivered], ['Opened', agg.opened], ['Clicked', agg.clicked], ['Converted', agg.conv]].map(([k, v]: any) => (
          <div className="frow" key={k}><span className="small">{k}</span><div className="fbar"><div style={{ width: `${(v / Math.max(1, agg.sent)) * 100}%` }} /></div><b className="small">{fmt(v)}</b></div>
        ))}</div>
      </div>
      {byChannel.length > 0 && <div className="stack tight"><div className="sect-h">Revenue by channel</div>
        {byChannel.map(({ d, rev }) => <div className="frow" key={d.kind}><span className="small">{d.label}</span><div className="fbar"><div style={{ width: `${(rev / maxRev) * 100}%`, background: 'var(--ok)' }} /></div><b className="small">{money(rev)}</b></div>)}
      </div>}
      {s.splits.map(sp => {
        const n = j.nodes.find(x => x.id === sp.nodeId)!;
        const base = sp.arms.find(a => a.control) || sp.arms[0];
        const best = Math.max(...sp.arms.filter(a => !a.control).map(a => a.rate));
        return (
          <div className="stack tight" key={sp.nodeId}><div className="sect-h">Test: {n.data.label}</div>
            {sp.srm && !sp.srm.ok && <div className="callout err"><AlertCircle size={16} /><span><b>Sample ratio mismatch.</b> Travelers did not split as configured (p = {sp.srm.p.toExponential(1)}). Do not read the result below until the cause is found.</span></div>}
            <div className="variant-row h"><span>Path</span><span className="r">Entered</span><span className="r">Booked</span><span className="r">Vs {base.control ? 'control' : 'first'}</span></div>
            {sp.arms.map(a => { const d = a.vsBase; return (
              <div className="variant-row" key={a.id}><span>{a.label}{d && a.rate === best && !a.control && d.significant && d.diff > 0 && <span className="pill st-live" style={{ marginLeft: 6 }}>Ahead</span>}</span><span className="r">{fmt(a.entered)}</span><span className="r">{pct(a.rate, 2)}</span><span className={'r ' + (!d || !d.significant ? 'muted' : d.diff >= 0 ? 'up' : 'down')} title={d ? `95% interval ${(d.ci[0] * 100).toFixed(2)} to ${(d.ci[1] * 100).toFixed(2)} points` : undefined}>{!d ? '—' : `${d.diff >= 0 ? '+' : ''}${(d.diff * 100).toFixed(2)} pts`}</span></div>
            ); })}
            <div className="tiny muted">{sp.srm ? (sp.srm.ok ? `Split check passed: travelers divided as configured (p = ${sp.srm.p.toFixed(2)}).` : '') : 'Traffic shifts toward the better path by design, so no fixed split is expected.'} Differences are in booking rate, greyed out while their 95% interval includes zero.</div>
          </div>
        );
      })}
      <div className="tiny muted">Sample data for demonstration. Click any step on the canvas for step-level metrics.</div>
    </Panel>
  );
}

/* ---------------------------------------------------------------- versions */
export function VersionsPanel() {
  const st = useStore(); const j = st.cur()!;
  const [note, setNote] = useState('');
  const diff = (v: Journey['versions'][0]) => {
    const a = new Set(v.snapshot.nodes.map(n => n.id)); const b = new Set(j.nodes.map(n => n.id));
    const added = [...b].filter(x => !a.has(x)).length; const removed = [...a].filter(x => !b.has(x)).length;
    const changed = j.nodes.filter(n => a.has(n.id) && JSON.stringify(n.data) !== JSON.stringify(v.snapshot.nodes.find(m => m.id === n.id)?.data)).length;
    return { added, removed, changed };
  };
  return (
    <Panel title="Version history" icon={<History size={18} />} onClose={() => st.set({ panel: null })}>
      <div className="stack tight">
        <input className="input" placeholder="Describe this version (optional)" aria-label="Version note" value={note} onChange={e => setNote(e.target.value)} />
        <button className="btn" onClick={() => { st.saveVersion(note); setNote(''); }}><Save size={15} />Save version</button>
      </div>
      <div className="ver draft"><span className="vn">✎</span><div><b style={{ fontSize: 13 }}>Current draft</b><div className="tiny muted">Edited {timeAgo(j.updatedAt)} · autosaved</div>{j.hasDraftChanges && <div className="tiny" style={{ color: 'var(--warn)' }}>Unpublished changes</div>}</div></div>
      {[...j.versions].reverse().map(v => {
        const df = diff(v);
        return (
          <div className={'ver' + (v.status === 'published' ? ' pub' : '')} key={v.id}>
            <span className="vn">v{v.number}</span>
            <div><b style={{ fontSize: 13 }}>{v.note}</b>
              <div className="tiny muted">{v.author} · {timeAgo(v.at)} {v.number === j.liveVersion && <span className="pill st-live" style={{ marginLeft: 4 }}><span className="dot" />Live</span>}</div>
              <div className="tiny muted">vs draft: +{df.added} added · −{df.removed} removed · {df.changed} changed</div>
            </div>
            <button className="btn sm" onClick={() => st.set({ confirm: { title: `Restore version ${v.number}?`, body: 'The current draft will be replaced with this version. You can undo this, and the live version keeps running until you publish.', ok: 'Restore', fn: () => st.restoreVersion(v.id) } })}>Restore</button>
          </div>
        );
      })}
      {!j.versions.length && <div className="empty small"><History size={28} />No versions yet. Publishing creates one automatically.</div>}
    </Panel>
  );
}

/* ---------------------------------------------------------------- comments */
export function CommentsPanel() {
  const st = useStore(); const j = st.cur()!;
  const [text, setText] = useState(''); const [reply, setReply] = useState<Record<string, string>>({});
  const [showResolved, setShowResolved] = useState(false);
  const [filterNode, setFilterNode] = useState<string | null>(st.focusNode);
  useEffect(() => { if (st.focusNode) setFilterNode(st.focusNode); }, [st.focusNode]);
  const list = j.comments.filter(c => (showResolved || !c.resolved) && (!filterNode || c.nodeId === filterNode));
  const nodeName = (id?: string) => j.nodes.find(n => n.id === id)?.data.label;
  return (
    <Panel title="Comments" icon={<MessagesSquare size={18} />} onClose={() => st.set({ panel: null, focusNode: null })}>
      {filterNode && <div className="row"><span className="chip sel">On “{nodeName(filterNode)}”<button aria-label="Show all comments" onClick={() => { setFilterNode(null); st.set({ focusNode: null }); }}><X size={12} /></button></span></div>}
      <div className="stack tight">
        <textarea className="input" rows={3} placeholder={filterNode ? `Comment on “${nodeName(filterNode)}”… use @ to mention` : 'Comment on the journey… use @ to mention'} aria-label="New comment" value={text} onChange={e => setText(e.target.value)} />
        <div className="row"><div className="avatars">{TEAM.slice(1).map(t => <button key={t.id} className="avatar" style={{ background: t.color, border: 0 }} title={`Mention ${t.name}`} aria-label={`Mention ${t.name}`} onClick={() => setText(x => x + `@${t.name.split(' ')[0]} `)}>{t.initials}</button>)}</div><span className="spacer" />
          <button className="btn primary sm" disabled={!text.trim()} onClick={() => { st.addComment(text.trim(), filterNode || undefined); setText(''); st.toast('Comment added'); }}>Comment</button></div>
      </div>
      <label className="row small muted"><input type="checkbox" checked={showResolved} onChange={e => setShowResolved(e.target.checked)} />Show resolved</label>
      {list.map(c => (
        <div className={'comment' + (c.resolved ? ' resolved' : '')} key={c.id}>
          <div className="ch"><Avatar who={c.author} /><b>{c.author}</b><span className="muted tiny">{timeAgo(c.at)}</span><span className="spacer" />
            <button className="btn sm ghost" onClick={() => st.resolve(c.id)}>{c.resolved ? 'Reopen' : <><Check size={13} />Resolve</>}</button></div>
          {c.nodeId && <button className="chip" style={{ justifySelf: 'start' }} onClick={() => { st.select(c.nodeId!); st.set({ focusNode: c.nodeId }); }}>on {nodeName(c.nodeId) || 'deleted step'}</button>}
          <div className="txt">{c.text}</div>
          {c.replies?.map((r, i) => <div className="reply" key={i}><b>{r.author}</b> <span className="muted tiny">{timeAgo(r.at)}</span><div>{r.text}</div></div>)}
          {!c.resolved && <div className="row"><input className="input" style={{ height: 30 }} placeholder="Reply…" aria-label="Reply" value={reply[c.id] || ''} onChange={e => setReply(x => ({ ...x, [c.id]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter' && reply[c.id]?.trim()) { st.reply(c.id, reply[c.id].trim()); setReply(x => ({ ...x, [c.id]: '' })); } }} /></div>}
        </div>
      ))}
      {!list.length && <div className="empty small"><MessagesSquare size={28} />No comments {filterNode ? 'on this step' : 'yet'}.</div>}
    </Panel>
  );
}

/* ---------------------------------------------------------------- activity */
export function ActivityPanel() {
  const st = useStore(); const j = st.cur()!;
  return (
    <Panel title="Activity log" icon={<Activity size={18} />} onClose={() => st.set({ panel: null })}>
      <div className="tiny muted">Audit trail of edits, publishes and status changes.</div>
      {j.activity.map((a, i) => <div className="row" key={i} style={{ alignItems: 'flex-start' }}><Avatar who={a.who} /><div><div className="small"><b>{a.who}</b> {a.what}</div><div className="tiny muted">{new Date(a.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div></div>)}
    </Panel>
  );
}

/* ---------------------------------------------------------------- AI */
export function summarize(j: Journey): string {
  const flow = j.nodes.filter(n => n.type === 'journey');
  const entry = flow.find(n => defOf(n.data.kind)?.isEntry);
  const chans = [...new Set(flow.filter(n => defOf(n.data.kind)?.isChannel).map(n => defOf(n.data.kind)!.label.toLowerCase()))];
  const splits = flow.filter(n => defOf(n.data.kind)?.category === 'split' || n.data.kind === 'predictive_split' || n.data.kind === 'channel_optimizer');
  const waits = flow.filter(n => ['delay', 'wait_event'].includes(n.data.kind));
  return `Travelers enter ${entry ? defOf(entry.data.kind)!.summary(entry.data.config)[0].toLowerCase() : 'from an unspecified trigger'}. The journey uses ${chans.length ? chans.join(', ') : 'no channels yet'} across ${flow.length} steps, with ${splits.length} decision point${splits.length === 1 ? '' : 's'} (${splits.map(s => s.data.label).slice(0, 3).join('; ') || 'none'}) and ${waits.length} timing step${waits.length === 1 ? '' : 's'}. Success is measured on “${eventLabel(j.settings.goal.event)}” within ${j.settings.goal.windowDays} days${j.settings.audience.controlGroupPct ? `, against a ${j.settings.audience.controlGroupPct}% control group` : ''}.`;
}

export function AIPanel() {
  const st = useStore(); const j = st.cur()!;
  const flow = j.nodes.filter(n => n.type === 'journey');
  const emails = flow.filter(n => n.data.kind === 'email' && !n.data.config.sto && n.data.config.messageType === 'marketing');
  const sugg: { id: string; title: string; body: string; apply?: () => void; cta?: string }[] = [];
  if (emails.length) sugg.push({ id: 'sto', title: `Turn on smart send time for ${emails.length} email${emails.length > 1 ? 's' : ''}`, body: 'Send-time optimisation typically lifts opens for travel promotions by delivering at each traveler’s habitual hour.', cta: 'Apply', apply: () => { st.push(); st.patchJourney({ nodes: j.nodes.map(n => (emails.includes(n) ? { ...n, data: { ...n.data, config: { ...n.data.config, sto: true } } } : n)) }); st.toast('Smart send time enabled'); } });
  if (!j.settings.audience.controlGroupPct) sugg.push({ id: 'cg', title: 'Add a 5% control group', body: 'Without a holdout you can’t prove incremental bookings. 5% is usually enough at this volume.', cta: 'Apply', apply: () => { st.patchSettings(s => ({ ...s, audience: { ...s.audience, controlGroupPct: 5 } })); st.toast('Control group set to 5%'); } });
  if (!j.settings.exitCriteria.events.includes(j.settings.goal.event) && !j.settings.goal.exitOnGoal) sugg.push({ id: 'exit', title: `Exit travelers when they “${eventLabel(j.settings.goal.event)}”`, body: 'Stops the journey from messaging people who already converted — the #1 cause of complaints in recovery journeys.', cta: 'Apply', apply: () => { st.patchSettings(s => ({ ...s, exitCriteria: { ...s.exitCriteria, events: [...s.exitCriteria.events, s.goal.event] } })); st.toast('Exit criteria added'); } });
  const multiChan = flow.filter(n => defOf(n.data.kind)?.isChannel).length;
  if (multiChan >= 2 && !flow.some(n => n.data.kind === 'channel_optimizer')) sugg.push({ id: 'best', title: 'Let AI pick the best channel', body: 'Replace fixed channel choices with a “Best channel” step that routes each traveler to where they engage most.', cta: 'Show me', apply: () => { st.set({ panel: null }); st.toast('Drag “Best channel” from the Intelligence group onto the canvas', 'info'); } });
  if (!flow.some(n => n.data.kind === 'wait_event') && multiChan >= 2) sugg.push({ id: 'wait', title: 'Wait for a booking between messages', body: 'A “Wait for event” after the first message lets converters leave early and saves sends.' });
  if (!flow.some(n => n.data.kind === 'predictive_split') && multiChan >= 1) sugg.push({ id: 'pred', title: 'Skip travelers unlikely to book', body: 'A predictive split on booking propensity can suppress the lowest bucket to protect deliverability.' });
  if (j.settings.localization.locales.length < 2) sugg.push({ id: 'loc', title: 'Localise for your top markets', body: 'German, French and Spanish speakers make up a large share of EU traffic. Add languages in Settings → Localisation, then translate each message in one click.', cta: 'Open settings', apply: () => st.set({ settingsOpen: true, settingsTab: 'localization' }) });
  return (
    <Panel title="AI assistant" icon={<Sparkles size={18} style={{ color: '#7048e8' }} />} onClose={() => st.set({ panel: null })}>
      <div className="ai-card"><div className="ah"><Wand2 size={16} />Journey summary</div><p>{summarize(j)}</p>
        <button className="btn sm" style={{ justifySelf: 'start' }} onClick={() => navigator.clipboard?.writeText(summarize(j)).then(() => st.toast('Summary copied'), () => st.toast('Clipboard blocked', 'err'))}><Copy size={13} />Copy for stakeholders</button></div>
      <div className="sect-h">Recommendations ({sugg.length})</div>
      {sugg.map(s => (
        <div className="ai-card" key={s.id}><div className="ah"><Sparkles size={15} />{s.title}</div><p>{s.body}</p>{s.apply && <button className="btn sm" style={{ justifySelf: 'start' }} onClick={s.apply}>{s.cta}</button>}</div>
      ))}
      {!sugg.length && <div className="callout ok"><CheckCircle2 size={16} />No recommendations — this journey follows best practice.</div>}
      <div className="tiny muted">Suggestions are generated from your journey’s structure and settings.</div>
    </Panel>
  );
}
