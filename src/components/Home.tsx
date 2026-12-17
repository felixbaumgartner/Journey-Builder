import { useMemo, useState } from 'react';
import { Plus, Search, Sparkles, MoreHorizontal, CopyPlus, FolderOpen, Trash2, Moon, Sun, LayoutTemplate, Workflow, Users, Target, DollarSign, Activity, ArrowUpDown, Keyboard, Command } from 'lucide-react';
import { useStore } from '../lib/store';
import { computeStats, hasUnpublished } from '../lib/engine';
import { defOf } from '../lib/catalog';
import { fmt, pct, money, TEAM } from '../lib/data';
import { TEMPLATES } from '../lib/templates';
import { StatusPill, MenuButton, Avatar, timeAgo, STATUS_LABEL } from './ui';
import { MiniGraph } from './MiniGraph';
import { aiDraft } from './Dialogs';

export function Home() {
  const st = useStore();
  const [q, setQ] = useState(''); const [status, setStatus] = useState('all'); const [sort, setSortKey] = useState<'updated' | 'name' | 'entered' | 'revenue'>('updated'); const [asc, setAsc] = useState(false);
  const setSort = (k: typeof sort) => { if (k === sort) setAsc(a => !a); else { setSortKey(k); setAsc(k === 'name'); } };
  const ariaSort = (k: typeof sort) => (sort === k ? (asc ? 'ascending' : 'descending') : 'none') as any;
  const arrow = (k: typeof sort) => (sort === k ? (asc ? ' ↑' : ' ↓') : '');
  const [prompt, setPrompt] = useState(''); const [busy, setBusy] = useState(false);
  const rows = useMemo(() => st.journeys.map(j => {
    const live = ['live', 'paused', 'stopped'].includes(j.status);
    const s = live ? computeStats(j, 30).totals : null;
    const chans = [...new Set(j.nodes.filter(n => defOf(n.data.kind)?.isChannel).map(n => defOf(n.data.kind)!))];
    return { j, s, chans };
  }), [st.journeys]);
  const list = rows.filter(r => (status === 'all' ? r.j.status !== 'archived' : r.j.status === status) && (!q || (r.j.name + r.j.tags.join(' ') + r.j.folder).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => { const v = sort === 'name' ? b.j.name.localeCompare(a.j.name) : sort === 'entered' ? (b.s?.entered || 0) - (a.s?.entered || 0) : sort === 'revenue' ? (b.s?.revenue || 0) - (a.s?.revenue || 0) : b.j.updatedAt - a.j.updatedAt; return asc ? -v : v; });
  const liveRows = rows.filter(r => r.j.status === 'live');
  const tot = liveRows.reduce((a, r) => ({ active: a.active + (r.s?.active || 0), conv: a.conv + (r.s?.conversions || 0), rev: a.rev + (r.s?.revenue || 0), ent: a.ent + (r.s?.entered || 0) }), { active: 0, conv: 0, rev: 0, ent: 0 });
  const counts = (s: string) => st.journeys.filter(j => (s === 'all' ? j.status !== 'archived' : j.status === s)).length;
  const ai = () => { if (!prompt.trim()) return; setBusy(true); setTimeout(() => { const r = aiDraft(prompt); setBusy(false); st.createJourney(undefined, undefined, r.journey); st.toast(r.how, 'info'); }, 900); };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><span className="logo"><Workflow size={17} /></span>Journey Studio</div>
        <span className="chip hide-sm">Demo OTA workspace</span>
        <span className="spacer" />
        <button className="btn ghost sm hide-sm" onClick={() => st.set({ cmdkOpen: true })}><Command size={14} />Search<kbd>Ctrl K</kbd></button>
        <button className="btn icon ghost tip tip-b" data-tip="Keyboard shortcuts" aria-label="Keyboard shortcuts" onClick={() => st.set({ shortcutsOpen: true })}><Keyboard size={17} /></button>
        <button className="btn icon ghost tip tip-b" data-tip={st.theme === 'dark' ? 'Light theme' : 'Dark theme'} aria-label="Toggle theme" onClick={() => st.set({ theme: st.theme === 'dark' ? 'light' : 'dark' })}>{st.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
        <Avatar who="You" />
      </header>
      <main className="home">
        <div className="home-in">
          <section className="hero">
            <div className="hero-l">
              <svg className="hero-art" width="320" height="260" viewBox="0 0 320 260" aria-hidden="true"><g fill="none" stroke="#fff" strokeWidth="3"><rect x="120" y="10" width="90" height="44" rx="12" /><rect x="30" y="110" width="90" height="44" rx="12" /><rect x="210" y="110" width="90" height="44" rx="12" /><rect x="120" y="205" width="90" height="44" rx="12" /><path d="M165 54v28H75v28M165 82h90v28M75 154v26h90v25M255 154v26h-90" /></g></svg>
              <h1>Orchestrate every traveler moment, from first search to the next trip</h1>
              <p>Design real-time journeys across email, push, SMS, WhatsApp, in-app, web and paid media — with AI timing, predictive routing and built-in experiments.</p>
              <div className="ai-box"><Sparkles size={18} style={{ margin: '8px 0 0 6px', flex: 'none' }} /><input placeholder="Describe a journey — e.g. “win back lapsed travelers with a voucher”" aria-label="Describe a journey for AI to draft" value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => e.key === 'Enter' && ai()} /><button className="btn primary" disabled={busy || !prompt.trim()} onClick={ai}>{busy ? 'Drafting…' : 'Draft with AI'}</button></div>
              <div className="row wrap"><button className="btn" onClick={() => st.set({ templatesOpen: true })}><LayoutTemplate size={15} />Browse {TEMPLATES.length} templates</button><button className="btn" onClick={() => st.createJourney()}><Plus size={15} />Blank journey</button></div>
            </div>
            <div className="stats4">
              <div className="stat"><span><Workflow size={14} />Live journeys</span><b>{liveRows.length}</b><small>{counts('paused')} paused · {counts('scheduled')} scheduled</small></div>
              <div className="stat"><span><Users size={14} />Travelers in journeys now</span><b>{fmt(tot.active)}</b><small>{fmt(tot.ent)} entered · 30 days</small></div>
              <div className="stat"><span><Target size={14} />Conversions · 30 days</span><b>{fmt(tot.conv)}</b><small>{pct(tot.conv / Math.max(1, tot.ent), 2)} of entrants</small></div>
              <div className="stat"><span><DollarSign size={14} />Attributed revenue · 30 days</span><b>{money(tot.rev)}</b><small>Last-touch, sample data</small></div>
            </div>
          </section>

          <section className="card" style={{ overflow: 'hidden' }}>
            <div className="toolbar" style={{ padding: 14, borderBottom: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: 17, marginRight: 6 }}>Journeys</h2>
              <div className="row wrap" style={{ gap: 6 }} role="group" aria-label="Filter by status">
                {['all', 'live', 'scheduled', 'in_review', 'paused', 'draft', 'stopped', 'archived'].map(s => <button key={s} className={'chip' + (status === s ? ' sel' : '')} aria-pressed={status === s} onClick={() => setStatus(s)}>{s === 'all' ? 'All' : STATUS_LABEL[s as keyof typeof STATUS_LABEL]} <span className="faint">{counts(s)}</span></button>)}
              </div>
              <span className="spacer" />
              <div className="search" style={{ width: 240 }}><Search size={15} /><input className="input" placeholder="Search name, tag, folder" aria-label="Search journeys" value={q} onChange={e => setQ(e.target.value)} /></div>
              <button className="btn primary" onClick={() => st.set({ templatesOpen: true })}><Plus size={15} />New journey</button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="tbl">
                <thead><tr>
                  <th aria-sort={ariaSort('name')}><button onClick={() => setSort('name')}>Journey{arrow('name') || <ArrowUpDown size={12} />}</button></th><th>Status</th><th className="hide-md">Channels</th>
                  <th className="num" aria-sort={ariaSort('entered')}><button onClick={() => setSort('entered')}>Entered 30d{arrow('entered') || <ArrowUpDown size={12} />}</button></th><th className="num hide-md">Conv. rate</th>
                  <th className="num" aria-sort={ariaSort('revenue')}><button onClick={() => setSort('revenue')}>Revenue{arrow('revenue') || <ArrowUpDown size={12} />}</button></th><th className="hide-md" aria-sort={ariaSort('updated')}><button onClick={() => setSort('updated')}>Updated{arrow('updated') || <ArrowUpDown size={12} />}</button></th><th><span className="sr">Actions</span></th>
                </tr></thead>
                <tbody>
                  {list.map(({ j, s, chans }) => (
                    <tr key={j.id} onClick={() => st.openJourney(j.id)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && e.target === e.currentTarget && st.openJourney(j.id)} aria-label={`Open ${j.name}`}>
                      <td><div className="jname"><span className="thumb"><MiniGraph nodes={j.nodes} edges={j.edges} w={40} h={40} /></span><div><b>{j.name}</b><span>{j.folder} · {j.tags.slice(0, 2).join(', ')}{j.approval?.state === 'pending' ? ' · awaiting approval' : ''}</span></div></div></td>
                      <td><StatusPill s={j.status} />{hasUnpublished(j) && <div className="tiny" style={{ color: 'var(--warn-ink)', marginTop: 3 }}>Unpublished edits</div>}</td>
                      <td className="hide-md"><div className="row" style={{ gap: 4 }}>{chans.slice(0, 4).map(d => <span key={d.kind} title={d.label} className="pi" style={{ width: 24, height: 24, borderRadius: 6, display: 'grid', placeItems: 'center', background: 'var(--primary-soft)', color: 'var(--primary)' }}><d.icon size={13} /></span>)}</div></td>
                      <td className="num">{s ? fmt(s.entered) : <span className="faint">—</span>}</td>
                      <td className="num hide-md">{s ? pct(s.convRate, 2) : <span className="faint">—</span>}</td>
                      <td className="num">{s ? money(s.revenue) : <span className="faint">—</span>}</td>
                      <td className="hide-md"><div className="row"><Avatar who={TEAM.find(t => t.id === j.owner)?.name || 'You'} size={24} /><span className="small muted">{timeAgo(j.updatedAt)}</span></div></td>
                      <td onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
                        <MenuButton className="btn icon sm ghost" icon={<MoreHorizontal size={16} />} title={`Actions for ${j.name}`} align="right">
                          {close => <>
                            <button onClick={() => { st.openJourney(j.id); close(); }}><Activity size={15} />Open</button>
                            <button onClick={() => { st.duplicateJourney(j.id); close(); }}><CopyPlus size={15} />Duplicate</button>
                            {j.status !== 'archived' ? <button onClick={() => { close(); st.archiveJourney(j.id); }}><FolderOpen size={15} />Archive</button>
                              : <button onClick={() => { st.unarchiveJourney(j.id); close(); }}><FolderOpen size={15} />Unarchive</button>}
                            <div className="sep" />
                            <button className="danger" onClick={() => { close(); st.set({ confirm: { title: `Delete “${j.name}”?`, body: ['live', 'paused'].includes(j.status) ? 'This journey is running. Deleting it removes all travelers currently inside and its reporting history.' : 'The journey and its version history will be deleted.', ok: 'Delete', danger: true, fn: () => st.deleteJourney(j.id) } }); }}><Trash2 size={15} />Delete</button>
                          </>}
                        </MenuButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!list.length && <div className="empty"><Search size={28} />No journeys match these filters.<button className="btn sm" onClick={() => { setQ(''); setStatus('all'); }}>Clear filters</button></div>}
            </div>
          </section>

          <section className="stack">
            <div className="row"><h2 style={{ fontSize: 17 }}>Start from a proven travel template</h2><span className="spacer" /><button className="btn sm" onClick={() => st.set({ templatesOpen: true })}>See all</button></div>
            <div className="tgrid">{TEMPLATES.slice(0, 4).map(t => (
              <button className="tcard" key={t.id} onClick={() => { st.createJourney(t.id); st.toast(`Created from “${t.name}”`); }}>
                <div className="tprev"><MiniGraph t={t} /></div>
                <div className="tb"><div className="row"><span className="chip">{t.stage}</span></div><b>{t.name}</b><p>{t.desc}</p></div>
              </button>
            ))}</div>
            <p className="tiny muted">All journeys, metrics and travelers in this workspace are sample data.</p>
          </section>
        </div>
      </main>
    </div>
  );
}
