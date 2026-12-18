import type { JNode, JEdge, Issue, Journey, RuleGroup, Rule } from './types';
import { isGroup } from './types';
import { defOf, hasSideEffect } from './catalog';
import { computeStats, hash } from './analytics';
import type { TestProfile } from './data';
import { eventLabel, attrLabel } from './data';

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */
export function validateJourney(j: Journey): Issue[] {
  const issues: Issue[] = [];
  const flow = j.nodes.filter(n => n.type === 'journey');
  const entries = flow.filter(n => defOf(n.data.kind)?.isEntry);
  if (!entries.length) issues.push({ level: 'error', msg: 'Journey has no entry trigger', area: 'Structure' });
  const incoming = new Map<string, number>();
  j.edges.forEach(e => incoming.set(e.target, (incoming.get(e.target) || 0) + 1));
  // reachability
  const reach = new Set<string>(); const stack = entries.map(e => e.id);
  while (stack.length) { const id = stack.pop()!; if (reach.has(id)) continue; reach.add(id); j.edges.filter(e => e.source === id).forEach(e => stack.push(e.target)); const n = flow.find(x => x.id === id); if (n?.data.kind === 'jump' && n.data.config.target) stack.push(n.data.config.target); }
  for (const n of flow) {
    const d = defOf(n.data.kind); if (!d) continue;
    if (n.data.disabled) continue;
    for (const i of d.validate(n.data.config)) issues.push({ ...i, nodeId: n.id, area: n.data.label });
    if (d.isEntry && incoming.get(n.id)) issues.push({ nodeId: n.id, level: 'error', msg: 'Entry triggers cannot have incoming connections', area: n.data.label });
    if (!d.isEntry && !reach.has(n.id)) issues.push({ nodeId: n.id, level: 'error', msg: 'Step is not connected to an entry trigger', area: n.data.label });
    const outs = d.outputs(n.data.config);
    const unconnected = outs.filter(o => !j.edges.some(e => e.source === n.id && (e.sourceHandle || 'next') === o.id));
    if (unconnected.length && outs.length) issues.push({ nodeId: n.id, level: 'warning', msg: `${unconnected.map(o => `“${o.label.split(' · ')[0]}”`).join(', ')} path${unconnected.length > 1 ? 's end' : ' ends'} here — travelers exit silently`, area: n.data.label });
    if (n.data.kind === 'jump' && n.data.config.target && !flow.some(x => x.id === n.data.config.target)) issues.push({ nodeId: n.id, level: 'error', msg: 'Jump target was deleted', area: n.data.label });
    if (d.isChannel && n.data.config.messageType === 'marketing' && j.settings.localization.locales.length > 1) {
      const missing = j.settings.localization.locales.filter(l => !(n.data.config.locales || []).includes(l));
      if (missing.length) issues.push({ nodeId: n.id, level: 'warning', msg: `Missing translations: ${missing.join(', ').toUpperCase()} (falls back to ${j.settings.localization.defaultLocale.toUpperCase()})`, area: n.data.label });
    }
  }
  // loops without delay
  const hasCycleWithoutWait = detectInstantLoop(flow, j.edges);
  if (hasCycleWithoutWait) issues.push({ nodeId: hasCycleWithoutWait, level: 'error', msg: 'Loop without a delay or wait would message travelers instantly and repeatedly', area: 'Structure' });
  // journey-level
  if (!j.settings.goal.event) issues.push({ level: 'warning', msg: 'No conversion goal set — analytics will only show engagement', area: 'Settings' });
  if (j.settings.audience.controlGroupPct === 0 && !flow.some(n => n.data.kind === 'ab_split' && n.data.config.variants.some((v: any) => v.control)))
    issues.push({ level: 'warning', msg: 'No control group — you will not be able to measure incremental lift', area: 'Settings' });
  const channels = flow.filter(n => defOf(n.data.kind)?.isChannel);
  if (channels.length && !channels.some(n => n.data.config.messageType === 'transactional') && !j.settings.delivery.frequencyCap)
    issues.push({ level: 'warning', msg: 'Frequency capping is off for a marketing journey', area: 'Settings' });
  if (j.settings.schedule.end && j.settings.schedule.start && j.settings.schedule.end < j.settings.schedule.start)
    issues.push({ level: 'error', msg: 'Journey end date is before its start date', area: 'Settings' });
  return issues;
}

