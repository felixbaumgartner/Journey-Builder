import { Plus, X, Layers } from 'lucide-react';
import type { Rule, RuleGroup } from '../lib/types';
import { isGroup } from '../lib/types';
import { ATTRIBUTES, EVENTS, SEGMENTS, PREDICTIVE, fmt } from '../lib/data';
import { rule as mkRule, uid } from '../lib/catalog';
import { Select, MenuButton } from './ui';

const OPS: Record<string, { v: string; l: string }[]> = {
  string: [{ v: 'is', l: 'is' }, { v: 'is_not', l: 'is not' }, { v: 'contains', l: 'contains' }, { v: 'not_contains', l: 'does not contain' }, { v: 'starts', l: 'starts with' }, { v: 'one_of', l: 'is one of' }, { v: 'exists', l: 'exists' }, { v: 'not_exists', l: 'does not exist' }],
  enum: [{ v: 'is', l: 'is' }, { v: 'is_not', l: 'is not' }, { v: 'one_of', l: 'is one of' }, { v: 'exists', l: 'exists' }],
  number: [{ v: 'eq', l: '=' }, { v: 'neq', l: '≠' }, { v: 'gt', l: '>' }, { v: 'gte', l: '≥' }, { v: 'lt', l: '<' }, { v: 'lte', l: '≤' }, { v: 'between', l: 'between' }, { v: 'exists', l: 'exists' }],
  boolean: [{ v: 'is_true', l: 'is true' }, { v: 'is_false', l: 'is false' }],
  date: [{ v: 'next_days', l: 'is in the next' }, { v: 'last_days', l: 'is in the last' }, { v: 'more_than_days_ago', l: 'is more than … ago' }, { v: 'before', l: 'is before' }, { v: 'after', l: 'is after' }, { v: 'today', l: 'is today' }, { v: 'anniversary_today', l: 'anniversary is today' }, { v: 'exists', l: 'exists' }],
};
OPS.currency = OPS.number;
const NO_VALUE = ['exists', 'not_exists', 'is_true', 'is_false', 'today', 'anniversary_today'];

const attrGroups = () => {
  const g: Record<string, { v: string; l: string }[]> = {};
  ATTRIBUTES.forEach(a => (g[a.group] ||= []).push({ v: a.key, l: a.label }));
  return Object.entries(g).map(([k, items]) => ({ g: k, items }));
};
export const eventGroups = () => {
  const g: Record<string, { v: string; l: string }[]> = {};
  EVENTS.forEach(e => (g[e.group] ||= []).push({ v: e.key, l: e.label }));
  return Object.entries(g).map(([k, items]) => ({ g: k, items }));
};

export function ValueInput({ type, options, value, onChange, label, value2, onChange2, op }: { type: string; options?: string[]; value: any; onChange: (v: any) => void; label: string; value2?: any; onChange2?: (v: any) => void; op: string }) {
  if (NO_VALUE.includes(op)) return null;
  if (['next_days', 'last_days', 'more_than_days_ago'].includes(op)) return <div className="row"><input className="input" type="number" min={0} aria-label={label} value={value ?? ''} onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))} style={{ width: 90 }} /><span className="small muted">days</span></div>;
  if (op === 'between') return <div className="row"><input className="input" type="number" aria-label={label + ' from'} value={value ?? ''} onChange={e => onChange(Number(e.target.value))} /><span className="small muted">and</span><input className="input" type="number" aria-label={label + ' to'} value={value2 ?? ''} onChange={e => onChange2?.(Number(e.target.value))} /></div>;
  if (type === 'enum' && options && op !== 'one_of') return <Select label={label} value={value} onChange={onChange} options={options.map(o => ({ v: o, l: o }))} placeholder="Choose…" />;
  if (type === 'date') return <input className="input" type="date" aria-label={label} value={value ?? ''} onChange={e => onChange(e.target.value)} />;
  if (type === 'number' || type === 'currency') return <input className="input" type="number" aria-label={label} value={value ?? ''} onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))} />;
  if (type === 'boolean') return <Select label={label} value={String(value)} onChange={v => onChange(v)} options={[{ v: 'true', l: 'true' }, { v: 'false', l: 'false' }]} />;
  return <input className="input" aria-label={label} placeholder={op === 'one_of' ? 'Comma-separated values' : 'Value'} value={Array.isArray(value) ? value.join(', ') : value ?? ''} onChange={e => onChange(e.target.value)} />;
}

