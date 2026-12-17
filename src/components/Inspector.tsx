import { useState } from 'react';
import { X, Plus, ArrowUp, ArrowDown, Trash2, Copy, Pencil, AlertCircle, AlertTriangle, CheckCircle2, Info, Sparkles, Wand2, MessagesSquare } from 'lucide-react';
import { useStore } from '../lib/store';
import { defOf, catColor, uid, NODE_DEFS, describeGroup } from '../lib/catalog';
import type { JNode, Issue } from '../lib/types';
import { SEGMENTS, EVENTS, ATTRIBUTES, PREDICTIVE, SUBSCRIPTION_GROUPS, AD_PLATFORMS, RECO_STRATEGIES, VOUCHER_POOLS, LOCALES, fmt, pct, money, eventLabel } from '../lib/data';
import { Field, Select, Seg, ToggleRow, MultiPick } from './ui';
import { RuleBuilder, PropFilters, eventGroups } from './RuleBuilder';
import type { NodeStats } from '../lib/engine';

const segOpts = SEGMENTS.map(s => ({ v: s.id, l: `${s.name} · ${fmt(s.size)}` }));
const dateAttrs = ATTRIBUTES.filter(a => a.type === 'date').map(a => ({ v: a.key, l: a.label }));
const nextName = (used: string[], prefix: string) => { for (const L of 'ABCDEFGHIJ') { const n = `${prefix} ${L}`; if (!used.includes(n)) return n; } return `${prefix} ${used.length + 1}`; };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function Inspector({ node, issues, stats, mode }: { node: JNode; issues: Issue[]; stats?: NodeStats; mode: string }) {
  const st = useStore();
  const j = st.cur()!;
  const d = defOf(node.data.kind)!;
  const c = node.data.config;
  const [tab, setTab] = useState<'config' | 'issues' | 'perf' | 'notes'>(mode === 'analytics' ? 'perf' : 'config');
  const up = (patch: Record<string, any>, key?: string) => st.updateConfig(node.id, patch, key);
  const Icon = d.icon; const color = catColor(d.category);
  const ro = mode !== 'build';
  const errs = issues.filter(i => i.level === 'error');
  const nodeComments = j.comments.filter(x => x.nodeId === node.id && !x.resolved).length;

  return (
    <aside className="inspector" aria-label="Step settings">
      <div className="insp-h">
        <div className="insp-title">
          <div className="jn-ic" style={{ ['--c' as any]: color }}><Icon size={18} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="jn-k" style={{ color }}>{d.label}</div>
            <input value={node.data.label} aria-label="Step name" readOnly={ro} onChange={e => st.updateNode(node.id, { label: e.target.value })} />
          </div>
          <button className="btn icon ghost" aria-label="Close step settings" onClick={() => st.select(null)}><X size={18} /></button>
        </div>
        <p className="small muted">{d.desc}</p>
        {d.isChannel && <button className="btn primary" onClick={() => st.set({ composerId: node.id })} disabled={ro}><Pencil size={15} />Edit message content</button>}
      </div>
      <div className="insp-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'config'} onClick={() => setTab('config')}>Configure</button>
        {mode === 'analytics' && <button role="tab" aria-selected={tab === 'perf'} onClick={() => setTab('perf')}>Performance</button>}
        <button role="tab" aria-selected={tab === 'issues'} onClick={() => setTab('issues')}>Checks{issues.length > 0 && <span className="n" style={errs.length ? { background: '#c81e2d', color: '#fff' } : undefined}>{issues.length}</span>}</button>
        <button role="tab" aria-selected={tab === 'notes'} onClick={() => setTab('notes')}>Notes{nodeComments > 0 && <span className="n">{nodeComments}</span>}</button>
      </div>
      <div className="insp-b">
        {tab === 'config' && (
          <fieldset disabled={ro} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 16, minWidth: 0 }}>
            {ro && <div className="callout info"><Info size={16} />Switch to Build mode to edit this step.</div>}
            <ConfigForm node={node} up={up} />
            {d.isChannel && <ChannelSettings node={node} up={up} />}
          </fieldset>
        )}
        {tab === 'perf' && stats && <Perf node={node} s={stats} />}
        {tab === 'issues' && (
          issues.length ? <div className="issue-list">{issues.map((i, k) => <div className="issue" key={k}>{i.level === 'error' ? <AlertCircle size={15} className="e" /> : <AlertTriangle size={15} className="w" />}<span>{i.msg}</span></div>)}</div>
            : <div className="callout ok"><CheckCircle2 size={16} />This step passes all checks.</div>
        )}
        {tab === 'notes' && (
          <div className="stack">
            <Field label="Internal description" hint="Visible to collaborators only — explain why this step exists." htmlFor="node-notes">
              <textarea id="node-notes" className="input" rows={4} value={node.data.notes || ''} onChange={e => st.updateNode(node.id, { notes: e.target.value })} placeholder="e.g. Threshold agreed with CRM lead on 12 Dec" />
            </Field>
            <button className="btn" onClick={() => st.set({ panel: 'comments', focusNode: node.id })}><MessagesSquare size={15} />Open comment thread{nodeComments ? ` (${nodeComments})` : ''}</button>
            <div className="small muted">Step ID <span className="mono">{node.id}</span></div>
          </div>
        )}
      </div>
    </aside>
  );
}

