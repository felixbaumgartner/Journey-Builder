import { useEffect, useMemo, useRef, useState } from 'react';
import { Settings, Rocket, AlertCircle, AlertTriangle, CheckCircle2, Search, Keyboard, Share2, Copy, Users, LayoutTemplate, Sparkles, Plus, Info, Clock } from 'lucide-react';
import { useStore } from '../lib/store';
import { NODE_DEFS, defOf, catColor, sanitizeJourneyGraph, uid } from '../lib/catalog';
import { SEGMENTS, EVENTS, TIMEZONES, LOCALES, TEAM, fmt, eventLabel } from '../lib/data';
import { TEMPLATES, G, journeyFromTemplate, defaultSettings } from '../lib/templates';
import type { Journey } from '../lib/types';
import { migrationImpact, type RemovedStepPolicy } from '../lib/engine';
import type { Issue } from '../lib/types';
import { Modal, Field, Select, Seg, ToggleRow, MultiPick, Avatar, StatusPill, useDialog } from './ui';
import { eventGroups } from './RuleBuilder';
import { MiniGraph } from './MiniGraph';
import { X } from 'lucide-react';

const segOpts = SEGMENTS.map(s => ({ v: s.id, l: `${s.name} · ${fmt(s.size)}` }));

/* ------------------------------------------------------------ settings */
export function SettingsDrawer() {
  const st = useStore(); const j = st.cur()!; const s = j.settings;
  const tab = st.settingsTab;
  const P = (fn: (x: typeof s) => typeof s) => st.patchSettings(fn);
  const tabs = [['details', 'Details'], ['goals', 'Goals & exits'], ['entry', 'Entry rules'], ['delivery', 'Delivery'], ['schedule', 'Schedule'], ['audience', 'Testing'], ['compliance', 'Compliance'], ['localization', 'Localisation'], ['approvals', 'Approvals']];
  const ref = useRef<HTMLElement>(null);
  useDialog(ref, () => st.set({ settingsOpen: false }));
  return (
    <>
      <div className="scrim" style={{ background: 'rgba(15,23,42,.25)' }} onMouseDown={() => st.set({ settingsOpen: false })} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="set-h" ref={ref as any}>
        <div className="modal-h"><Settings size={18} /><h2 id="set-h">Journey settings</h2><span className="spacer" /><button className="btn icon ghost" aria-label="Close settings" onClick={() => st.set({ settingsOpen: false })}><X size={18} /></button></div>
        <div className="settings-nav" role="tablist" aria-label="Settings sections">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} data-autofocus={tab === k ? '' : undefined} onClick={() => st.set({ settingsTab: k })}>{l}</button>)}</div>
        <div className="modal-b stack">
          {tab === 'details' && <>
            <Field label="Journey name" htmlFor="s-name"><input id="s-name" className="input" value={j.name} onChange={e => st.patchJourney({ name: e.target.value })} /></Field>
            <Field label="Description" htmlFor="s-desc"><textarea id="s-desc" className="input" rows={3} value={j.description} onChange={e => st.patchJourney({ description: e.target.value })} /></Field>
            <div className="grid2">
              <Field label="Folder"><Select value={j.folder} onChange={v => st.patchJourney({ folder: v })} options={['Unsorted', 'Onboarding', 'Conversion', 'Pre-trip', 'In-trip', 'Post-trip', 'Loyalty', 'Retention', 'Win-back', 'Cross-sell'].map(x => ({ v: x, l: x }))} /></Field>
              <Field label="Owner"><Select value={j.owner} onChange={v => st.patchJourney({ owner: v })} options={TEAM.map(t => ({ v: t.id, l: t.name }))} /></Field>
            </div>
            <Field label="Tags" hint="Press Enter to add"><div className="row wrap" style={{ gap: 6 }}>{j.tags.map(t => <span className="chip sel" key={t}>{t}<button aria-label={`Remove tag ${t}`} onClick={() => st.patchJourney({ tags: j.tags.filter(x => x !== t) })}><X size={12} /></button></span>)}
              <input className="input" style={{ width: 140, height: 28 }} placeholder="Add tag" aria-label="Add tag" onKeyDown={e => { const v = (e.target as HTMLInputElement).value.trim(); if (e.key === 'Enter' && v && !j.tags.includes(v)) { st.patchJourney({ tags: [...j.tags, v] }); (e.target as HTMLInputElement).value = ''; } }} /></div></Field>
            <Field label="Conversion currency"><Select value={s.conversionCurrency} onChange={v => P(x => ({ ...x, conversionCurrency: v }))} options={['EUR', 'GBP', 'USD', 'INR', 'JPY'].map(x => ({ v: x, l: x }))} /></Field>
          </>}
          {tab === 'goals' && <>
            <div className="callout info"><Info size={16} />The primary goal powers conversion reporting, lift measurement and experiment winners.</div>
            <Field label="Primary conversion goal"><Select value={s.goal.event} onChange={v => P(x => ({ ...x, goal: { ...x.goal, event: v } }))} groups={eventGroups()} /></Field>
            <div className="grid2">
              <Field label="Conversion window (days)"><input className="input" type="number" min={1} value={s.goal.windowDays} onChange={e => P(x => ({ ...x, goal: { ...x.goal, windowDays: Number(e.target.value) } }))} /></Field>
              <Field label="Revenue property"><Select value={s.goal.revenueProp} onChange={v => P(x => ({ ...x, goal: { ...x.goal, revenueProp: v } }))} options={['total_price', 'commission', 'none'].map(v => ({ v, l: v }))} /></Field>
            </div>
            <Field label="Attribution model"><Seg full value={s.goal.attribution} onChange={v => P(x => ({ ...x, goal: { ...x.goal, attribution: v } }))} options={['Last touch', 'First touch', 'Linear', 'Time decay'].map(v => ({ v, l: v }))} /></Field>
            <ToggleRow title="Exit travelers when they convert" desc="Recommended for recovery and promotional journeys" on={s.goal.exitOnGoal} onChange={v => P(x => ({ ...x, goal: { ...x.goal, exitOnGoal: v } }))} />
            <Field label="Secondary goals"><MultiPick value={s.goal.secondary} options={EVENTS.map(e => ({ v: e.key, l: e.label }))} onChange={v => P(x => ({ ...x, goal: { ...x.goal, secondary: v } }))} placeholder="Add goal" /></Field>
            <div className="divider" />
            <div className="sect-h">Exit criteria — remove travelers from anywhere in the journey when…</div>
            <Field label="They perform any of these events"><MultiPick value={s.exitCriteria.events} options={EVENTS.map(e => ({ v: e.key, l: e.label }))} onChange={v => P(x => ({ ...x, exitCriteria: { ...x.exitCriteria, events: v } }))} placeholder="Add event" /></Field>
            <Field label="They join any of these segments"><MultiPick value={s.exitCriteria.segments} options={segOpts} onChange={v => P(x => ({ ...x, exitCriteria: { ...x.exitCriteria, segments: v } }))} placeholder="Add segment" /></Field>
          </>}
          {tab === 'entry' && <>
            <Field label="Re-entry"><Select value={s.entry.reentry} onChange={v => P(x => ({ ...x, entry: { ...x.entry, reentry: v as any } }))} options={[{ v: 'never', l: 'Travelers can enter only once' }, { v: 'after_exit', l: 'Re-enter after they exit' }, { v: 'after_days', l: 'Re-enter after a cooldown' }, { v: 'anytime', l: 'Re-enter any time (parallel)' }]} /></Field>
            {s.entry.reentry === 'after_days' && <Field label="Cooldown (days)"><input className="input" type="number" min={1} value={s.entry.reentryDays} onChange={e => P(x => ({ ...x, entry: { ...x.entry, reentryDays: Number(e.target.value) } }))} /></Field>}
            <div className="grid3">
              <Field label="Max entries / traveler"><input className="input" type="number" min={0} value={s.entry.maxEntriesPerUser} onChange={e => P(x => ({ ...x, entry: { ...x.entry, maxEntriesPerUser: Number(e.target.value) } }))} /></Field>
              <Field label="Daily entry cap" hint="0 = no cap"><input className="input" type="number" min={0} value={s.entry.dailyCap} onChange={e => P(x => ({ ...x, entry: { ...x.entry, dailyCap: Number(e.target.value) } }))} /></Field>
              <Field label="Lifetime cap" hint="0 = no cap"><input className="input" type="number" min={0} value={s.entry.totalCap} onChange={e => P(x => ({ ...x, entry: { ...x.entry, totalCap: Number(e.target.value) } }))} /></Field>
            </div>
            <Field label="Never enter travelers in"><MultiPick value={s.entry.exclusionSegments} options={segOpts} onChange={v => P(x => ({ ...x, entry: { ...x.entry, exclusionSegments: v } }))} placeholder="Add exclusion" /></Field>
            <ToggleRow title="Require at least one consented channel" desc="Skip travelers we can’t legally contact on any channel" on={s.entry.requireConsent} onChange={v => P(x => ({ ...x, entry: { ...x.entry, requireConsent: v } }))} />
          </>}
          {tab === 'delivery' && <>
            <Field label="Send in time zone"><Select value={s.delivery.timezone} onChange={v => P(x => ({ ...x, delivery: { ...x.delivery, timezone: v } }))} options={TIMEZONES.map(t => ({ v: t, l: t }))} /></Field>
            <ToggleRow title="Quiet hours" desc="Hold marketing messages overnight (transactional messages are not held)" on={s.delivery.quietHours} onChange={v => P(x => ({ ...x, delivery: { ...x.delivery, quietHours: v } }))} />
            {s.delivery.quietHours && <div className="grid3">
              <Field label="From"><input className="input" type="time" value={s.delivery.quietStart} onChange={e => P(x => ({ ...x, delivery: { ...x.delivery, quietStart: e.target.value } }))} /></Field>
              <Field label="Until"><input className="input" type="time" value={s.delivery.quietEnd} onChange={e => P(x => ({ ...x, delivery: { ...x.delivery, quietEnd: e.target.value } }))} /></Field>
              <Field label="Then"><Select value={s.delivery.quietBehavior} onChange={v => P(x => ({ ...x, delivery: { ...x.delivery, quietBehavior: v as any } }))} options={[{ v: 'delay', l: 'Send at end' }, { v: 'skip', l: 'Skip message' }]} /></Field>
            </div>}
            <ToggleRow title="Global frequency cap" desc="Shared across all journeys and campaigns" on={s.delivery.frequencyCap} onChange={v => P(x => ({ ...x, delivery: { ...x.delivery, frequencyCap: v } }))} />
            {s.delivery.frequencyCap && <div className="row small"><span>Max</span><input className="input" type="number" min={1} style={{ width: 70 }} aria-label="Messages" value={s.delivery.capCount} onChange={e => P(x => ({ ...x, delivery: { ...x.delivery, capCount: Number(e.target.value) } }))} /><span>marketing messages per</span><input className="input" type="number" min={1} style={{ width: 70 }} aria-label="Days" value={s.delivery.capDays} onChange={e => P(x => ({ ...x, delivery: { ...x.delivery, capDays: Number(e.target.value) } }))} /><span>days</span></div>}
            <Field label="Per-channel caps" hint="Applied on top of the global cap, across all journeys">
              <div className="stack tight">{([['sms', 'SMS'], ['push', 'Mobile push'], ['whatsapp', 'WhatsApp'], ['email', 'Email']] as const).map(([k, l]) => {
                const cc = (s.delivery as any).channelCaps?.[k] || { count: k === 'sms' ? 1 : k === 'push' ? 2 : k === 'whatsapp' ? 1 : 3, days: k === 'push' ? 1 : 7, on: k === 'sms' || k === 'whatsapp' };
                const setCC = (patch: any) => P(x => ({ ...x, delivery: { ...x.delivery, channelCaps: { ...((x.delivery as any).channelCaps || {}), [k]: { ...cc, ...patch } } } as any }));
                return <div className="row small" key={k}><input type="checkbox" checked={cc.on} aria-label={`Cap ${l}`} onChange={e => setCC({ on: e.target.checked })} /><span style={{ width: 92 }}>{l}</span><span className="muted">max</span><input className="input" type="number" min={1} style={{ width: 64 }} aria-label={`${l} messages`} value={cc.count} disabled={!cc.on} onChange={e => setCC({ count: Math.max(1, Number(e.target.value)) })} /><span className="muted">per</span><input className="input" type="number" min={1} style={{ width: 64 }} aria-label={`${l} days`} value={cc.days} disabled={!cc.on} onChange={e => setCC({ days: Math.max(1, Number(e.target.value)) })} /><span className="muted">days</span></div>;
              })}</div>
            </Field>
            <Field label="Journey priority" hint="When a traveler is in several journeys and hits the cap, higher priority messages win"><Seg full value={s.delivery.priority} onChange={v => P(x => ({ ...x, delivery: { ...x.delivery, priority: v as any } }))} options={[{ v: 'high', l: 'High' }, { v: 'medium', l: 'Medium' }, { v: 'low', l: 'Low' }]} /></Field>
            <Field label="Send rate limit (messages / minute)" hint="0 = unlimited. Protects landing pages and call centres during big sends."><input className="input" type="number" min={0} value={s.delivery.rateLimit} onChange={e => P(x => ({ ...x, delivery: { ...x.delivery, rateLimit: Number(e.target.value) } }))} /></Field>
          </>}
          {tab === 'schedule' && <>
            <Field label="Start"><Seg full value={s.schedule.startMode} onChange={v => P(x => ({ ...x, schedule: { ...x.schedule, startMode: v as any } }))} options={[{ v: 'now', l: 'When published' }, { v: 'scheduled', l: 'At a date & time' }]} /></Field>
            {s.schedule.startMode === 'scheduled' && <Field label="Start date & time"><input className="input" type="datetime-local" value={s.schedule.start} onChange={e => P(x => ({ ...x, schedule: { ...x.schedule, start: e.target.value } }))} /></Field>}
            <Field label="Stop accepting new entries on (optional)" hint="Travelers already inside finish their journey"><input className="input" type="datetime-local" value={s.schedule.end} onChange={e => P(x => ({ ...x, schedule: { ...x.schedule, end: e.target.value } }))} /></Field>
          </>}
          {tab === 'audience' && <>
            <Field label={`Journey control group — ${s.audience.controlGroupPct}%`} hint="Randomly held out from all messages to measure incremental lift"><input type="range" min={0} max={30} value={s.audience.controlGroupPct} onChange={e => P(x => ({ ...x, audience: { ...x.audience, controlGroupPct: Number(e.target.value) } }))} aria-label="Control group percentage" /></Field>
            <ToggleRow title="Respect global holdout" desc="Exclude the company-wide 2% universal control group" on={s.audience.globalHoldout} onChange={v => P(x => ({ ...x, audience: { ...x.audience, globalHoldout: v } }))} />
            <Field label="Seed / test list" hint="Receives every message for QA, bypassing entry rules"><Select value={s.audience.testSegment} onChange={v => P(x => ({ ...x, audience: { ...x.audience, testSegment: v } }))} options={segOpts} /></Field>
          </>}
          {tab === 'compliance' && <>
            <ToggleRow title="GDPR mode" desc="Only process travelers with a lawful basis; honour erasure requests in-flight" on={s.compliance.gdpr} onChange={v => P(x => ({ ...x, compliance: { ...x.compliance, gdpr: v } }))} />
            <ToggleRow title="Transactional messages bypass marketing opt-out" desc="Booking confirmations, payment and trip-critical updates only" on={s.compliance.transactionalBypass} onChange={v => P(x => ({ ...x, compliance: { ...x.compliance, transactionalBypass: v } }))} />
            <Field label="Suppression list"><Select value={s.compliance.suppressionSegment} onChange={v => P(x => ({ ...x, compliance: { ...x.compliance, suppressionSegment: v } }))} options={segOpts} /></Field>
            <Field label="Journey data retention (days)"><input className="input" type="number" min={7} value={s.compliance.dataRetentionDays} onChange={e => P(x => ({ ...x, compliance: { ...x.compliance, dataRetentionDays: Number(e.target.value) } }))} /></Field>
          </>}
          {tab === 'localization' && <>
            <Field label="Default language"><Select value={s.localization.defaultLocale} onChange={v => P(x => ({ ...x, localization: { ...x.localization, defaultLocale: v } }))} options={LOCALES.map(l => ({ v: l.code, l: l.label }))} /></Field>
            <Field label="Languages for this journey"><MultiPick value={s.localization.locales} options={LOCALES.map(l => ({ v: l.code, l: l.label }))} onChange={v => P(x => ({ ...x, localization: { ...x.localization, locales: v.length ? v : [x.localization.defaultLocale] } }))} placeholder="Add language" /></Field>
            <Field label="If a message has no translation for a traveler"><Seg full value={s.localization.fallback} onChange={v => P(x => ({ ...x, localization: { ...x.localization, fallback: v as any } }))} options={[{ v: 'default', l: 'Send default language' }, { v: 'skip', l: 'Skip the message' }]} /></Field>
          </>}
          {tab === 'approvals' && <>
            <ToggleRow title="Require approval before publishing" desc="An approver must sign off every new version" on={s.approvals.required} onChange={v => P(x => ({ ...x, approvals: { ...x.approvals, required: v } }))} />
            <Field label="Approvers"><MultiPick value={s.approvals.approvers} options={TEAM.slice(1).map(t => ({ v: t.id, l: `${t.name} — ${t.role}` }))} onChange={v => P(x => ({ ...x, approvals: { ...x.approvals, approvers: v } }))} placeholder="Add approver" /></Field>
          </>}
        </div>
      </aside>
    </>
  );
}