export function PropFilters({ event, value, onChange }: { event: string; value: { prop: string; op: string; value: any }[]; onChange: (v: any[]) => void }) {
  const ev = EVENTS.find(e => e.key === event);
  if (!ev) return null;
  return (
    <div className="stack tight">
      {value.map((f, i) => {
        const p = ev.props.find(x => x.key === f.prop) || ev.props[0];
        const type = p?.type || 'string';
        return (
          <div className="rule" key={i}>
            <button className="btn icon sm ghost rx" aria-label="Remove filter" onClick={() => onChange(value.filter((_, k) => k !== i))}><X size={14} /></button>
            <div className="grid2" style={{ paddingRight: 30 }}>
              <Select label="Event property" value={f.prop} onChange={v => onChange(value.map((x, k) => (k === i ? { ...x, prop: v, op: (OPS[ev.props.find(pp => pp.key === v)?.type || 'string'] || OPS.string)[0].v, value: '' } : x)))} options={ev.props.map(pp => ({ v: pp.key, l: pp.label }))} />
              <Select label="Comparison" value={f.op} onChange={v => onChange(value.map((x, k) => (k === i ? { ...x, op: v } : x)))} options={OPS[type] || OPS.string} />
            </div>
            <ValueInput type={type} options={p?.options} op={f.op} value={f.value} label={p?.label || 'Value'} onChange={v => onChange(value.map((x, k) => (k === i ? { ...x, value: v } : x)))} />
          </div>
        );
      })}
      <button className="btn sm" style={{ justifySelf: 'start' }} onClick={() => onChange([...value, { prop: ev.props[0].key, op: (OPS[ev.props[0].type] || OPS.string)[0].v, value: '' }])}><Plus size={14} />Add property filter</button>
    </div>
  );
}

function RuleRow({ r, onChange, onRemove }: { r: Rule; onChange: (r: Rule) => void; onRemove: () => void }) {
  const attr = ATTRIBUTES.find(a => a.key === r.field);
  const setSrc = (source: Rule['source']) => {
    if (source === r.source) return;
    const defaults: Record<string, Partial<Rule>> = {
      attribute: { field: 'loyalty_tier', op: 'is', value: '' }, event: { field: 'booking_confirmed', op: 'did', within: 30, value: '' }, segment: { field: 'segment', op: 'in', value: 'seg_hv' },
      predictive: { field: 'booking_propensity', op: 'is', value: 'High' }, engagement: { field: '', op: 'opened', value: '' },
    };
    onChange({ ...r, source, propFilters: [], ...defaults[source] } as Rule);
  };
  return (
    <div className="rule">
      <button className="btn icon sm ghost rx" aria-label="Remove condition" onClick={onRemove}><X size={14} /></button>
      <div className="rule-src" role="group" aria-label="Condition type">
        {(['attribute', 'event', 'segment', 'predictive', 'engagement'] as const).map(s => <button key={s} aria-pressed={r.source === s} onClick={() => setSrc(s)}>{s === 'attribute' ? 'Profile' : s === 'event' ? 'Behaviour' : s === 'segment' ? 'Segment' : s === 'predictive' ? 'Prediction' : 'Engagement'}</button>)}
      </div>
      {r.source === 'attribute' && <>
        <div className="grid2">
          <Select label="Attribute" value={r.field} onChange={v => { const a = ATTRIBUTES.find(x => x.key === v)!; onChange({ ...r, field: v, op: OPS[a.type][0].v, value: '' }); }} groups={attrGroups()} placeholder="Attribute…" />
          <Select label="Comparison" value={r.op} onChange={v => onChange({ ...r, op: v })} options={OPS[attr?.type || 'string']} />
        </div>
        <ValueInput type={attr?.type || 'string'} options={attr?.options} op={r.op} value={r.value} value2={r.value2} label={attr?.label || 'Value'} onChange={v => onChange({ ...r, value: v })} onChange2={v => onChange({ ...r, value2: v })} />
      </>}
      {r.source === 'event' && <>
        <div className="grid2">
          <Select label="Behaviour condition" value={r.op} onChange={v => onChange({ ...r, op: v })} options={[{ v: 'did', l: 'Has done' }, { v: 'did_not', l: 'Has not done' }, { v: 'count_gte', l: 'Done at least' }]} />
          <Select label="Event" value={r.field} onChange={v => onChange({ ...r, field: v, propFilters: [] })} groups={eventGroups()} placeholder="Event…" />
        </div>
        <div className="row small muted">{r.op === 'count_gte' && <><input className="input" type="number" min={1} aria-label="Times" value={r.value || 1} onChange={e => onChange({ ...r, value: Number(e.target.value) })} style={{ width: 70 }} />times</>} in the last <input className="input" type="number" min={1} aria-label="Within days" value={r.within || ''} placeholder="∞" onChange={e => onChange({ ...r, within: Number(e.target.value) || undefined })} style={{ width: 70 }} /> days</div>
        <PropFilters event={r.field} value={r.propFilters || []} onChange={v => onChange({ ...r, propFilters: v })} />
      </>}
      {r.source === 'segment' && <div className="grid2">
        <Select label="Membership" value={r.op} onChange={v => onChange({ ...r, op: v })} options={[{ v: 'in', l: 'Is in' }, { v: 'not_in', l: 'Is not in' }]} />
        <Select label="Segment" value={r.value} onChange={v => onChange({ ...r, value: v })} options={SEGMENTS.map(s => ({ v: s.id, l: `${s.name} (${fmt(s.size)})` }))} placeholder="Segment…" />
      </div>}
      {r.source === 'predictive' && <div className="grid2">
        <Select label="Prediction model" value={r.field} onChange={v => onChange({ ...r, field: v, value: PREDICTIVE.find(p => p.key === v)!.buckets[0] })} options={PREDICTIVE.map(p => ({ v: p.key, l: p.label }))} />
        <Select label="Prediction bucket" value={r.value} onChange={v => onChange({ ...r, value: v })} options={(PREDICTIVE.find(p => p.key === r.field)?.buckets || []).map(b => ({ v: b, l: b }))} />
      </div>}
      {r.source === 'engagement' && <div className="grid2">
        <Select label="Engagement" value={r.op} onChange={v => onChange({ ...r, op: v })} options={[{ v: 'opened', l: 'Opened' }, { v: 'clicked', l: 'Clicked' }, { v: 'not_opened', l: 'Did not open' }, { v: 'not_clicked', l: 'Did not click' }, { v: 'converted', l: 'Converted from' }]} />
        <input className="input" aria-label="Message step name" placeholder="Previous message" value={r.field} onChange={e => onChange({ ...r, field: e.target.value })} />
      </div>}
    </div>
  );
}