function Perf({ node, s }: { node: JNode; s: NodeStats }) {
  const d = defOf(node.data.kind)!;
  const rows = d.isChannel ? [
    ['Entered step', fmt(s.entered)], ['Sent', fmt(s.sent!)], ['Delivered', `${fmt(s.delivered!)} · ${pct(s.delivered! / Math.max(1, s.sent!))}`],
    ['Unique opens', `${fmt(s.opened!)} · ${pct(s.opened! / Math.max(1, s.delivered!))}`], ['Unique clicks', `${fmt(s.clicked!)} · ${pct(s.clicked! / Math.max(1, s.delivered!))}`],
    ['Conversions', `${fmt(s.converted!)} · ${pct(s.converted! / Math.max(1, s.delivered!), 2)}`], ['Revenue attributed', money(s.revenue!)], ['Bounced / failed', fmt(s.bounced!)], ['Unsubscribed', fmt(s.unsub!)],
  ] : [['Entered step', fmt(s.entered)], ['Currently in step', fmt(s.current)], ['Exited here', fmt(s.exited || 0)], ...(s.converted ? [['Converted', fmt(s.converted)]] : [])];
  const outs = d.outputs(node.data.config);
  return (
    <div className="stack">
      <div className="kpis">
        {(d.isChannel ? [['Sent', fmt(s.sent!)], ['Click rate', pct(s.clicked! / Math.max(1, s.delivered!))], ['Conversions', fmt(s.converted!)], ['Revenue', money(s.revenue!)]] : [['Entered', fmt(s.entered)], ['In step now', fmt(s.current)]]).map(([k, v]) => <div className="kpi" key={k}><span>{k}</span><b>{v}</b></div>)}
      </div>
      <div>{rows.map(([k, v]) => <div className="variant-row" style={{ gridTemplateColumns: '1fr auto' }} key={k}><span className="muted">{k}</span><span className="r b">{v}</span></div>)}</div>
      {outs.length > 1 && s.branch && (
        <div className="stack tight"><div className="sect-h">Path distribution</div>
          {outs.map(o => { const v = s.branch![o.id] || 0; return (
            <div className="frow" key={o.id}><span className="small" title={o.label} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.label.split(' · ')[0]}</span><div className="fbar"><div style={{ width: pct(v / Math.max(1, s.entered)) }} /></div><b className="small">{pct(v / Math.max(1, s.entered), 0)}</b></div>
          ); })}
        </div>
      )}
      <div className="small muted">Sample data · selected date range</div>
    </div>
  );
}