/* ------------------------------------------------------------ publish */
export function PublishDialog({ issues }: { issues: Issue[] }) {
  const st = useStore(); const j = st.cur()!;
  const [when, setWhen] = useState<'now' | 'later'>(j.settings.schedule.startMode === 'scheduled' ? 'later' : 'now');
  const [at, setAt] = useState(j.settings.schedule.start || '');
  const nowLocal = (() => { const d = new Date(Date.now() + 5 * 60000); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; })();
  const pastSchedule = when === 'later' && !!at && at < nowLocal;
  const [changesNote, setChangesNote] = useState('');
  const [note, setNote] = useState('');
  const [inflight, setInflight] = useState<'move' | 'keep'>('move');
  const [removedPolicy, setRemovedPolicy] = useState<RemovedStepPolicy>('exit');
  const liveSnap = j.versions.find(v => v.number === j.liveVersion)?.snapshot;
  const impact = useMemo(() => (liveSnap ? migrationImpact({ ...j, nodes: liveSnap.nodes, edges: liveSnap.edges, settings: liveSnap.settings }, { nodes: j.nodes, edges: j.edges }, { mode: inflight, removed: removedPolicy }) : null), [liveSnap, j.nodes, j.edges, inflight, removedPolicy]);
  const removedCount = liveSnap ? liveSnap.nodes.filter(n => n.type === 'journey' && !j.nodes.some(x => x.id === n.id && x.data.kind === n.data.kind)).length : 0;
  const errs = issues.filter(i => i.level === 'error'); const warns = issues.filter(i => i.level === 'warning');
  const needsApproval = j.settings.approvals.required && j.approval?.state !== 'approved';
  const pending = j.approval?.state === 'pending';
  const isUpdate = ['live', 'paused', 'scheduled'].includes(j.status);
  const entry = j.nodes.find(n => defOf(n.data.kind)?.isEntry);
  const approverName = TEAM.find(t => t.id === j.settings.approvals.approvers[0])?.name || 'an approver';
  const checks = [
    { ok: !errs.length, level: errs.length ? 'err' : 'ok', t: errs.length ? `${errs.length} blocking error${errs.length > 1 ? 's' : ''}` : 'No blocking errors', d: errs.slice(0, 3).map(e => e.msg).join(' · ') },
    { ok: true, level: warns.length ? 'warn' : 'ok', t: warns.length ? `${warns.length} warning${warns.length > 1 ? 's' : ''} to review` : 'No warnings', d: warns.slice(0, 2).map(e => e.msg).join(' · ') },
    { ok: !!j.settings.goal.event, level: j.settings.goal.event ? 'ok' : 'warn', t: `Goal: ${eventLabel(j.settings.goal.event)} within ${j.settings.goal.windowDays} days`, d: j.settings.audience.controlGroupPct ? `${j.settings.audience.controlGroupPct}% control group` : 'No control group' },
    { ok: !needsApproval, level: needsApproval ? 'warn' : 'ok', t: needsApproval ? (pending ? `Waiting for approval from ${approverName}` : j.approval?.state === 'changes' ? `${j.approval.approver || approverName} requested changes` : 'Approval required') : j.settings.approvals.required ? `Approved by ${j.approval?.approver || approverName}` : 'No approval required', d: j.approval?.state === 'changes' ? `“${(j.approval as any).note || 'Please revise before publishing'}” — edit the journey, then request approval again` : '' },
    { ok: true, level: 'ok', t: `Overlap: ~${18 + (j.seed % 23)}% of entrants are also in other live journeys`, d: j.settings.delivery.frequencyCap ? `Protected by the global frequency cap and “${j.settings.delivery.priority}” priority` : 'Frequency capping is off — travelers may receive overlapping messages' },
    { ok: true, level: 'ok', t: `Entry: ${entry ? defOf(entry.data.kind)!.summary(entry.data.config)[0] : '—'}`, d: `Frequency cap ${j.settings.delivery.frequencyCap ? `${j.settings.delivery.capCount}/${j.settings.delivery.capDays}d` : 'off'} · quiet hours ${j.settings.delivery.quietHours ? 'on' : 'off'}` },
  ];
  const close = () => st.set({ publishOpen: false });
  return (
    <Modal title={isUpdate ? 'Publish changes' : 'Publish journey'} icon={<Rocket size={18} />} onClose={close} footer={<>
      <button className="btn" onClick={close}>Cancel</button>
      {needsApproval ? (
        pending
          ? <>
            <button className="btn danger" onClick={() => { st.patchJourney({ approval: { ...j.approval!, state: 'changes', approver: approverName, note: changesNote.trim() || 'Please lower the VIP threshold and add a German translation.' } as any, status: j.status === 'in_review' ? 'draft' : j.status }); st.log(`${approverName} requested changes`); st.toast(`${approverName} requested changes (simulated)`, 'info'); }}>Simulate: request changes</button>
            <button className="btn primary" disabled={!!errs.length} onClick={() => { st.patchJourney({ approval: { ...j.approval!, state: 'approved', approver: approverName } }); st.log(`${approverName} approved the journey`); st.toast(`${approverName} approved (simulated)`); }}>Simulate approval by {approverName.split(' ')[0]}</button>
          </>
          : <button className="btn primary" disabled={!!errs.length} onClick={() => { st.patchJourney({ approval: { requestedBy: 'You', at: Date.now(), state: 'pending' }, status: ['draft', 'stopped'].includes(j.status) ? 'in_review' : j.status }); st.log('Requested approval'); st.toast(`Approval requested from ${approverName}`); }}>{j.approval?.state === 'changes' ? 'Request approval again' : 'Request approval'}</button>
      ) : (
        <button className="btn primary" disabled={!!errs.length || (when === 'later' && (!at || pastSchedule))} onClick={() => { st.publish({ note, start: when === 'later' ? at : undefined }); if (isUpdate && impact) st.log(inflight === 'keep' ? `In-flight travelers (${fmt(impact.inFlight)}) finish on the previous version` : `In-flight travelers: ${fmt(impact.unchanged + impact.reconfigured + impact.rewired)} continue, ${fmt(impact.moved_to_next)} moved on, ${fmt(impact.exited)} exited, ${fmt(impact.held)} held`); close(); }}><Rocket size={15} />{when === 'later' ? 'Schedule' : isUpdate ? 'Publish changes' : 'Publish now'}</button>
      )}
    </>}>
      <div className="stack">
        <div className="checklist">{checks.map((c, i) => (
          <div className={'check ' + c.level} key={i}><span className="ci">{c.level === 'ok' ? <CheckCircle2 size={14} /> : c.level === 'err' ? <AlertCircle size={14} /> : <AlertTriangle size={14} />}</span><div><b style={{ fontWeight: 600 }}>{c.t}</b>{c.d && <div className="tiny muted">{c.d}</div>}</div></div>
        ))}</div>
        {errs.length > 0 && <button className="btn sm" style={{ justifySelf: 'start' }} onClick={() => { close(); st.set({ panel: 'validation' }); }}>Review errors</button>}
        <Field label="Go live"><Seg full value={when} onChange={v => setWhen(v as any)} options={[{ v: 'now', l: 'Immediately' }, { v: 'later', l: 'Schedule' }]} /></Field>
        {when === 'later' && <Field label="Start at" htmlFor="pub-at" hint={pastSchedule ? undefined : 'In the journey’s sending time zone'}><input id="pub-at" className={'input' + (pastSchedule ? ' err' : '')} type="datetime-local" min={nowLocal} value={at} onChange={e => setAt(e.target.value)} aria-invalid={pastSchedule} />{pastSchedule && <div className="small down" role="alert">Choose a time in the future.</div>}</Field>}
        {pending && <Field label={`Note from ${approverName.split(' ')[0]} if requesting changes (simulation)`} htmlFor="chg-note"><input id="chg-note" className="input" placeholder="e.g. Please add a German translation" value={changesNote} onChange={e => setChangesNote(e.target.value)} /></Field>}
        {isUpdate && <Field label="Travelers already in the journey">
          <div className="optlist">
            {([['move', 'Move to the new version', 'They continue from the same step, with its new settings and connections. Time already waited counts.'], ['keep', 'Finish on the current version', 'Only new entrants see your changes']] as const).map(([v, t, d]) => (
              <button key={v} className="opt" aria-pressed={inflight === v} onClick={() => setInflight(v)}><span className="ot"><b>{t}</b><span>{d}</span></span></button>
            ))}
          </div>
        </Field>}
        {isUpdate && inflight === 'move' && removedCount > 0 && <Field label={`Travelers in the ${removedCount} step${removedCount > 1 ? 's' : ''} you removed`}>
          <Seg full value={removedPolicy} onChange={v => setRemovedPolicy(v as RemovedStepPolicy)} options={[{ v: 'exit', l: 'Exit the journey' }, { v: 'nearest', l: 'Move to next step' }, { v: 'hold', l: 'Hold for review' }]} />
        </Field>}
        {isUpdate && impact && <div className={'callout ' + (impact.exited || impact.held ? 'warn' : 'info')} role="status"><Info size={16} /><span>
          <b>{fmt(impact.inFlight)} travelers are in the journey now.</b>{' '}
          {inflight === 'keep' ? 'All of them finish on the current version.' : <>
            {fmt(impact.unchanged + impact.reconfigured + impact.rewired)} continue from their step
            {impact.reconfigured + impact.rewired > 0 && <> ({fmt(impact.reconfigured + impact.rewired)} of them in steps you changed)</>}
            {impact.moved_to_next > 0 && <>, {fmt(impact.moved_to_next)} move to the next surviving step</>}
            {impact.exited > 0 && <>, {fmt(impact.exited)} exit</>}
            {impact.held > 0 && <>, {fmt(impact.held)} are held for review</>}.
          </>}
        </span></div>}
        <Field label="Version note" htmlFor="pub-note"><input id="pub-note" className="input" placeholder="What changed?" value={note} onChange={e => setNote(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ cmdk */
export function CommandPalette() {
  const st = useStore(); const j = st.cur();
  const [q, setQ] = useState(''); const [i, setI] = useState(0);
  const close = () => st.set({ cmdkOpen: false });
  const items = useMemo(() => {
    const a: { g: string; l: string; k?: string; fn: () => void }[] = [];
    if (j) {
      a.push({ g: 'Actions', l: 'Publish…', k: '', fn: () => st.set({ publishOpen: true }) });
      a.push({ g: 'Actions', l: 'Open journey settings', fn: () => st.set({ settingsOpen: true }) });
      a.push({ g: 'Actions', l: 'Run checks', fn: () => st.set({ panel: 'validation' }) });
      a.push({ g: 'Actions', l: 'Test with a traveler', fn: () => st.set({ mode: 'test' }) });
      a.push({ g: 'Actions', l: 'Show performance', fn: () => st.set({ mode: 'analytics' }) });
      a.push({ g: 'Actions', l: 'Auto-arrange canvas', k: 'Shift L', fn: () => st.layout() });
      a.push({ g: 'Actions', l: 'Version history', fn: () => st.set({ panel: 'versions' }) });
      a.push({ g: 'Actions', l: 'AI recommendations', fn: () => st.set({ panel: 'ai' }) });
      a.push({ g: 'Actions', l: 'Undo', k: 'Ctrl Z', fn: () => st.undo() });
      a.push({ g: 'Actions', l: 'Redo', k: 'Ctrl Shift Z', fn: () => st.redo() });
      const sel = j.nodes.find(n => n.selected && n.type === 'journey');
      NODE_DEFS.forEach(d => a.push({ g: 'Add step', l: `Add ${d.label}${sel && !d.isEntry ? ` after “${sel.data.label}”` : ''}`, fn: () => {
        if (st.mode !== 'build' || st.locked) { st.toast('Switch to Build mode and unlock the canvas to add steps', 'info'); return; }
        const out = sel ? defOf(sel.data.kind)?.outputs(sel.data.config)[0] : null;
        if (sel && out && !d.isEntry) {
          const existing = j.edges.find(e => e.source === sel.id && (e.sourceHandle || 'next') === out.id);
          if (existing) st.addNode(d.kind, { edgeId: existing.id }); else st.addNode(d.kind, { source: sel.id, handle: out.id });
        } else { const p = sel ? { x: sel.position.x + 360, y: sel.position.y } : { x: 0, y: -260 }; st.addNode(d.kind, { pos: p }); }
      } }));
      j.nodes.filter(n => n.type === 'journey').forEach(n => a.push({ g: 'Go to step', l: n.data.label, fn: () => { st.select(n.id); st.set({ focusNode: n.id }); } }));
    }
    a.push({ g: 'Navigation', l: 'All journeys', fn: () => st.goHome() });
    a.push({ g: 'Navigation', l: 'Browse templates', fn: () => st.set({ templatesOpen: true }) });
    a.push({ g: 'Navigation', l: `Switch to ${st.theme === 'dark' ? 'light' : 'dark'} theme`, fn: () => st.set({ theme: st.theme === 'dark' ? 'light' : 'dark' }) });
    a.push({ g: 'Navigation', l: 'Keyboard shortcuts', k: '?', fn: () => st.set({ shortcutsOpen: true }) });
    return a.filter(x => !q || x.l.toLowerCase().includes(q.toLowerCase()) || x.g.toLowerCase().includes(q.toLowerCase()));
  }, [q, j]);
  const run = (x: any) => { close(); setTimeout(x.fn, 0); };
  let lastG = '';
  return (
    <div className="scrim" onMouseDown={e => e.target === e.currentTarget && close()}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command palette">
        <input autoFocus placeholder="Type a command, step or action…" aria-label="Command" value={q} onChange={e => { setQ(e.target.value); setI(0); }}
          onKeyDown={e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(items.length - 1, x + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); } if (e.key === 'Enter' && items[i]) run(items[i]); }} />
        <div className="cmdk-list" role="listbox" aria-label="Commands">
          {items.slice(0, 80).map((x, k) => {
            const head = x.g !== lastG ? <div className="cmdk-group">{x.g}</div> : null; lastG = x.g;
            return <div key={k}>{head}<button role="option" aria-selected={k === i} className={'cmdk-item' + (k === i ? ' on' : '')} onMouseEnter={() => setI(k)} onClick={() => run(x)}>{x.l}{x.k && <span className="g"><kbd>{x.k}</kbd></span>}</button></div>;
          })}
          {!items.length && <div className="empty small">No results</div>}
        </div>
      </div>
    </div>
  );
}

export function ShortcutsDialog() {
  const st = useStore();
  const list = [['Command palette', 'Ctrl K'], ['Undo', 'Ctrl Z'], ['Redo', 'Ctrl Shift Z'], ['Copy / paste steps', 'Ctrl C / V'], ['Duplicate step', 'Ctrl D'], ['Delete step', 'Del'], ['Select all', 'Ctrl A'], ['Multi-select', 'Shift click / drag'], ['Save version', 'Ctrl S'], ['Auto-arrange', 'Shift L'], ['Fit to screen', 'Shift 1'], ['Add sticky note', 'N'], ['Add step (double-click canvas)', 'Dbl-click'], ['Build / Test / Performance', '1 / 2 / 3'], ['Close panel / deselect', 'Esc'], ['This help', '?']];
  return <Modal title="Keyboard shortcuts" icon={<Keyboard size={18} />} onClose={() => st.set({ shortcutsOpen: false })} size="wide"><div className="shortcuts">{list.map(([a, b]) => <div key={a}><span>{a}</span><kbd>{b}</kbd></div>)}</div></Modal>;
}

export function ShareDialog() {
  const st = useStore(); const j = st.cur()!;
  const [email, setEmail] = useState('');
  return (
    <Modal title="Share journey" icon={<Share2 size={18} />} onClose={() => st.set({ shareOpen: false })}>
      <div className="stack">
        <div className="row"><input className="input" placeholder="Invite by name or email" aria-label="Invite by email" value={email} onChange={e => setEmail(e.target.value)} /><button className="btn primary" disabled={!email.trim()} onClick={() => { st.toast(`Invitation sent to ${email} (demo)`); setEmail(''); }}>Invite</button></div>
        <div className="stack tight">{require_team().map(t => <div className="row" key={t.id}><Avatar who={t.name} /><div style={{ flex: 1 }}><div className="small b">{t.name}</div><div className="tiny muted">{t.role}</div></div>{t.id === j.owner ? <span className="small muted">Owner</span> : <select className="select" style={{ width: 130, height: 30 }} aria-label={`Role for ${t.name}`} defaultValue={t.id === 'u2' ? 'Approver' : t.id === 'u4' ? 'Viewer' : 'Editor'} onChange={e => st.toast(`${t.name} is now ${e.target.value}`)}>{['Viewer', 'Editor', 'Publisher', 'Approver'].map(r => <option key={r}>{r}</option>)}</select>}</div>)}</div>
        <div className="tiny muted">Viewers can comment · Editors can change drafts · Publishers can publish · Approvers sign off versions</div>
        <div className="divider" />
        <button className="btn" style={{ justifySelf: 'start' }} onClick={() => navigator.clipboard?.writeText(`journey://${j.id}`).then(() => st.toast('Link copied'), () => st.toast('Clipboard blocked', 'err'))}><Copy size={14} />Copy journey link</button>
      </div>
    </Modal>
  );
}
const require_team = () => TEAM;

/* ------------------------------------------------------------ templates & AI */
/** Draft a journey from a description: closest template when one fits, otherwise a generic flow built from the channels and timing mentioned. */
export function aiDraft(p: string): { journey: Journey; how: string } {
  const t = matchTemplate(p);
  const name = p.length < 60 ? p.charAt(0).toUpperCase() + p.slice(1) : '';
  if (t) return { journey: journeyFromTemplate(t, name || t.name), how: `Drafted from the closest template, “${t.name}” — review every step` };
  const s = p.toLowerCase();
  const g = new G();
  const ev = /search/.test(s) ? 'search_performed' : /view/.test(s) ? 'property_viewed' : /book|reserv/.test(s) ? 'booking_confirmed' : /check.?out/.test(s) ? 'checked_out' : /sign.?up|account/.test(s) ? 'account_created' : '';
  const dateTrig = /before|ahead|check.?in|visa|passport|trip|travel date/.test(s) && !ev;
  const start = dateTrig ? g.add('trigger_date', { attribute: 'next_check_in_date', offset: Number((s.match(/(\d+)\s*days?/) || [])[1] || 14), direction: 'before', time: '10:00' }, 'Before check-in') : g.add('trigger_event', { event: ev }, ev ? undefined : 'Choose a trigger event');
  const chans = (['email', 'push', 'sms', 'whatsapp', 'in_app'] as const).filter(c => new RegExp(c === 'in_app' ? 'in.?app' : c === 'push' ? 'push|notification' : c === 'sms' ? 'sms|text' : c).test(s));
  const list = chans.length ? chans : ['email'];
  let prev = start;
  const words = p.replace(/[^\w\s-]/g, '').split(/\s+/).slice(0, 6).join(' ');
  list.forEach((c, i) => {
    if (i > 0) { const d = g.add('delay', { amount: 1, unit: 'days' }, 'Wait 1 day'); g.link(prev, d); prev = d; }
    const m = g.add(c, {}, `${defOf(c)!.label}: ${words || 'message'}`); g.link(prev, m); prev = m;
  });
  const x = g.add('exit', {}, 'Exit'); g.link(prev, x);
  const { nodes, edges } = g.out();
  const now = Date.now();
  return { journey: { id: uid('j'), name: name || 'AI draft', description: p, status: 'draft', tags: ['AI draft'], folder: 'Unsorted', owner: 'u1', createdAt: now, updatedAt: now, nodes, edges, settings: defaultSettings(), versions: [], comments: [], activity: [{ at: now, who: 'You', what: 'Drafted with AI' }], seed: Math.floor(Math.random() * 1000) }, how: 'No template matched closely, so AI drafted a starter flow from the channels and timing you mentioned — fill in the trigger and message copy' };
}
function matchTemplate(p: string) {
  const s = p.toLowerCase();
  const rules: [RegExp, string][] = [[/abandon|cart|checkout|left.*book/, 't_abandon'], [/price|drop|wishlist|saved/, 't_price'], [/pre.?trip|upsell|taxi|before (the )?(trip|stay|check)/, 't_pretrip'], [/arriv|land|airport|in.?stay|during/, 't_instay'], [/review|feedback|rating|after (the )?stay|post.?stay/, 't_review'], [/win.?back|lapsed|churn|inactive|re.?engag/, 't_winback'], [/welcome|onboard|sign.?up|new (user|member)|install/, 't_welcome'], [/cancel/, 't_cancel'], [/flight|cross.?sell/, 't_xsell'], [/birthday|anniversary/, 't_bday'], [/pay|payment|pay.?later/, 't_paylater'], [/tier|loyal|upgrade|level/, 't_tier']];
  const hit = rules.find(([re]) => re.test(s));
  return hit ? TEMPLATES.find(t => t.id === hit[1]) : undefined;
}

export function TemplateGallery() {
  const st = useStore();
  const [stage, setStage] = useState('All'); const [q, setQ] = useState(''); const [prompt, setPrompt] = useState(''); const [busy, setBusy] = useState(false);
  const stages = ['All', ...new Set(TEMPLATES.map(t => t.stage))];
  const list = TEMPLATES.filter(t => (stage === 'All' || t.stage === stage) && (!q || (t.name + t.desc + t.tags.join(' ')).toLowerCase().includes(q.toLowerCase())));
  const ai = () => {
    if (!prompt.trim()) return; setBusy(true);
    setTimeout(() => { const r = aiDraft(prompt); setBusy(false); st.set({ templatesOpen: false }); st.createJourney(undefined, undefined, r.journey); st.toast(r.how, 'info'); }, 900);
  };
  return (
    <Modal title="Start a journey" icon={<LayoutTemplate size={18} />} onClose={() => st.set({ templatesOpen: false })} size="wide">
      <div className="stack">
        <div className="ai-card"><div className="ah"><Sparkles size={16} />Describe it and AI drafts the journey</div>
          <div className="row"><input className="input" placeholder="e.g. Remind travelers who abandoned checkout, push first then email, alert VIP desk for big carts" aria-label="Describe your journey" value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => e.key === 'Enter' && ai()} /><button className="btn primary" disabled={busy || !prompt.trim()} onClick={ai}>{busy ? 'Drafting…' : 'Generate'}</button></div>
        </div>
        <div className="toolbar">
          <div className="search" style={{ width: 240 }}><Search size={15} /><input className="input" placeholder="Search templates" aria-label="Search templates" value={q} onChange={e => setQ(e.target.value)} /></div>
          <div className="row wrap" style={{ gap: 6 }}>{stages.map(s => <button key={s} className={'chip' + (stage === s ? ' sel' : '')} aria-pressed={stage === s} onClick={() => setStage(s)}>{s}</button>)}</div>
        </div>
        <div className="tgrid">
          <button className="tcard" onClick={() => { st.set({ templatesOpen: false }); st.createJourney(); }}>
            <div className="tprev"><Plus size={30} className="muted" /></div>
            <div className="tb"><b>Blank journey</b><p>Start from a single trigger and build your own flow.</p></div>
          </button>
          {list.map(t => (
            <button className="tcard" key={t.id} onClick={() => { st.set({ templatesOpen: false }); st.createJourney(t.id); st.toast(`Created from “${t.name}”`); }}>
              <div className="tprev"><MiniGraph t={t} /></div>
              <div className="tb"><div className="row"><span className="chip">{t.stage}</span><span className="spacer" /><span className="tiny muted">Goal: {t.goal}</span></div><b>{t.name}</b><p>{t.desc}</p></div>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
export { StatusPill, Clock, Users, catColor };

export function ImportDialog() {
  const st = useStore(); const j = st.cur()!;
  const [txt, setTxt] = useState(''); const [err, setErr] = useState('');
  const close = () => st.set({ importOpen: false } as any);
  const go = () => {
    try {
      const d = JSON.parse(txt);
      if (!Array.isArray(d.nodes) || !Array.isArray(d.edges)) throw new Error('JSON must contain "nodes" and "edges" arrays');
      const bad = d.nodes.find((n: any) => n?.type === 'journey' && !defOf(n?.data?.kind));
      if (bad) throw new Error(`Unknown step type “${bad?.data?.kind}”`);
      const g = sanitizeJourneyGraph(d.nodes, d.edges);
      if (!g.nodes.length) throw new Error('No valid steps found in this JSON');
      const settings = d.settings && typeof d.settings === 'object' ? (() => { const base = structuredClone(j.settings) as any; for (const k of Object.keys(base)) if (d.settings[k] && typeof d.settings[k] === typeof base[k]) base[k] = typeof base[k] === 'object' ? { ...base[k], ...d.settings[k] } : d.settings[k]; return base; })() : undefined;
      st.push(); st.patchJourney({ nodes: g.nodes, edges: g.edges, ...(settings ? { settings } : {}) });
      st.toast(`Imported ${g.nodes.length} steps${g.dropped ? ` — skipped ${g.dropped} invalid item${g.dropped > 1 ? 's' : ''}` : ''}`, g.dropped ? 'info' : 'ok', { label: 'Undo', fn: () => st.undo() }); close();
    } catch (e: any) { setErr(e.message || 'Invalid JSON'); }
  };
  return (
    <Modal title="Import journey JSON" onClose={close} footer={<><button className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!txt.trim()} onClick={go}>Replace canvas</button></>}>
      <div className="stack tight">
        <div className="callout warn"><AlertTriangle size={16} />Importing replaces the current canvas. You can undo afterwards.</div>
        <textarea className={'input mono' + (err ? ' err' : '')} rows={12} aria-label="Journey JSON" placeholder='{"format":"journey-studio/v1","nodes":[…],"edges":[…]}' value={txt} onChange={e => { setTxt(e.target.value); setErr(''); }} />
        {err && <div className="small down" role="alert">{err}</div>}
      </div>
    </Modal>
  );
}