function detectInstantLoop(flow: JNode[], edges: JEdge[]): string | null {
  const waits = new Set(flow.filter(n => ['delay', 'wait_event'].includes(n.data.kind)).map(n => n.id));
  const adj = new Map<string, string[]>();
  edges.forEach(e => { if (!waits.has(e.source)) (adj.get(e.source) || adj.set(e.source, []).get(e.source)!).push(e.target); });
  flow.forEach(n => { if (n.data.kind === 'jump' && n.data.config.target) (adj.get(n.id) || adj.set(n.id, []).get(n.id)!).push(n.data.config.target); });
  const color = new Map<string, number>();
  let found: string | null = null;
  const dfs = (id: string) => {
    if (found) return; color.set(id, 1);
    for (const t of adj.get(id) || []) { if (waits.has(t)) continue; const c = color.get(t) || 0; if (c === 1) { found = t; return; } if (c === 0) dfs(t); }
    color.set(id, 2);
  };
  flow.forEach(n => { if (!color.get(n.id) && !waits.has(n.id)) dfs(n.id); });
  return found;
}

export { computeStats, hash } from './analytics';
export type { NodeStats, Stats, Totals, SplitReport } from './analytics';

/* ------------------------------------------------------------------ */
/* Audience estimate per node (build mode)                              */
/* ------------------------------------------------------------------ */
export function estimates(j: Journey): Record<string, number> {
  const s = computeStats(j, 30); const out: Record<string, number> = {};
  Object.entries(s.byNode).forEach(([k, v]) => (out[k] = v.entered));
  return out;
}

/* ------------------------------------------------------------------ */
/* Simulation                                                          */
/* ------------------------------------------------------------------ */
export interface SimStep { nodeId: string; label: string; kind: string; t: number; detail: string; outcome?: string; tone?: 'ok' | 'wait' | 'msg' | 'branch' | 'exit' | 'warn'; /** once-only key of a step that acted outside the journey */ key?: string }

/**
 * Idempotency key of one side effect: the same traveler, entry, journey version, step and visit always produce the
 * same key, so a retried send can be recognised and dropped. `visit` counts passes through the step (loops).
 */
export const idempotencyKey = (journeyId: string, version: number | string, travelerId: string, entry: number, stepId: string, visit: number) =>
  `${journeyId}:v${version}:${travelerId}:e${entry}:${stepId}:${visit}`;

/** Deliver the side effects of a trace against a ledger of keys already delivered. Returns only what is new. */
export function deliver(ledger: Set<string>, steps: SimStep[]): SimStep[] {
  const sent: SimStep[] = [];
  for (const s of steps) if (s.key && !ledger.has(s.key)) { ledger.add(s.key); sent.push(s); }
  return sent;
}

function evalRule(r: Rule, p: TestProfile, nowH: number, history: { at: number; key: string; props?: any }[]): boolean {
  const a = p.attrs;
  if (r.source === 'segment') return r.op === 'not_in' ? !p.segments.includes(r.value) : p.segments.includes(r.value);
  if (r.source === 'predictive') return p.predictive[r.field] === r.value;
  if (r.source === 'engagement') return r.op === 'opened' || r.op === 'clicked' ? hash(p.id + r.field) % 3 !== 0 : hash(p.id + r.field) % 3 === 0;
  if (r.source === 'event') {
    const matches = history.filter(e => e.key === r.field && (!r.within || nowH - e.at <= r.within * 24) && (r.propFilters || []).every(f => cmp(e.props?.[f.prop], f.op, f.value)));
    const fake = r.field === 'taxi_booked' ? false : matches.length > 0;
    if (r.op === 'did_not') return !fake;
    if (r.op === 'count_gte') return matches.length >= Number(r.value || 1);
    return fake;
  }
  return cmp(a[r.field], r.op, r.value, r.value2);
}
function cmp(v: any, op: string, x: any, x2?: any): boolean {
  const n = Number(v), xn = Number(x);
  switch (op) {
    case 'is': case 'eq': return String(v ?? '').toLowerCase() === String(x ?? '').toLowerCase();
    case 'is_not': case 'neq': return String(v ?? '').toLowerCase() !== String(x ?? '').toLowerCase();
    case 'contains': return String(v ?? '').toLowerCase().includes(String(x).toLowerCase());
    case 'not_contains': return !String(v ?? '').toLowerCase().includes(String(x).toLowerCase());
    case 'starts': return String(v ?? '').toLowerCase().startsWith(String(x).toLowerCase());
    case 'one_of': return (Array.isArray(x) ? x : String(x).split(',')).map((s: string) => s.trim().toLowerCase()).includes(String(v ?? '').toLowerCase());
    case 'exists': return v != null && v !== '';
    case 'not_exists': return v == null || v === '';
    case 'gt': return n > xn; case 'gte': return n >= xn; case 'lt': return n < xn; case 'lte': return n <= xn;
    case 'between': return n >= xn && n <= Number(x2);
    case 'is_true': return v === true || v === 'true';
    case 'is_false': return !(v === true || v === 'true');
    case 'last_days': case 'next_days': case 'before': case 'after': case 'more_than_days_ago': case 'today': case 'anniversary_today': return !!v;
  }
  return false;
}
export function evalGroup(g: RuleGroup, p: TestProfile, nowH = 0, history: any[] = []): boolean {
  if (!g || !g.rules.length) return true;
  const res = g.rules.map(r => (isGroup(r) ? evalGroup(r, p, nowH, history) : evalRule(r, p, nowH, history)));
  return g.combinator === 'and' ? res.every(Boolean) : res.some(Boolean);
}
const durH = (amount: number, unit: string) => amount * ({ minutes: 1 / 60, hours: 1, days: 24, weeks: 168 } as any)[unit];