function ChannelSettings({ node, up }: { node: JNode; up: (p: any, k?: string) => void }) {
  const c = node.data.config; const j = useStore(s => s.cur())!;
  const ab = c.abTest || { enabled: false, variants: [] };
  const content = c.content?.[c.locales?.[0] || 'en'] || {};
  const field = node.data.kind === 'email' ? 'subject' : ['sms', 'whatsapp', 'chat_apps'].includes(node.data.kind) ? 'body' : node.data.kind === 'onsite' ? 'headline' : 'title';
  return (
    <>
      <div className="divider" />
      <div className="sect">
        <div className="sect-h">Message type & consent</div>
        <Seg full value={c.messageType} onChange={v => up({ messageType: v, subscriptionGroup: v === 'transactional' ? 'Trip updates (transactional)' : 'Marketing — Deals & inspiration' })} options={[{ v: 'marketing', l: 'Marketing' }, { v: 'transactional', l: 'Transactional' }]} label="Message type" />
        <Field label="Subscription group" hint={c.messageType === 'transactional' ? 'Transactional messages bypass marketing opt-outs and quiet hours.' : 'Only travelers opted in to this group receive the message.'}>
          <Select value={c.subscriptionGroup} onChange={v => up({ subscriptionGroup: v })} options={SUBSCRIPTION_GROUPS.map(s => ({ v: s, l: s }))} />
        </Field>
        <Field label="Languages" hint={`Travelers get their language; others fall back to ${j.settings.localization.defaultLocale.toUpperCase()}.`}>
          <MultiPick value={c.locales || ['en']} options={LOCALES.map(l => ({ v: l.code, l: l.label }))} onChange={v => { const content2 = { ...c.content }; v.forEach(l => { if (!content2[l]) content2[l] = structuredClone(c.content[c.locales[0]]); }); up({ locales: v.length ? v : ['en'], content: content2 }); }} placeholder="Add language" />
        </Field>
      </div>
      <div className="sect">
        <div className="sect-h">Delivery</div>
        <div>
          <ToggleRow title="Smart send time" desc="AI sends at each traveler’s most likely open hour (within 24h)" on={c.sto} onChange={v => up({ sto: v })} />
          <ToggleRow title="Respect quiet hours" desc={`${j.settings.delivery.quietStart}–${j.settings.delivery.quietEnd} traveler local time`} on={c.quietHours && c.messageType !== 'transactional'} onChange={v => up({ quietHours: v })} />
          <ToggleRow title="Respect frequency cap" desc={`Max ${j.settings.delivery.capCount} marketing messages / ${j.settings.delivery.capDays} days across journeys`} on={c.frequencyCap} onChange={v => up({ frequencyCap: v })} />
          <ToggleRow title="Fallback path if unreachable" desc="Adds an ‘Unreachable’ output for travelers without consent or a valid address" on={c.fallback} onChange={v => up({ fallback: v })} />
          <ToggleRow title="Add UTM tracking" desc="utm_source=journey&utm_campaign={{journey_name}}" on={c.utm} onChange={v => up({ utm: v })} />
        </div>
        <Field label="Conversion event for this message">
          <Select value={c.conversionEvent} onChange={v => up({ conversionEvent: v })} groups={eventGroups()} />
        </Field>
      </div>
      <div className="sect">
        <div className="sect-h">Message A/B test</div>
        <ToggleRow title={`Test ${field === 'subject' ? 'subject lines' : field === 'title' ? 'titles' : 'copy'}`} desc="Split this step’s audience between variants of the same message" on={ab.enabled}
          onChange={v => up({ abTest: { ...ab, enabled: v, variants: ab.variants.length ? ab.variants : [{ id: uid('mv'), label: 'A', value: content[field] || '', weight: 50 }, { id: uid('mv'), label: 'B', value: (content[field] || '') + ' ✈️', weight: 50 }] } })} />
        {ab.enabled && (
          <div className="stack tight">
            {ab.variants.map((v: any, i: number) => (
              <div className="rule" key={v.id}>
                <div className="row"><span className="chip sel">Variant {v.label}</span><span className="spacer" />
                  <input className="input" type="number" aria-label={`Variant ${v.label} weight`} style={{ width: 70 }} value={v.weight} onChange={e => up({ abTest: { ...ab, variants: ab.variants.map((x: any, k: number) => (k === i ? { ...x, weight: Number(e.target.value) } : x)) } }, 'abw')} /><span className="small muted">%</span>
                  {ab.variants.length > 2 && <button className="btn icon sm ghost" aria-label="Remove variant" onClick={() => up({ abTest: { ...ab, variants: ab.variants.filter((_: any, k: number) => k !== i) } })}><X size={14} /></button>}
                </div>
                <input className="input" aria-label={`Variant ${v.label} ${field}`} value={v.value} onChange={e => up({ abTest: { ...ab, variants: ab.variants.map((x: any, k: number) => (k === i ? { ...x, value: e.target.value } : x)) } }, 'abv' + i)} />
              </div>
            ))}
            <div className="row">
              <button className="btn sm" disabled={ab.variants.length >= 4} onClick={() => { const n = ab.variants.length + 1; const w = Math.floor(100 / n); up({ abTest: { ...ab, variants: [...ab.variants.map((x: any) => ({ ...x, weight: w })), { id: uid('mv'), label: 'ABCD'[n - 1], value: content[field] || '', weight: 100 - w * (n - 1) }] } }); }}><Plus size={14} />Add variant</button>
              <span className="spacer" />
              <span className={'small ' + (ab.variants.reduce((s: number, v: any) => s + Number(v.weight), 0) === 100 ? 'muted' : 'down b')}>Total {ab.variants.reduce((s: number, v: any) => s + Number(v.weight), 0)}%</span>
            </div>
            <div className="grid2">
              <Field label="Winning metric"><Select value={ab.metric} onChange={v => up({ abTest: { ...ab, metric: v } })} options={['Open rate', 'Click rate', 'Conversion rate', 'Revenue per recipient'].map(x => ({ v: x, l: x }))} /></Field>
              <Field label="Auto-pick winner after"><Select value={String(ab.autoWinnerHours)} onChange={v => up({ abTest: { ...ab, autoWinnerHours: Number(v) } })} options={[['0', 'Never (manual)'], ['6', '6 hours'], ['24', '24 hours'], ['72', '3 days'], ['168', '7 days']].map(([v, l]) => ({ v, l }))} /></Field>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Weights({ c, up, key2 = 'variants' }: { c: any; up: any; key2?: string }) {
  const colors = ['#2f5bff', '#d6336c', '#0e9f6e', '#d97706', '#7048e8', '#0c8599'];
  const sum = c[key2].reduce((s: number, v: any) => s + Number(v.weight || 0), 0);
  return (
    <div className="stack tight">
      <div className="weight-bar" aria-hidden>{c[key2].map((v: any, i: number) => <div key={v.id} style={{ width: `${(v.weight / Math.max(100, sum)) * 100}%`, background: v.control ? 'var(--faint)' : colors[i % 6] }} />)}</div>
      {c[key2].map((v: any, i: number) => (
        <div className="row" key={v.id}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: v.control ? 'var(--faint)' : colors[i % 6], flex: 'none' }} />
          <input className="input" aria-label="Variant name" value={v.name} onChange={e => up({ [key2]: c[key2].map((x: any, k: number) => (k === i ? { ...x, name: e.target.value } : x)) }, 'vn' + i)} />
          <input className="input" type="number" min={0} max={100} aria-label={`${v.name} percentage`} style={{ width: 72 }} value={v.weight} onChange={e => up({ [key2]: c[key2].map((x: any, k: number) => (k === i ? { ...x, weight: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))) } : x)) }, 'vw' + i)} />
          <span className="small muted">%</span>
          <button className="btn icon sm ghost" aria-label={`Remove ${v.name}`} disabled={c[key2].length <= 2} onClick={() => up({ [key2]: c[key2].filter((_: any, k: number) => k !== i) })}><Trash2 size={14} /></button>
        </div>
      ))}
      <div className="row">
        <button className="btn sm" disabled={c[key2].length >= 6} onClick={() => up({ [key2]: [...c[key2], { id: uid('v'), name: nextName(c[key2].map((v: any) => v.name), 'Variant'), weight: 0 }] })}><Plus size={14} />Add path</button>
        <button className="btn sm ghost" onClick={() => { const n = c[key2].length; const w = Math.floor(100 / n); up({ [key2]: c[key2].map((v: any, i: number) => ({ ...v, weight: i === n - 1 ? 100 - w * (n - 1) : w })) }); }}>Split evenly</button>
        <span className="spacer" /><span className={'small b ' + (sum === 100 ? 'up' : 'down')}>{sum}%</span>
      </div>
    </div>
  );
}