export function RuleBuilder({ group, onChange, depth = 0 }: { group: RuleGroup; onChange: (g: RuleGroup) => void; depth?: number }) {
  const g = group || { id: uid('g'), combinator: 'and', rules: [] };
  const upd = (i: number, r: Rule | RuleGroup) => onChange({ ...g, rules: g.rules.map((x, k) => (k === i ? r : x)) });
  const rm = (i: number) => onChange({ ...g, rules: g.rules.filter((_, k) => k !== i) });
  const add = (src: Rule['source']) => {
    const d: Record<string, Partial<Rule>> = { attribute: { field: 'loyalty_tier', op: 'is', value: '' }, event: { source: 'event', field: 'booking_confirmed', op: 'did', within: 30 }, segment: { source: 'segment', field: 'segment', op: 'in', value: 'seg_hv' }, predictive: { source: 'predictive', field: 'booking_propensity', op: 'is', value: 'High' }, engagement: { source: 'engagement', field: '', op: 'opened' } };
    onChange({ ...g, rules: [...g.rules, mkRule({ source: src, ...d[src] })] });
  };
  return (
    <div className="rg">
      <div className="rg-h">
        <span className="small muted">Match</span>
        <div className="seg" role="group" aria-label="Match all or any">
          <button aria-pressed={g.combinator === 'and'} onClick={() => onChange({ ...g, combinator: 'and' })}>All</button>
          <button aria-pressed={g.combinator === 'or'} onClick={() => onChange({ ...g, combinator: 'or' })}>Any</button>
        </div>
        <span className="small muted">of these</span>
      </div>
      {g.rules.length === 0 && <div className="small muted" style={{ padding: '4px 2px' }}>No conditions yet — everyone matches.</div>}
      {g.rules.map((r, i) => (
        <div key={(r as any).id || i} className="stack tight">
          {i > 0 && <div className="joiner">{g.combinator === 'and' ? 'AND' : 'OR'}</div>}
          {isGroup(r) ? (
            <div style={{ position: 'relative' }}>
              <RuleBuilder group={r} depth={depth + 1} onChange={x => upd(i, x)} />
              <button className="btn icon sm ghost" style={{ position: 'absolute', top: 6, right: 6 }} aria-label="Remove group" onClick={() => rm(i)}><X size={14} /></button>
            </div>
          ) : <RuleRow r={r} onChange={x => upd(i, x)} onRemove={() => rm(i)} />}
        </div>
      ))}
      <div className="row">
        <MenuButton className="btn sm" icon={<Plus size={14} />} label="Add condition">
          {close => <>
            {([['attribute', 'Profile attribute', 'Loyalty tier, persona, country…'], ['event', 'Behaviour', 'Searched, booked, viewed…'], ['segment', 'Segment membership', 'In / not in a segment'], ['predictive', 'Prediction', 'Propensity, churn risk…'], ['engagement', 'Message engagement', 'Opened / clicked earlier step']] as const).map(([k, l, d]) => (
              <button key={k} onClick={() => { add(k); close(); }}><span><div style={{ fontWeight: 600 }}>{l}</div><div className="tiny muted">{d}</div></span></button>
            ))}
          </>}
        </MenuButton>
        {depth < 1 && <button className="btn sm ghost" onClick={() => onChange({ ...g, rules: [...g.rules, { id: uid('g'), combinator: g.combinator === 'and' ? 'or' : 'and', rules: [mkRule({ field: 'country', op: 'is', value: '' })] }] })}><Layers size={14} />Add group</button>}
      </div>
    </div>
  );
}