export function simulate(j: Journey, p: TestProfile, entryId?: string): SimStep[] {
  const flow = j.nodes.filter(n => n.type === 'journey');
  const entry = flow.find(n => n.id === entryId) || flow.find(n => defOf(n.data.kind)?.isEntry);
  const steps: SimStep[] = [];
  if (!entry) return steps;
  const history = [...p.events];
  let t = 0; let cur: JNode | undefined = entry; let guard = 0; const loops = new Map<string, number>();
  const next = (n: JNode, handle = 'next') => { const e = j.edges.find(e => e.source === n.id && (e.sourceHandle || 'next') === handle); return e ? flow.find(x => x.id === e.target) : undefined; };
  // Exit criteria: the journey's exit events, plus the goal event when "exit travelers when they convert" is on.
  const exitKeys = new Set<string>([...j.settings.exitCriteria.events, ...(j.settings.goal.exitOnGoal && j.settings.goal.event ? [j.settings.goal.event] : [])]);
  const exitHit = (upTo: number) => history.filter(e => exitKeys.has(e.key) && e.at > 0 && e.at <= upTo).sort((a, b) => a.at - b.at)[0];
  while (cur && guard++ < 60) {
    const n: JNode = cur; const c = n.data.config; const d = defOf(n.data.kind)!;
    const base = { nodeId: n.id, label: n.data.label, kind: n.data.kind, t };
    // exit criteria
    // A goal step may still record the conversion; every other step is skipped once the criteria are met.
    const hit = exitHit(t);
    if (hit && !d.isEntry && n.data.kind !== 'goal') { steps.push({ ...base, detail: `Exit criteria met: ${eventLabel(hit.key)}`, tone: 'exit', outcome: 'Exited' }); break; }
    if (n.data.disabled) { steps.push({ ...base, detail: 'Step disabled — skipped', tone: 'warn' }); cur = next(n); continue; }
    if (d.isEntry) {
      const ok = n.data.kind === 'trigger_segment' ? p.segments.includes(c.segment) : true;
      if (n.data.kind === 'trigger_event' && !c.event) { steps.push({ ...base, detail: 'No trigger event configured', tone: 'warn', outcome: 'Not entered' }); break; }
      if (!ok) { steps.push({ ...base, detail: `${p.attrs.first_name} is not in the entry segment`, tone: 'warn', outcome: 'Not entered' }); break; }
      if ((j.settings.entry.exclusionSegments || []).some(s => p.segments.includes(s))) { steps.push({ ...base, detail: 'In an exclusion segment', tone: 'warn', outcome: 'Not entered' }); break; }
      steps.push({ ...base, detail: n.data.kind === 'trigger_event' ? `Performed “${eventLabel(c.event)}”` : d.summary(c)[0], tone: 'ok', outcome: 'Entered' });
      cur = next(n); continue;
    }
    if (d.isChannel) {
      const consent: Record<string, string> = { email: 'email_opt_in', push: 'push_enabled', sms: 'sms_opt_in', whatsapp: 'whatsapp_opt_in', in_app: 'app_installed', content_card: 'app_installed' };
      const ck = consent[n.data.kind];
      const reachable = !ck || p.attrs[ck] === true || c.messageType === 'transactional';
      if (!reachable) {
        steps.push({ ...base, detail: `Not reachable — ${attrLabel(ck).toLowerCase()} is off`, tone: 'warn', outcome: c.fallback ? 'Fallback path' : 'Skipped' });
        cur = c.fallback ? next(n, 'fallback') : next(n); continue;
      }
      let note = '';
      if (c.sto) { t += 3; note = ' · send-time optimised (+3h)'; }
      const hr = (9 + t) % 24;
      if (j.settings.delivery.quietHours && c.messageType !== 'transactional' && (hr >= 21 || hr < 8)) { note += ' · held for quiet hours'; t += hr >= 21 ? 24 - hr + 8 : 8 - hr; }
      // Re-check at the actual send time: a message held for smart send time or quiet hours must not go out after an exit.
      const late = exitHit(t);
      if (late) { steps.push({ ...base, t: Math.max(base.t, late.at), detail: `Not sent — exit criteria met while the message was held: ${eventLabel(late.key)}`, tone: 'exit', outcome: 'Exited' }); cur = undefined; break; }
      const locale = (c.locales || []).includes(p.attrs.language) ? p.attrs.language : j.settings.localization.defaultLocale;
      steps.push({ ...base, t, detail: `Sent in ${locale.toUpperCase()}${note}`, tone: 'msg', outcome: 'Delivered' });
      cur = next(n); continue;
    }
    switch (n.data.kind) {
      case 'delay': {
        let h = c.mode === 'duration' ? durH(c.amount, c.unit) : c.mode === 'until_attr' ? 72 : 14;
        if (c.intelligent) h += 2;
        const during = exitHit(t + h);
        if (during) { t = Math.max(t, during.at); steps.push({ ...base, t, detail: `Exit criteria met while waiting: ${eventLabel(during.key)}`, tone: 'exit', outcome: 'Exited' }); cur = undefined; break; }
        t += h; steps.push({ ...base, t, detail: c.mode === 'duration' ? `Waited ${c.amount} ${c.amount === 1 ? c.unit.replace(/s$/, '') : c.unit}` : d.summary(c)[0], tone: 'wait' }); cur = next(n); break;
      }
      case 'wait_event': {
        const limit = t + durH(c.timeout, c.unit);
        const ev = history.find(e => e.key === c.event && e.at > t && e.at <= limit) || history.find(e => e.key === c.event && e.at <= t && e.at > 0 && false);
        const during = exitHit(ev ? ev.at : limit);
        if (during && (!ev || during.at < ev.at)) { t = Math.max(t, during.at); steps.push({ ...base, t, detail: `Exit criteria met while waiting: ${eventLabel(during.key)}`, tone: 'exit', outcome: 'Exited' }); cur = undefined; break; }
        if (ev) { t = ev.at; steps.push({ ...base, t, detail: `“${eventLabel(c.event)}” happened`, tone: 'branch', outcome: 'Event happened' }); cur = next(n, 'yes'); }
        else { t = limit; steps.push({ ...base, t, detail: `No “${eventLabel(c.event)}” within ${c.timeout} ${c.timeout === 1 ? c.unit.replace(/s$/, '') : c.unit}`, tone: 'branch', outcome: 'Timed out' }); cur = next(n, 'timeout'); }
        break;
      }
      case 'condition': { const ok = evalGroup(c.rules, p, t, history); steps.push({ ...base, detail: ok ? 'Conditions matched' : 'Conditions not matched', tone: 'branch', outcome: ok ? 'Yes' : 'No' }); cur = next(n, ok ? 'yes' : 'no'); break; }
      case 'multi_split': {
        const b = c.branches.find((b: any) => evalGroup(b.rules, p, t, history));
        steps.push({ ...base, detail: b ? `Matched “${b.name}”` : 'No path matched', tone: 'branch', outcome: b ? b.name : 'Everyone else' });
        cur = b ? next(n, b.id) : c.everyoneElse ? next(n, 'else') : undefined; break;
      }
      case 'ab_split': case 'experiment': {
        const vs = c.variants; const h = hash(p.id + n.id) % 100; let accum = 0; let pick = vs[0];
        for (const v of vs) { accum += Number(v.weight ?? 100 / vs.length); if (h < accum) { pick = v; break; } }
        steps.push({ ...base, detail: `Assigned to ${pick.name} (sticky)`, tone: 'branch', outcome: pick.name }); cur = next(n, pick.id); break;
      }
      case 'predictive_split': { const b = p.predictive[c.model]; steps.push({ ...base, detail: `Model score: ${b}`, tone: 'branch', outcome: b }); cur = next(n, b); break; }
      case 'channel_optimizer': {
        const consent: Record<string, string> = { email: 'email_opt_in', push: 'push_enabled', sms: 'sms_opt_in', whatsapp: 'whatsapp_opt_in', in_app: 'app_installed' };
        const avail = c.channels.filter((ch: string) => p.attrs[consent[ch]] !== false);
        const pick = avail[hash(p.id) % Math.max(1, avail.length)] || c.channels[0];
        steps.push({ ...base, detail: `Best channel: ${defOf(pick)?.label} (highest predicted engagement)`, tone: 'branch', outcome: defOf(pick)?.label }); cur = next(n, pick); break;
      }
      case 'goal': {
        const ok = history.some(e => e.key === c.event && e.at <= t + 1);
        const leave = (ok && c.exit) || !!exitHit(t);
        steps.push({ ...base, detail: ok ? `Goal “${c.name}” reached` : `Passed goal checkpoint`, tone: ok ? 'ok' : 'branch', outcome: leave ? (ok ? 'Converted · exited' : 'Exited') : 'Continue' });
        if (leave) { if (!ok) steps[steps.length - 1].tone = 'exit'; cur = undefined; if (ok) steps.push({ nodeId: n.id, label: 'Exit', kind: 'end', t, detail: 'Converted — no further messages', tone: 'exit', outcome: 'Exited' }); break; }
        cur = next(n); break;
      }
      case 'jump': {
        const k = (loops.get(n.id) || 0) + 1; loops.set(n.id, k);
        if (k > c.maxLoops) { steps.push({ ...base, detail: 'Loop limit reached', tone: 'exit', outcome: 'Exited' }); cur = undefined; }
        else { steps.push({ ...base, detail: `Jumped (loop ${k}/${c.maxLoops})`, tone: 'branch' }); cur = flow.find(x => x.id === c.target); }
        break;
      }
      case 'exit': steps.push({ ...base, detail: c.reason, tone: 'exit', outcome: 'Exited' }); cur = undefined; break;
      case 'webhook': steps.push({ ...base, detail: `${c.method} → 200 OK (142 ms)`, tone: 'ok', outcome: 'Success' }); cur = next(n); break;
      case 'voucher': steps.push({ ...base, detail: `Assigned code ${c.pool.split(' ')[0]}-${(hash(p.id) % 9000 + 1000)}`, tone: 'ok' }); cur = next(n); break;
      case 'recommendation': steps.push({ ...base, detail: `${c.count} items: ${['Casa Azul Boutique Hotel', 'Lisbon Story Guesthouse', 'Memmo Alfama', 'The Lumiares', 'Bairro Alto Hotel', 'Hotel Avenida'].slice(0, Math.min(3, c.count)).join(', ')}…`, tone: 'ok' }); cur = next(n); break;
      default: steps.push({ ...base, detail: d.summary(c)[0] || d.label, tone: 'ok' }); cur = next(n);
    }
    if (!cur && steps[steps.length - 1]?.tone !== 'exit') steps.push({ nodeId: n.id, label: 'End of path', kind: 'end', t, detail: 'No further steps — traveler exits', tone: 'exit', outcome: 'Exited' });
  }
  // Every step that acted outside the journey gets its once-only key.
  const visits = new Map<string, number>();
  for (const st of steps) {
    if (!hasSideEffect(st.kind) || !(st.tone === 'msg' || st.tone === 'ok')) continue;
    const v = (visits.get(st.nodeId) || 0) + 1; visits.set(st.nodeId, v);
    st.key = idempotencyKey(j.id, j.liveVersion ?? 'draft', p.id, 1, st.nodeId, v);
  }
  return steps;
}