function ConfigForm({ node, up }: { node: JNode; up: (p: any, k?: string) => void }) {
  const c = node.data.config; const k = node.data.kind;
  const j = useStore(s => s.cur())!;
  const toast = useStore(s => s.toast);
  switch (k) {
    case 'trigger_segment': return (
      <>
        <Field label="Entry segment" hint={SEGMENTS.find(s => s.id === c.segment)?.desc}><Select value={c.segment} onChange={v => up({ segment: v })} options={segOpts} /></Field>
        <Field label="Exclude segments"><MultiPick value={c.exclude} options={segOpts} onChange={v => up({ exclude: v })} placeholder="Exclude segment" /></Field>
        <Field label="Entry schedule"><Seg full value={c.cadence} onChange={v => up({ cadence: v })} options={[{ v: 'once', l: 'Once' }, { v: 'daily', l: 'Daily' }, { v: 'weekly', l: 'Weekly' }, { v: 'realtime', l: 'Real-time' }]} label="Entry schedule" /></Field>
        {c.cadence === 'weekly' && <Field label="On days"><div className="row wrap" style={{ gap: 6 }}>{DAYS.map(d => <button key={d} className={'chip' + (c.days?.includes(d) ? ' sel' : '')} aria-pressed={c.days?.includes(d)} onClick={() => up({ days: c.days?.includes(d) ? c.days.filter((x: string) => x !== d) : [...(c.days || []), d] })}>{d}</button>)}</div></Field>}
        {(c.cadence === 'daily' || c.cadence === 'weekly' || c.cadence === 'once') && <Field label="Send at (traveler local time)"><input className="input" type="time" value={c.time} onChange={e => up({ time: e.target.value })} /></Field>}
        <div className="sect"><div className="sect-h">Refine audience (optional)</div><RuleBuilder group={c.filters} onChange={g => up({ filters: g }, 'filters')} /></div>
        <div className="callout info"><Info size={16} /><span>Estimated entry: <b>~{fmt((SEGMENTS.find(s => s.id === c.segment)?.size || 0) * (c.filters?.rules?.length ? 0.42 : 1))}</b> travelers {c.cadence === 'once' ? 'at launch' : 'per run (new qualifiers only)'}.</span></div>
      </>
    );
    case 'trigger_event': {
      const ev = EVENTS.find(e => e.key === c.event);
      return (
        <>
          <Field label="When a traveler does…" hint={ev ? `${ev.desc} · ~${fmt(ev.volume)} / month` : 'Pick the behaviour that starts the journey'}><Select value={c.event} onChange={v => up({ event: v, propFilters: [] })} groups={eventGroups()} placeholder="Choose an event…" /></Field>
          {c.event && <div className="sect"><div className="sect-h">Only when event properties match</div><PropFilters event={c.event} value={c.propFilters} onChange={v => up({ propFilters: v }, 'pf')} /></div>}
          <Field label="Audience filter" hint="Travelers outside this segment are ignored"><Select value={c.audience} onChange={v => up({ audience: v })} options={segOpts} /></Field>
          <div className="sect"><div className="sect-h">Additional conditions</div><RuleBuilder group={c.filters} onChange={g => up({ filters: g }, 'filters')} /></div>
          <Field label="Entry delay" hint="Useful to avoid firing on in-session behaviour"><div className="row"><input className="input" type="number" min={0} value={c.delayMins} onChange={e => up({ delayMins: Number(e.target.value) })} style={{ width: 90 }} /><span className="small muted">minutes after the event</span></div></Field>
        </>
      );
    }
    case 'trigger_date': return (
      <>
        <Field label="Date attribute"><Select value={c.attribute} onChange={v => up({ attribute: v })} options={dateAttrs} /></Field>
        <div className="grid2">
          <Field label="Offset"><div className="row"><input className="input" type="number" min={0} value={c.offset} onChange={e => up({ offset: Number(e.target.value) })} /><span className="small muted">days</span></div></Field>
          <Field label="Direction"><Select value={c.direction} onChange={v => up({ direction: v })} options={[{ v: 'before', l: 'before' }, { v: 'after', l: 'after' }]} /></Field>
        </div>
        <Field label="At (traveler local time)"><input className="input" type="time" value={c.time} onChange={e => up({ time: e.target.value })} /></Field>
        <ToggleRow title="Repeat every year" desc="For birthdays and anniversaries" on={c.recurring} onChange={v => up({ recurring: v })} />
      </>
    );
    case 'trigger_audience_change': return (
      <>
        <Field label="Segment"><Select value={c.segment} onChange={v => up({ segment: v })} options={segOpts} /></Field>
        <Field label="Trigger when traveler"><Seg full value={c.change} onChange={v => up({ change: v })} options={[{ v: 'enters', l: 'Enters' }, { v: 'exits', l: 'Exits' }]} /></Field>
      </>
    );
    case 'trigger_geo': return (
      <>
        <Field label="Place type"><Select value={c.placeType} onChange={v => up({ placeType: v })} options={['Airport', 'City centre', 'Property', 'Train station'].map(x => ({ v: x, l: x }))} /></Field>
        <Field label="Which place"><Select value={c.match} onChange={v => up({ match: v })} options={['Destination of upcoming trip', 'Any destination in catalog', 'Home city'].map(x => ({ v: x, l: x }))} /></Field>
        <div className="grid2">
          <Field label="Radius (km)"><input className="input" type="number" min={0.1} step={0.1} value={c.radius} onChange={e => up({ radius: Number(e.target.value) })} /></Field>
          <Field label="Dwell time (min)"><input className="input" type="number" min={0} value={c.dwellMins} onChange={e => up({ dwellMins: Number(e.target.value) })} /></Field>
        </div>
        <div className="callout info"><Info size={16} />Requires the app with background location permission. Travelers without permission never enter.</div>
      </>
    );
    case 'trigger_api': {
      const curl = `curl -X POST https://api.example-ota.com${c.endpoint.replace('{journey_id}', j.id)} \\\n  -H "Authorization: Bearer $API_KEY" \\\n  -d '{"user_id":"u_123","booking_id":"BK-1"}'`;
      return (
        <>
          <Field label="Endpoint"><div className="code">POST {c.endpoint.replace('{journey_id}', j.id)}</div></Field>
          <Field label="Example request" right={<button className="btn sm ghost" onClick={() => { navigator.clipboard?.writeText(curl).then(() => toast('Copied to clipboard'), () => toast('Copy blocked by browser', 'err')); }}><Copy size={13} />Copy</button>}><div className="code">{curl}</div></Field>
          <Field label="Payload schema" hint="Fields are available as {{api.field}} in later steps"><textarea className="input mono" rows={6} value={c.schema} onChange={e => up({ schema: e.target.value })} /></Field>
        </>
      );
    }
    case 'ads': return (
      <>
        <Field label="Action"><Seg full value={c.action} onChange={v => up({ action: v })} options={[{ v: 'add', l: 'Add to audience' }, { v: 'remove', l: 'Remove from audience' }]} /></Field>
        <Field label="Platforms"><MultiPick value={c.platforms} options={AD_PLATFORMS.map(p => ({ v: p, l: p }))} onChange={v => up({ platforms: v })} placeholder="Add platform" /></Field>
        <Field label="Audience name"><input className="input" value={c.audienceName} onChange={e => up({ audienceName: e.target.value })} /></Field>
        <Field label="Auto-remove after (days)" hint="Keeps retargeting audiences fresh; 0 = never"><input className="input" type="number" min={0} value={c.removeAfterDays} onChange={e => up({ removeAfterDays: Number(e.target.value) })} /></Field>
        <div className="callout info"><Info size={16} />Identifiers are hashed (SHA-256) before sync. Only travelers with ad-personalisation consent are sent.</div>
      </>
    );
    case 'delay': return (
      <>
        <Field label="Wait"><Seg full value={c.mode} onChange={v => up({ mode: v })} options={[{ v: 'duration', l: 'For a duration' }, { v: 'until_attr', l: 'Relative to date' }, { v: 'until_time', l: 'Until time' }]} /></Field>
        {c.mode === 'duration' && <div className="grid2">
          <Field label="Amount"><input className="input" type="number" min={1} value={c.amount} onChange={e => up({ amount: Number(e.target.value) })} /></Field>
          <Field label="Unit"><Select value={c.unit} onChange={v => up({ unit: v })} options={['minutes', 'hours', 'days', 'weeks'].map(x => ({ v: x, l: x }))} /></Field>
        </div>}
        {c.mode === 'until_attr' && <>
          <div className="grid3">
            <Field label="Days"><input className="input" type="number" min={0} value={c.offset} onChange={e => up({ offset: Number(e.target.value) })} /></Field>
            <Field label="Direction"><Select value={c.direction} onChange={v => up({ direction: v })} options={[{ v: 'before', l: 'before' }, { v: 'after', l: 'after' }]} /></Field>
            <Field label="At"><input className="input" type="time" value={c.time} onChange={e => up({ time: e.target.value })} /></Field>
          </div>
          <Field label="Date attribute"><Select value={c.attribute} onChange={v => up({ attribute: v })} options={dateAttrs} /></Field>
          <div className="hint">If the date has already passed, travelers continue immediately.</div>
        </>}
        {c.mode === 'until_time' && <>
          <Field label="Time (traveler local)"><input className="input" type="time" value={c.time} onChange={e => up({ time: e.target.value })} /></Field>
          <Field label="Only on (optional)"><div className="row wrap" style={{ gap: 6 }}>{DAYS.map(d => <button key={d} className={'chip' + (c.weekdays?.includes(d) ? ' sel' : '')} aria-pressed={c.weekdays?.includes(d)} onClick={() => up({ weekdays: c.weekdays?.includes(d) ? c.weekdays.filter((x: string) => x !== d) : [...(c.weekdays || []), d] })}>{d}</button>)}</div></Field>
        </>}
        <ToggleRow title="Intelligent timing" desc="Extend the wait by up to 24h to reach each traveler at their best engagement hour" on={c.intelligent} onChange={v => up({ intelligent: v })} />
      </>
    );
    case 'wait_event': return (
      <>
        <Field label="Wait until traveler does…"><Select value={c.event} onChange={v => up({ event: v, propFilters: [] })} groups={eventGroups()} placeholder="Choose an event…" /></Field>
        {c.event && <PropFilters event={c.event} value={c.propFilters} onChange={v => up({ propFilters: v }, 'pf')} />}
        <div className="grid2">
          <Field label="Time out after"><input className="input" type="number" min={1} value={c.timeout} onChange={e => up({ timeout: Number(e.target.value) })} /></Field>
          <Field label="Unit"><Select value={c.unit} onChange={v => up({ unit: v })} options={['minutes', 'hours', 'days', 'weeks'].map(x => ({ v: x, l: x }))} /></Field>
        </div>
        <div className="callout info"><Info size={16} />Travelers who do “{eventLabel(c.event)}” leave through <b>Event happened</b> immediately; the rest leave through <b>Timed out</b>.</div>
      </>
    );
    case 'throttle': return (
      <>
        <Field label="Max travelers per hour"><input className="input" type="number" min={1} value={c.perHour} onChange={e => up({ perHour: Number(e.target.value) })} /></Field>
        <Field label="When the limit is reached"><Seg full value={c.overflow} onChange={v => up({ overflow: v })} options={[{ v: 'queue', l: 'Queue for next hour' }, { v: 'exit', l: 'Exit the journey' }]} /></Field>
      </>
    );
    case 'jump': {
      const targets = j.nodes.filter(n => n.type === 'journey' && n.id !== node.id && !defOf(n.data.kind)?.isEntry);
      return (
        <>
          <Field label="Jump to step" hint="Shown as a dashed amber arrow on the canvas"><Select value={c.target} onChange={v => up({ target: v })} options={targets.map(n => ({ v: n.id, l: n.data.label }))} placeholder="Choose a step…" /></Field>
          <Field label="Max loops per traveler"><input className="input" type="number" min={1} max={20} value={c.maxLoops} onChange={e => up({ maxLoops: Number(e.target.value) })} /></Field>
        </>
      );
    }
    case 'condition': return (
      <>
        <RuleBuilder group={c.rules} onChange={g => up({ rules: g }, 'rules')} />
        <div className="callout info"><Info size={16} /><span>Travelers matching go down <b style={{ color: 'var(--ok)' }}>Yes</b>, everyone else down <b style={{ color: 'var(--err)' }}>No</b>. Evaluated when each traveler reaches this step.</span></div>
        <div className="small muted">Plain English: {describeGroup(c.rules)}</div>
      </>
    );
    case 'multi_split': return (
      <>
        <div className="hint">Paths are checked top to bottom; travelers take the first path they match.</div>
        {c.branches.map((b: any, i: number) => (
          <div className="branch-card" key={b.id}>
            <div className="bh">
              <span className="chip">{i + 1}</span>
              <input className="input" aria-label="Path name" value={b.name} onChange={e => up({ branches: c.branches.map((x: any, k: number) => (k === i ? { ...x, name: e.target.value } : x)) }, 'bn' + i)} />
              <button className="btn icon sm ghost" aria-label="Move path up" disabled={i === 0} onClick={() => { const a = [...c.branches];[a[i - 1], a[i]] = [a[i], a[i - 1]]; up({ branches: a }); }}><ArrowUp size={14} /></button>
              <button className="btn icon sm ghost" aria-label="Move path down" disabled={i === c.branches.length - 1} onClick={() => { const a = [...c.branches];[a[i + 1], a[i]] = [a[i], a[i + 1]]; up({ branches: a }); }}><ArrowDown size={14} /></button>
              <button className="btn icon sm ghost" aria-label="Remove path" disabled={c.branches.length <= 1} onClick={() => up({ branches: c.branches.filter((_: any, k: number) => k !== i) })}><Trash2 size={14} /></button>
            </div>
            <RuleBuilder group={b.rules} onChange={g => up({ branches: c.branches.map((x: any, k: number) => (k === i ? { ...x, rules: g } : x)) }, 'br' + i)} />
          </div>
        ))}
        <button className="btn sm" disabled={c.branches.length >= 8} onClick={() => up({ branches: [...c.branches, { id: uid('br'), name: `Path ${c.branches.length + 1}`, rules: { id: uid('g'), combinator: 'and', rules: [] } }] })} style={{ justifySelf: 'start' }}><Plus size={14} />Add path</button>
        <ToggleRow title="“Everyone else” path" desc="Catch travelers who match no path; off = they exit" on={c.everyoneElse} onChange={v => up({ everyoneElse: v })} />
      </>
    );
    case 'ab_split': return (
      <>
        <Weights c={c} up={up} />
        <div className="stack tight">{c.variants.map((v: any, i: number) => (
          <label className="row small" key={v.id}><input type="checkbox" checked={!!v.control} onChange={e => up({ variants: c.variants.map((x: any, k: number) => (k === i ? { ...x, control: e.target.checked } : x)) })} />Treat “{v.name}” as control (no messages, measures lift)</label>
        ))}</div>
        <ToggleRow title="Sticky assignment" desc="Re-entering travelers keep their original path" on={c.sticky} onChange={v => up({ sticky: v })} />
      </>
    );
    case 'experiment': return (
      <>
        <Field label="Paths">
          <div className="stack tight">{c.variants.map((v: any, i: number) => (
            <div className="row" key={v.id}><input className="input" aria-label="Path name" value={v.name} onChange={e => up({ variants: c.variants.map((x: any, k: number) => (k === i ? { ...x, name: e.target.value } : x)) }, 'en' + i)} />
              <button className="btn icon sm ghost" aria-label="Remove path" disabled={c.variants.length <= 2} onClick={() => up({ variants: c.variants.filter((_: any, k: number) => k !== i) })}><Trash2 size={14} /></button></div>
          ))}
            <button className="btn sm" style={{ justifySelf: 'start' }} disabled={c.variants.length >= 5} onClick={() => up({ variants: [...c.variants, { id: uid('v'), name: nextName(c.variants.map((v: any) => v.name), 'Path') }] })}><Plus size={14} />Add path</button></div>
        </Field>
        <Field label="Optimise for"><Select value={c.metric} onChange={v => up({ metric: v })} options={['Booking conversion', 'Revenue per traveler', 'Click rate', 'Ancillary attach rate', 'Review submitted'].map(x => ({ v: x, l: x }))} /></Field>
        <Field label="Strategy"><Seg full value={c.mode} onChange={v => up({ mode: v })} options={[{ v: 'winner', l: 'Pick a winner' }, { v: 'bandit', l: 'Multi-armed bandit' }]} /></Field>
        {c.mode === 'winner' ? <div className="grid2">
          <Field label="Confidence"><Select value={String(c.confidence)} onChange={v => up({ confidence: Number(v) })} options={['90', '95', '99'].map(x => ({ v: x, l: x + '%' }))} /></Field>
          <Field label="Minimum runtime"><div className="row"><input className="input" type="number" min={1} value={c.minDays} onChange={e => up({ minDays: Number(e.target.value) })} /><span className="small muted">days</span></div></Field>
        </div> : <div className="callout info"><Sparkles size={16} />Traffic shifts continuously toward better-performing paths while still exploring.</div>}
      </>
    );
    case 'predictive_split': {
      const m = PREDICTIVE.find(p => p.key === c.model)!;
      return (
        <>
          <Field label="Model"><Select value={c.model} onChange={v => up({ model: v })} options={PREDICTIVE.map(p => ({ v: p.key, l: p.label }))} /></Field>
          <div className="optlist">{m.buckets.map((b, i) => <div className="opt" key={b}><span className="pill st-scheduled">{b}</span><span className="ot"><span>{['Most likely', 'Moderately likely', 'Least likely'][i] || ''} — about {[20, 35, 45][i]}% of travelers</span></span></div>)}</div>
          <div className="callout info"><Sparkles size={16} />Model trained on 24 months of search, booking and engagement data. Scores refresh daily at 02:00 UTC. Model AUC 0.81 (sample).</div>
        </>
      );
    }
    case 'channel_optimizer': {
      const chans = NODE_DEFS.filter(d => d.isChannel && d.kind !== 'onsite').map(d => ({ v: d.kind, l: d.label }));
      return (
        <>
          <Field label="Candidate channels" hint="Each becomes an output path"><MultiPick value={c.channels} options={chans} onChange={v => up({ channels: v })} placeholder="Add channel" /></Field>
          <Field label="Choose by"><Select value={c.basis} onChange={v => up({ basis: v })} options={['Engagement history (AI)', 'Most recently engaged channel', 'Lowest cost reachable channel', 'Fixed priority order'].map(x => ({ v: x, l: x }))} /></Field>
          <ToggleRow title="Only reachable channels" desc="Skip channels without consent or a valid address" on={c.requireReachable} onChange={v => up({ requireReachable: v })} />
        </>
      );
    }
    case 'recommendation': return (
      <>
        <Field label="Strategy"><Select value={c.strategy} onChange={v => up({ strategy: v })} options={RECO_STRATEGIES.map(x => ({ v: x, l: x }))} /></Field>
        <div className="grid2">
          <Field label="Number of items"><input className="input" type="number" min={1} max={12} value={c.count} onChange={e => up({ count: Number(e.target.value) })} /></Field>
          <Field label="Save as"><input className="input mono" value={c.saveAs} onChange={e => up({ saveAs: e.target.value.replace(/\W/g, '_') })} /></Field>
        </div>
        <Field label="Catalog filters"><MultiPick value={c.filters} options={['Free cancellation', 'Review score 8+', 'Breakfast included', 'Pet friendly', 'Family rooms', 'Within budget', 'Available on searched dates'].map(x => ({ v: x, l: x }))} onChange={v => up({ filters: v })} placeholder="Add filter" /></Field>
        <div className="code">{`{% for hotel in context.${c.saveAs} %}\n  {{ hotel.name }} — {{ hotel.price | money }}\n{% endfor %}`}</div>
      </>
    );
    case 'update_profile': return (
      <>
        {c.updates.map((u: any, i: number) => (
          <div className="rule" key={i}>
            <button className="btn icon sm ghost rx" aria-label="Remove update" onClick={() => up({ updates: c.updates.filter((_: any, k: number) => k !== i) })}><X size={14} /></button>
            <div className="grid2" style={{ paddingRight: 30 }}>
              <Select label="Update action" value={u.op} onChange={v => up({ updates: c.updates.map((x: any, k: number) => (k === i ? { ...x, op: v } : x)) })} options={[{ v: 'set', l: 'Set' }, { v: 'increment', l: 'Increment' }, { v: 'clear', l: 'Clear' }, { v: 'tag', l: 'Add tag' }]} />
              {u.op !== 'tag' && <Select label="Attribute" value={u.attribute} onChange={v => up({ updates: c.updates.map((x: any, k: number) => (k === i ? { ...x, attribute: v } : x)) })} options={ATTRIBUTES.map(a => ({ v: a.key, l: a.label }))} />}
            </div>
            {u.op !== 'clear' && <input className="input" aria-label="Value" placeholder={u.op === 'tag' ? 'Tag name' : 'Value or {{liquid}}'} value={u.value} onChange={e => up({ updates: c.updates.map((x: any, k: number) => (k === i ? { ...x, value: e.target.value } : x)) }, 'uv' + i)} />}
          </div>
        ))}
        <button className="btn sm" style={{ justifySelf: 'start' }} onClick={() => up({ updates: [...c.updates, { attribute: 'travel_persona', op: 'set', value: '' }] })}><Plus size={14} />Add update</button>
      </>
    );
    case 'add_to_segment': return (
      <>
        <Field label="Action"><Seg full value={c.action} onChange={v => up({ action: v })} options={[{ v: 'add', l: 'Add to list' }, { v: 'remove', l: 'Remove from list' }]} /></Field>
        <Field label="List name"><input className="input" value={c.list} onChange={e => up({ list: e.target.value })} /></Field>
      </>
    );
    case 'voucher': return (
      <>
        <Field label="Voucher pool"><Select value={c.pool} onChange={v => up({ pool: v })} options={VOUCHER_POOLS.map(x => ({ v: x, l: x }))} /></Field>
        <div className="grid2">
          <Field label="Expires after (days)"><input className="input" type="number" min={1} value={c.expiryDays} onChange={e => up({ expiryDays: Number(e.target.value) })} /></Field>
          <Field label="Save as"><input className="input mono" value={c.saveAs} onChange={e => up({ saveAs: e.target.value.replace(/\W/g, '_') })} /></Field>
        </div>
        <Field label="If the pool runs out"><Seg full value={c.onEmpty} onChange={v => up({ onEmpty: v })} options={[{ v: 'continue', l: 'Continue without code' }, { v: 'exit', l: 'Exit traveler' }]} /></Field>
        <div className="callout warn"><AlertTriangle size={16} />Pool has 18,240 unused codes left (sample) — enough for ~6 weeks at the current rate.</div>
      </>
    );
    case 'loyalty': return (
      <>
        <Field label="Reward type"><Seg full value={c.type} onChange={v => up({ type: v })} options={[{ v: 'points', l: 'Points' }, { v: 'credit', l: 'Travel credit' }, { v: 'tier', l: 'Tier upgrade' }]} /></Field>
        {c.type !== 'tier' && <Field label={c.type === 'points' ? 'Points' : 'Credit amount (€)'}><input className="input" type="number" min={1} value={c.amount} onChange={e => up({ amount: Number(e.target.value) })} /></Field>}
        <Field label="Reason (shown in loyalty history)"><input className="input" value={c.reason} onChange={e => up({ reason: e.target.value })} /></Field>
      </>
    );
    case 'webhook': return (
      <>
        <div className="row"><div style={{ width: 110 }}><Select label="HTTP method" value={c.method} onChange={v => up({ method: v })} options={['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(x => ({ v: x, l: x }))} /></div><input className="input mono" aria-label="Request URL" value={c.url} onChange={e => up({ url: e.target.value })} /></div>
        <Field label="Headers"><textarea className="input mono" rows={2} value={c.headers} onChange={e => up({ headers: e.target.value })} /></Field>
        {c.method !== 'GET' && <Field label="Body (Liquid supported)"><textarea className="input mono" rows={5} value={c.body} onChange={e => up({ body: e.target.value })} /></Field>}
        <div className="grid2">
          <Field label="Retries"><input className="input" type="number" min={0} max={10} value={c.retries} onChange={e => up({ retries: Number(e.target.value) })} /></Field>
          <Field label="Save response as"><input className="input mono" placeholder="optional" value={c.saveAs} onChange={e => up({ saveAs: e.target.value.replace(/\W/g, '_') })} /></Field>
        </div>
        <button className="btn sm" style={{ justifySelf: 'start' }} onClick={() => toast(/^https:\/\//.test(c.url) ? 'Test request: 200 OK in 142 ms (sample)' : 'URL must start with https://', /^https:\/\//.test(c.url) ? 'ok' : 'err')}><Wand2 size={14} />Send test request</button>
      </>
    );
    case 'data_lookup': return (
      <>
        <Field label="Source"><Select value={c.source} onChange={v => up({ source: v })} options={['Destination weather forecast', 'Live booking details', 'Property catalog', 'Flight status', 'Local events calendar', 'Loyalty balance'].map(x => ({ v: x, l: x }))} /></Field>
        <Field label="Save as"><input className="input mono" value={c.saveAs} onChange={e => up({ saveAs: e.target.value.replace(/\W/g, '_') })} /></Field>
        <div className="code">{`{{ context.${c.saveAs}.summary }}  → "Sunny, 19°C"`}</div>
      </>
    );
    case 'agent_task': return (
      <>
        <Field label="Destination"><Select value={c.destination} onChange={v => up({ destination: v })} options={['Slack #vip-travelers', 'Microsoft Teams — CRM', 'Salesforce task', 'Zendesk — Guest relations', 'Email digest to team'].map(x => ({ v: x, l: x }))} /></Field>
        <Field label="Assignee / queue"><input className="input" value={c.assignee} onChange={e => up({ assignee: e.target.value })} /></Field>
        <Field label="Message"><textarea className="input" rows={3} value={c.message} onChange={e => up({ message: e.target.value })} /></Field>
      </>
    );
    case 'goal': return (
      <>
        <Field label="Goal name"><input className="input" value={c.name} onChange={e => up({ name: e.target.value })} /></Field>
        <Field label="Conversion event"><Select value={c.event} onChange={v => up({ event: v })} groups={eventGroups()} /></Field>
        <Field label="Conversion window"><div className="row"><input className="input" type="number" min={1} value={c.windowDays} onChange={e => up({ windowDays: Number(e.target.value) })} style={{ width: 90 }} /><span className="small muted">days after entering the journey</span></div></Field>
        <ToggleRow title="Exit travelers who reach this goal" desc="Stops further messages once they convert" on={c.exit} onChange={v => up({ exit: v })} />
      </>
    );
    case 'move_journey': {
      const all = useStore.getState().journeys.filter(x => x.id !== j.id && x.status !== 'archived');
      return (
        <>
          <Field label="Move travelers into"><Select value={c.target} onChange={v => up({ target: v, targetName: all.find(x => x.id === v)?.name })} options={all.map(x => ({ v: x.id, l: `${x.name} (${x.status.replace('_', ' ')})` }))} placeholder="Choose a journey…" /></Field>
          <ToggleRow title="Carry journey context over" desc="Vouchers, recommendations and API data stay available as {{context.*}}" on={c.keepContext} onChange={v => up({ keepContext: v })} />
          <div className="callout info"><Info size={16} />Travelers exit this journey and enter the target at its first step, still subject to its entry and re-entry rules.</div>
        </>
      );
    }
    case 'wallet': return (
      <>
        <Field label="Action"><Seg full value={c.action} onChange={v => up({ action: v })} options={[{ v: 'create', l: 'Create pass' }, { v: 'update', l: 'Update pass' }]} /></Field>
        <Field label="Pass type"><Select value={c.passType} onChange={v => up({ passType: v })} options={['Booking confirmation', 'Boarding pass', 'Loyalty card', 'Voucher'].map(x => ({ v: x, l: x }))} /></Field>
        <Field label="Fields shown on the pass"><MultiPick value={c.fields} options={['Check-in date', 'Check-out date', 'Property address', 'Booking ID', 'Guests', 'Voucher code', 'Loyalty tier', 'QR code'].map(x => ({ v: x, l: x }))} onChange={v => up({ fields: v })} placeholder="Add field" /></Field>
        <ToggleRow title="Notify on update" desc="Shows a lock-screen notification when the pass changes" on={c.notify} onChange={v => up({ notify: v })} />
      </>
    );
    case 'exit': return <Field label="Exit reason (for reporting)"><Select value={c.reason} onChange={v => up({ reason: v })} options={['Completed', 'Converted', 'Control group', 'No booking', 'Not eligible', 'Recovery sequence finished', 'Trip started', 'Not pay-later'].map(x => ({ v: x, l: x }))} /></Field>;
  }
  return null;
}