export const fmtHours = (h: number) => (h < 1 ? 'Day 0 · +0h' : `Day ${Math.floor(h / 24)} · +${Math.round(h % 24)}h`);

/** Behavioural signature of a journey (ignores positions & selection) — used to detect unpublished changes. */
export const behaviourSig = (nodes: JNode[], edges: JEdge[], settings: any) =>
  JSON.stringify({ n: nodes.filter(n => n.type === 'journey').map(n => [n.id, n.data.kind, n.data.label, n.data.config, !!n.data.disabled]).sort(), e: edges.map(e => [e.source, e.sourceHandle || 'next', e.target]).sort(), s: settings });
export function hasUnpublished(j: Journey): boolean {
  if (!['live', 'paused', 'scheduled'].includes(j.status)) return false;
  const v = j.versions.find(x => x.number === j.liveVersion);
  if (!v) return false;
  return behaviourSig(j.nodes, j.edges, j.settings) !== behaviourSig(v.snapshot.nodes, v.snapshot.edges, v.snapshot.settings);
}

/* ------------------------------------------------------------------ */
/* Versioning: what happens to a traveler in flight when a new version is published */
/* ------------------------------------------------------------------ */
export type RemovedStepPolicy = 'exit' | 'nearest' | 'hold';
export interface Migration {
  /** the step the traveler continues from in the new version, or null when they leave or are held */
  to: string | null;
  reason: 'unchanged' | 'reconfigured' | 'rewired' | 'moved_to_next' | 'exited' | 'held' | 'kept_on_old_version';
}
type Graph = { nodes: JNode[]; edges: JEdge[] };

/**
 * The versioning rule.
 * - "keep": the traveler finishes on the version they entered; nothing moves.
 * - "move": a traveler in a step that still exists (same id and type) continues from that step, with its new settings
 *   and its new connections. Time already waited counts, so a shortened delay can release them at once.
 * - A traveler in a step that was removed follows the removed-step policy: exit (default), move to the nearest
 *   surviving step downstream in the old version, or be held for a person to decide.
 */
export function migrateTraveler(oldV: Graph, newV: Graph, stepId: string, opts: { mode: 'move' | 'keep'; removed: RemovedStepPolicy }): Migration {
  if (opts.mode === 'keep') return { to: stepId, reason: 'kept_on_old_version' };
  const was = oldV.nodes.find(n => n.id === stepId);
  const now = newV.nodes.find(n => n.id === stepId);
  if (was && now && now.type === 'journey' && was.data.kind === now.data.kind) {
    const outs = (g: Graph) => g.edges.filter(e => e.source === stepId).map(e => `${e.sourceHandle || 'next'}>${e.target}`).sort().join();
    if (JSON.stringify(was.data.config) !== JSON.stringify(now.data.config) || !!was.data.disabled !== !!now.data.disabled) return { to: stepId, reason: 'reconfigured' };
    return { to: stepId, reason: outs(oldV) === outs(newV) ? 'unchanged' : 'rewired' };
  }
  if (opts.removed === 'hold') return { to: null, reason: 'held' };
  if (opts.removed === 'nearest') {
    const seen = new Set([stepId]); const queue = [stepId];
    while (queue.length) {
      const id = queue.shift()!;
      for (const e of oldV.edges.filter(x => x.source === id)) {
        if (seen.has(e.target)) continue; seen.add(e.target);
        const o = oldV.nodes.find(n => n.id === e.target), n = newV.nodes.find(x => x.id === e.target);
        if (o && n && n.type === 'journey' && o.data.kind === n.data.kind && !defOf(n.data.kind)?.isEntry) return { to: e.target, reason: 'moved_to_next' };
        queue.push(e.target);
      }
    }
  }
  return { to: null, reason: 'exited' };
}

/** How many travelers currently in flight end up where, if `newV` replaces `oldV`. */
export function migrationImpact(oldJ: Journey, newV: Graph, opts: { mode: 'move' | 'keep'; removed: RemovedStepPolicy }, days = 30) {
  const st = computeStats(oldJ, days).byNode;
  const out = { inFlight: 0, unchanged: 0, reconfigured: 0, rewired: 0, moved_to_next: 0, exited: 0, held: 0, kept_on_old_version: 0 };
  for (const n of oldJ.nodes) {
    const c = st[n.id]?.current || 0; if (!c || n.type !== 'journey') continue;
    out.inFlight += c; out[migrateTraveler(oldJ, newV, n.id, opts).reason] += c;
  }
  return out;
}
