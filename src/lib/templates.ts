import type { JNode, JEdge, Journey, JourneySettings, Rule } from './types';
import { defOf, uid, rule } from './catalog';
import { autoLayout } from './layout';

export const defaultSettings = (over: Partial<JourneySettings> = {}): JourneySettings => ({
  goal: { event: 'booking_confirmed', windowDays: 7, exitOnGoal: true, secondary: ['email_clicked'], attribution: 'Last touch', revenueProp: 'total_price' },
  exitCriteria: { events: [], segments: [] },
  entry: { reentry: 'after_days', reentryDays: 30, maxEntriesPerUser: 5, dailyCap: 0, totalCap: 0, exclusionSegments: ['seg_suppress'], requireConsent: true },
  delivery: { timezone: "Traveler's local time zone", quietHours: true, quietStart: '21:00', quietEnd: '08:00', quietBehavior: 'delay', frequencyCap: true, capCount: 4, capDays: 7, priority: 'medium', rateLimit: 0 },
  schedule: { start: '', end: '', startMode: 'now' },
  audience: { controlGroupPct: 5, globalHoldout: true, testSegment: 'seg_internal' },
  compliance: { gdpr: true, suppressionSegment: 'seg_suppress', transactionalBypass: true, dataRetentionDays: 90 },
  localization: { defaultLocale: 'en', locales: ['en'], fallback: 'default' },
  approvals: { required: true, approvers: ['u2'] },
  conversionCurrency: 'EUR',
  ...over,
});

/** Tiny graph builder used by templates and the AI generator */
export class G {
  nodes: JNode[] = []; edges: JEdge[] = [];
  add(kind: string, cfg: Record<string, any> = {}, label?: string, ctx?: string): string {
    const d = defOf(kind)!; const id = uid('n');
    const config = { ...d.defaults(ctx), ...cfg };
    this.nodes.push({ id, type: 'journey', position: { x: 0, y: 0 }, data: { kind, label: label || d.label, config } });
    return id;
  }
  link(src: string, tgt: string, handle = 'next') { this.edges.push({ id: uid('e'), source: src, sourceHandle: handle, target: tgt, type: 'journey' }); return tgt; }
  chain(...ids: string[]) { for (let i = 0; i < ids.length - 1; i++) this.link(ids[i], ids[i + 1]); return ids[ids.length - 1]; }
  note(text: string, x: number, y: number, color = 'yellow') { this.nodes.push({ id: uid('note'), type: 'note', position: { x, y }, data: { kind: 'note', label: 'Note', config: { text, color } }, style: { width: 230 } }); }
  out() { return { nodes: autoLayout(this.nodes, this.edges), edges: this.edges }; }
  handle(nodeId: string, i: number) { const n = this.nodes.find(x => x.id === nodeId)!; return defOf(n.data.kind)!.outputs(n.data.config)[i].id; }
}
const grp = (rules: Rule[], combinator: 'and' | 'or' = 'and') => ({ id: uid('g'), combinator, rules });

export interface Template { id: string; name: string; stage: string; desc: string; channels: string[]; goal: string; build: () => { nodes: JNode[]; edges: JEdge[] }; settings?: Partial<JourneySettings>; tags: string[] }

export const TEMPLATES: Template[] = [
  {
    id: 't_abandon', name: 'Abandoned checkout recovery', stage: 'Conversion', goal: 'Booking confirmed', channels: ['push', 'email', 'ads'], tags: ['Recovery', 'Real-time'],
    desc: 'Win back travelers who left the booking flow, with channel-aware follow-ups, a VIP desk alert for high-value carts and paid retargeting.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_event', { event: 'booking_abandoned', propFilters: [{ prop: 'step', op: 'is_not', value: 'Room selection' }] }, 'Checkout abandoned');
      const d = g.add('delay', { amount: 1, unit: 'hours' }, 'Wait 1 hour');
      const c = g.add('condition', { rules: grp([rule({ source: 'attribute', field: 'push_enabled', op: 'is_true' }), rule({ source: 'attribute', field: 'app_installed', op: 'is_true' })]) }, 'Reachable by push?');
      const p = g.add('push', {}, 'Push: finish your booking', 'abandon');
      const e = g.add('email', { sto: true }, 'Email: your room is waiting', 'abandon');
      const w = g.add('wait_event', { event: 'booking_confirmed', timeout: 24, unit: 'hours' }, 'Booked within 24h?');
      const goal = g.add('goal', { name: 'Recovered booking' }, 'Recovered booking');
      const vip = g.add('condition', { rules: grp([rule({ source: 'attribute', field: 'lifetime_value', op: 'gt', value: 2000 })]) }, 'High-value traveler?');
      const task = g.add('agent_task', {}, 'Alert VIP desk');
      const reco = g.add('recommendation', { strategy: 'Similar to last viewed property' }, 'Similar stays');
      const e2 = g.add('email', {}, 'Email: similar stays', 'abandon');
      const ads = g.add('ads', {}, 'Retarget on Google & Meta');
      const x = g.add('exit', { reason: 'Recovery sequence finished' }, 'Exit');
      g.chain(t, d, c); g.link(c, p, 'yes'); g.link(c, e, 'no'); g.link(p, w); g.link(e, w);
      g.link(w, goal, 'yes'); g.link(w, vip, 'timeout'); g.link(vip, task, 'yes'); g.link(vip, reco, 'no'); g.chain(reco, e2, ads, x);
      return g.out();
    },
    settings: { exitCriteria: { events: ['booking_confirmed'], segments: [] } },
  },
  {
    id: 't_price', name: 'Wishlist price-drop alert', stage: 'Conversion', goal: 'Booking confirmed', channels: ['push', 'email', 'whatsapp'], tags: ['Real-time', 'AI'],
    desc: 'When a saved property gets at least 10% cheaper, alert travelers on the channel each one is most likely to open.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_event', { event: 'price_dropped', propFilters: [{ prop: 'drop_pct', op: 'gte', value: 10 }] }, 'Saved property price drop');
      const opt = g.add('channel_optimizer', {}, 'Best channel per traveler');
      const p = g.add('push', {}, 'Push: price dropped', 'price');
      const e = g.add('email', {}, 'Email: price dropped', 'price');
      const wa = g.add('whatsapp', {}, 'WhatsApp: price dropped', 'price');
      const w = g.add('wait_event', { event: 'booking_confirmed', timeout: 2, unit: 'days' }, 'Booked within 2 days?');
      const goal = g.add('goal', { name: 'Booked after alert' }, 'Booked after alert');
      const x = g.add('exit', { reason: 'No booking' }, 'Exit');
      g.link(t, opt); g.link(opt, p, 'push'); g.link(opt, e, 'email'); g.link(opt, wa, 'whatsapp'); g.link(p, w); g.link(e, w); g.link(wa, w);
      g.link(w, goal, 'yes'); g.link(w, x, 'timeout');
      return g.out();
    },
    settings: { entry: { ...defaultSettings().entry, reentry: 'after_days', reentryDays: 3 } },
  },
  {
    id: 't_pretrip', name: 'Pre-trip upsell & reminders', stage: 'Pre-trip', goal: 'Ancillary booked', channels: ['email', 'push'], tags: ['Ancillaries', 'Date-based'],
    desc: 'From confirmation to check-in: transactional confirmation, persona-based upsells (taxi, car, attractions), and a weather-aware push 2 days out.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_event', { event: 'booking_confirmed' }, 'Booking confirmed');
      const conf = g.add('email', { messageType: 'transactional', subscriptionGroup: 'Trip updates (transactional)' }, 'Email: booking confirmation', 'pretrip');
      const d1 = g.add('delay', { mode: 'until_attr', attribute: 'next_check_in_date', offset: 7, direction: 'before', time: '10:00' }, '7 days before check-in');
      const ms = g.add('multi_split', {
        branches: [
          { id: uid('br'), name: 'Business', rules: grp([rule({ source: 'attribute', field: 'travel_persona', op: 'is', value: 'Business' })]) },
          { id: uid('br'), name: 'Family', rules: grp([rule({ source: 'attribute', field: 'travel_persona', op: 'is', value: 'Family' })]) },
        ], everyoneElse: true,
      }, 'Split by travel persona');
      const biz = g.add('email', {}, 'Email: airport taxi & late checkout', 'pretrip');
      const recoF = g.add('recommendation', { strategy: 'Next-trip ancillaries (taxi, car, attractions)', count: 4 }, 'Family attractions');
      const fam = g.add('email', {}, 'Email: family things to do', 'pretrip');
      const oth = g.add('push', {}, 'Push: add an airport taxi', 'pretrip');
      const d2 = g.add('delay', { mode: 'until_attr', attribute: 'next_check_in_date', offset: 2, direction: 'before', time: '09:00' }, '2 days before check-in');
      const wx = g.add('data_lookup', { source: 'Destination weather forecast', saveAs: 'weather' }, 'Get destination weather');
      const p2 = g.add('push', { messageType: 'transactional' }, 'Push: pack for the weather', 'pretrip');
      const x = g.add('exit', { reason: 'Trip started' }, 'Exit');
      g.chain(t, conf, d1, ms); g.link(ms, biz, g.handle(ms, 0)); g.link(ms, recoF, g.handle(ms, 1)); g.link(ms, oth, 'else'); g.link(recoF, fam);
      g.link(biz, d2); g.link(fam, d2); g.link(oth, d2); g.chain(d2, wx, p2, x);
      return g.out();
    },
    settings: { goal: { ...defaultSettings().goal, event: 'taxi_booked', secondary: ['car_booked', 'attraction_booked'] }, exitCriteria: { events: ['booking_cancelled'], segments: [] } },
  },
  {
    id: 't_instay', name: 'Arrival & in-stay experiences', stage: 'In-trip', goal: 'Attraction booked', channels: ['push', 'in_app'], tags: ['Location', 'Ancillaries'],
    desc: 'Greet travelers when they land at their destination airport, offer a taxi, then surface local experiences the next morning.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_geo', {}, 'Lands at destination airport');
      const c = g.add('condition', { rules: grp([rule({ source: 'event', field: 'taxi_booked', op: 'did_not', within: 30 })]) }, 'No taxi booked yet?');
      const p = g.add('push', {}, 'Push: welcome + taxi offer', 'pretrip');
      const d = g.add('delay', { mode: 'until_time', time: '09:30', weekdays: [] }, 'Next morning 09:30');
      const r = g.add('recommendation', { strategy: 'Next-trip ancillaries (taxi, car, attractions)' }, 'Top local experiences');
      const ia = g.add('in_app', {}, 'In-app: things to do today', 'pretrip');
      const x = g.add('exit', {}, 'Exit');
      g.link(t, c); g.link(c, p, 'yes'); g.link(c, d, 'no'); g.link(p, d); g.chain(d, r, ia, x);
      return g.out();
    },
    settings: { goal: { ...defaultSettings().goal, event: 'attraction_booked' } },
  },
  {
    id: 't_review', name: 'Post-stay review & reward', stage: 'Post-trip', goal: 'Review submitted', channels: ['email', 'push'], tags: ['Reviews', 'Loyalty'],
    desc: 'Ask for a review the day after checkout, reward reviewers with points, and route low scores to service recovery.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_event', { event: 'checked_out' }, 'Checked out');
      const d = g.add('delay', { amount: 1, unit: 'days' }, 'Wait 1 day');
      const e = g.add('email', { subscriptionGroup: 'Surveys & reviews' }, 'Email: how was your stay?', 'review');
      const w = g.add('wait_event', { event: 'review_submitted', timeout: 5, unit: 'days' }, 'Reviewed within 5 days?');
      const l = g.add('loyalty', { type: 'points', amount: 50, reason: 'Thanks for your review' }, '+50 points');
      const c = g.add('condition', { rules: grp([rule({ source: 'event', field: 'review_submitted', op: 'did', within: 7, propFilters: [{ prop: 'score', op: 'gte', value: 8 }] })]) }, 'Score 8 or higher?');
      const happy = g.add('email', {}, 'Email: plan your next trip', 'generic');
      const sad = g.add('agent_task', { destination: 'Zendesk — Guest relations', assignee: 'Service recovery team', message: 'Low review score from {{first_name}} for {{property_name}}' }, 'Service recovery task');
      const p = g.add('push', {}, 'Push: review reminder', 'review');
      const x = g.add('exit', {}, 'Exit');
      g.chain(t, d, e, w); g.link(w, l, 'yes'); g.link(w, p, 'timeout'); g.link(l, c); g.link(c, happy, 'yes'); g.link(c, sad, 'no'); g.link(p, x);
      return g.out();
    },
    settings: { goal: { ...defaultSettings().goal, event: 'review_submitted' } },
  },
  {
    id: 't_winback', name: 'Lapsed traveler win-back', stage: 'Win-back', goal: 'Booking confirmed', channels: ['email', 'ads'], tags: ['AI', 'Voucher', 'Recurring'],
    desc: 'Weekly sweep of lapsed travelers, split by predicted churn risk: vouchers for high risk, inspiration for medium, with a 10% control group.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_segment', { segment: 'seg_lapsed', cadence: 'weekly', days: ['Tue'], time: '10:00' }, 'Lapsed 12+ months (weekly)');
      const ab = g.add('ab_split', {}, 'Incrementality test');
      const pr = g.add('predictive_split', { model: 'churn_risk' }, 'Churn risk');
      const v = g.add('voucher', {}, 'Issue 15% voucher');
      const e1 = g.add('email', {}, 'Email: we miss you −15%', 'winback');
      const rec = g.add('recommendation', { strategy: 'Destinations like past trips' }, 'Destinations like past trips');
      const e2 = g.add('email', {}, 'Email: inspiration', 'generic');
      const ads = g.add('ads', { audienceName: 'Win-back lookalike seed' }, 'Meta lookalike seed');
      const ctl = g.add('exit', { reason: 'Control group' }, 'Control (no message)');
      const x = g.add('exit', {}, 'Exit');
      g.link(t, ab); g.link(ab, pr, g.handle(ab, 0)); g.link(ab, e2, g.handle(ab, 1)); g.link(ab, ctl, g.handle(ab, 2));
      g.link(pr, v, 'High'); g.link(pr, rec, 'Medium'); g.link(pr, ads, 'Low'); g.link(v, e1); g.link(rec, x); g.link(e1, x);
      return g.out();
    },
  },
  {
    id: 't_welcome', name: 'Welcome & app onboarding', stage: 'Onboarding', goal: 'First booking', channels: ['email', 'in_app', 'push'], tags: ['Onboarding'],
    desc: 'Welcome new members, nudge them into the app with a first-booking voucher, and turn on price alerts.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_event', { event: 'account_created' }, 'Account created');
      const e = g.add('email', {}, 'Email: welcome', 'welcome');
      const d = g.add('delay', { amount: 1, unit: 'days' }, 'Wait 1 day');
      const c = g.add('condition', { rules: grp([rule({ source: 'attribute', field: 'app_installed', op: 'is_true' })]) }, 'Has the app?');
      const ia = g.add('in_app', {}, 'In-app: turn on price alerts', 'welcome');
      const v = g.add('voucher', { pool: 'APPFIRST10 — 10% first app booking' }, 'First-booking voucher');
      const e2 = g.add('email', {}, 'Email: get the app, save 10%', 'welcome');
      const w = g.add('wait_event', { event: 'booking_confirmed', timeout: 7, unit: 'days' }, 'Booked within 7 days?');
      const goal = g.add('goal', { name: 'First booking' }, 'First booking');
      const e3 = g.add('email', {}, 'Email: trending stays', 'generic');
      const x = g.add('exit', {}, 'Exit');
      g.chain(t, e, d, c); g.link(c, ia, 'yes'); g.link(c, v, 'no'); g.link(v, e2); g.link(ia, w); g.link(e2, w); g.link(w, goal, 'yes'); g.link(w, e3, 'timeout'); g.link(e3, x);
      return g.out();
    },
  },
  {
    id: 't_cancel', name: 'Cancellation save', stage: 'Retention', goal: 'Re-booking', channels: ['email', 'sms'], tags: ['Recovery'],
    desc: 'Respond to cancellations by reason: price-match vouchers for “found cheaper”, flexible-date ideas for “change of plans”.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_event', { event: 'booking_cancelled' }, 'Booking cancelled');
      const ms = g.add('multi_split', {
        branches: [
          { id: uid('br'), name: 'Found cheaper', rules: grp([rule({ source: 'event', field: 'booking_cancelled', op: 'did', within: 1, propFilters: [{ prop: 'reason', op: 'is', value: 'Found cheaper' }] })]) },
          { id: uid('br'), name: 'Change of plans', rules: grp([rule({ source: 'event', field: 'booking_cancelled', op: 'did', within: 1, propFilters: [{ prop: 'reason', op: 'is', value: 'Change of plans' }] })]) },
        ], everyoneElse: true,
      }, 'Why did they cancel?');
      const v = g.add('voucher', { pool: 'SAVE-STAY — free cancellation upgrade' }, 'Price-match voucher');
      const e1 = g.add('email', {}, 'Email: we’ll beat that price', 'winback');
      const d = g.add('delay', { amount: 3, unit: 'days' }, 'Wait 3 days');
      const e2 = g.add('email', {}, 'Email: same trip, new dates?', 'generic');
      const s = g.add('sms', {}, 'SMS: rebook reminder', 'generic');
      const x = g.add('exit', {}, 'Exit');
      g.link(t, ms); g.link(ms, v, g.handle(ms, 0)); g.link(ms, d, g.handle(ms, 1)); g.link(ms, x, 'else'); g.link(v, e1); g.link(d, e2); g.link(e2, s);
      return g.out();
    },
  },
  {
    id: 't_xsell', name: 'Flight → hotel cross-sell', stage: 'Cross-sell', goal: 'Hotel booked', channels: ['email', 'push'], tags: ['Cross-sell', 'AI'],
    desc: 'Travelers who booked a flight without accommodation get hotel recommendations at their destination.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_event', { event: 'flight_booked', propFilters: [{ prop: 'has_hotel', op: 'is_false', value: '' }] }, 'Flight booked, no hotel');
      const d = g.add('delay', { amount: 2, unit: 'hours' }, 'Wait 2 hours');
      const r = g.add('recommendation', { strategy: 'Trending in searched destination', count: 6 }, 'Hotels at destination');
      const e = g.add('email', {}, 'Email: stays in {{destination}}', 'generic');
      const w = g.add('wait_event', { event: 'booking_confirmed', timeout: 3, unit: 'days' }, 'Hotel booked within 3 days?');
      const goal = g.add('goal', { name: 'Hotel attached' }, 'Hotel attached');
      const p = g.add('push', {}, 'Push: last-minute deals', 'generic');
      const x = g.add('exit', {}, 'Exit');
      g.chain(t, d, r, e, w); g.link(w, goal, 'yes'); g.link(w, p, 'timeout'); g.link(p, x);
      return g.out();
    },
  },
  {
    id: 't_bday', name: 'Birthday travel credit', stage: 'Loyalty', goal: 'Booking confirmed', channels: ['email'], tags: ['Date-based', 'Voucher'],
    desc: 'Every year on their birthday, opted-in members receive a €20 credit valid for 60 days.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_date', { attribute: 'birthday', offset: 0, direction: 'before', time: '09:00', recurring: true }, 'On birthday');
      const c = g.add('condition', { rules: grp([rule({ source: 'attribute', field: 'email_opt_in', op: 'is_true' })]) }, 'Email opt-in?');
      const v = g.add('voucher', { pool: 'BDAY20 — €20 birthday credit', expiryDays: 60 }, '€20 birthday credit');
      const e = g.add('email', {}, 'Email: happy birthday', 'winback');
      const ia = g.add('content_card', {}, 'Inbox card: your gift', 'winback');
      const x = g.add('exit', {}, 'Exit');
      g.chain(t, c); g.link(c, v, 'yes'); g.link(c, ia, 'no'); g.chain(v, e, x); g.link(ia, x);
      return g.out();
    },
  },
  {
    id: 't_paylater', name: 'Pay-later payment reminder', stage: 'Pre-trip', goal: 'Payment completed', channels: ['email', 'sms'], tags: ['Transactional'],
    desc: 'Transactional reminders for pay-later bookings, with a webhook to the payments service and SMS escalation.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_date', { attribute: 'next_check_in_date', offset: 5, direction: 'before', time: '10:00' }, '5 days before check-in');
      const c = g.add('condition', { rules: grp([rule({ source: 'attribute', field: 'pay_at_property', op: 'is_true' })]) }, 'Pay-later booking?');
      const e = g.add('email', { messageType: 'transactional', subscriptionGroup: 'Trip updates (transactional)' }, 'Email: payment due soon', 'pretrip');
      const w = g.add('wait_event', { event: 'payment_failed', timeout: 3, unit: 'days' }, 'Payment failed?');
      const s = g.add('sms', { messageType: 'transactional', subscriptionGroup: 'Trip updates (transactional)', content: { en: { body: 'Hi {{first_name}}, your payment for {{property_name | default: "your booking"}} did not go through. Update your card: {{short_link}}', senderId: 'TRAVEL', shortenLinks: true } } }, 'SMS: update payment');
      const wh = g.add('webhook', { url: 'https://payments.internal.example.com/v1/retry' }, 'Retry payment');
      const x = g.add('exit', {}, 'Exit'); const x2 = g.add('exit', { reason: 'Not pay-later' }, 'Exit');
      g.chain(t, c); g.link(c, e, 'yes'); g.link(c, x2, 'no'); g.link(e, w); g.link(w, s, 'yes'); g.link(w, x, 'timeout'); g.link(s, wh);
      return g.out();
    },
    settings: { audience: { controlGroupPct: 0, globalHoldout: false, testSegment: 'seg_internal' } },
  },
  {
    id: 't_tier', name: 'Loyalty tier upgrade', stage: 'Loyalty', goal: 'Booking confirmed', channels: ['email', 'in_app'], tags: ['Loyalty'],
    desc: 'Celebrate tier upgrades with bonus points and explain new perks across email and the app.',
    build: () => {
      const g = new G();
      const t = g.add('trigger_event', { event: 'loyalty_tier_changed', propFilters: [{ prop: 'new_tier', op: 'is', value: 'Level 2' }] }, 'Upgraded to Level 2');
      const l = g.add('loyalty', { amount: 500, reason: 'Welcome to Level 2' }, '+500 bonus points');
      const e = g.add('email', {}, 'Email: your new perks', 'welcome');
      const ia = g.add('in_app', {}, 'In-app: celebrate upgrade', 'welcome');
      const x = g.add('exit', {}, 'Exit');
      g.chain(t, l, e, ia, x);
      return g.out();
    },
  },
];

export function journeyFromTemplate(t: Template, name?: string, status: Journey['status'] = 'draft', seed = Math.floor(Math.random() * 1000)): Journey {
  const { nodes, edges } = t.build();
  const now = Date.now();
  return {
    id: uid('j'), name: name || t.name, description: t.desc, status, tags: [...t.tags], folder: t.stage, owner: 'u1',
    createdAt: now - 86400000 * (seed % 40 + 2), updatedAt: now - 3600000 * (seed % 30 + 1), nodes, edges,
    settings: defaultSettings(t.settings), versions: [], comments: [], activity: [{ at: now, who: 'You', what: `Created from template “${t.name}”` }], seed,
  };
}

/** A new journey starts empty: the canvas asks how travelers enter (measured against a pre-placed Event trigger, see docs/findings.md). */
export function blankJourney(): Journey {
  const now = Date.now(); const nodes: JNode[] = [];
  return { id: uid('j'), name: 'Untitled journey', description: '', status: 'draft', tags: [], folder: 'Unsorted', owner: 'u1', createdAt: now, updatedAt: now, nodes, edges: [], settings: defaultSettings(), versions: [], comments: [], activity: [{ at: now, who: 'You', what: 'Created journey' }], seed: Math.floor(Math.random() * 1000) };
}

export function seedWorkspace(): Journey[] {
  const day = 86400000; const now = Date.now();
  const mk = (tid: string, status: Journey['status'], seed: number, extra: Partial<Journey> = {}) => {
    const j = Object.assign(journeyFromTemplate(TEMPLATES.find(t => t.id === tid)!, undefined, status, seed), extra);
    if (['live', 'paused', 'scheduled', 'stopped'].includes(status)) {
      j.versions = [
        { id: uid('v'), number: 1, note: 'Initial launch', at: now - day * 34, author: 'Elena Kovač', status: 'published', snapshot: { nodes: j.nodes, edges: j.edges, settings: j.settings } },
        { id: uid('v'), number: 2, note: 'Added VIP desk alert & retargeting', at: now - day * 9, author: 'You', status: 'published', snapshot: { nodes: j.nodes, edges: j.edges, settings: j.settings } },
      ];
      j.liveVersion = 2;
      j.activity = [
        { at: now - day * 34, who: 'Elena Kovač', what: 'Published v1' },
        { at: now - day * 12, who: 'Tom Okafor', what: 'Edited copy in “Email: your room is waiting”' },
        { at: now - day * 9, who: 'You', what: 'Published v2' },
        { at: now - day * 2, who: 'Aiko Tanaka', what: 'Commented on “High-value traveler?”' },
      ];
    }
    return j;
  };
  const a = mk('t_abandon', 'live', 7);
  const cond = a.nodes.find(n => n.data.label === 'High-value traveler?');
  a.comments = [
    { id: uid('c'), nodeId: cond?.id, author: 'Aiko Tanaka', text: 'Should we lower the threshold to €1,500? 38% of abandoned carts from Level 3 members sit between €1.5k–2k.', at: now - day * 2, replies: [{ author: 'Elena Kovač', text: 'Let’s test it in v3 with a random split first.', at: now - day * 1.5 }] },
    { id: uid('c'), author: 'Tom Okafor', text: 'German and French translations for the recovery emails are ready for review.', at: now - day * 1 },
  ];
  return [
    a,
    mk('t_price', 'live', 21),
    mk('t_pretrip', 'live', 33),
    mk('t_review', 'paused', 48),
    mk('t_winback', 'scheduled', 52, { settings: defaultSettings({ schedule: { start: '2027-01-05T10:00', end: '', startMode: 'scheduled' } }) }),
    mk('t_welcome', 'in_review', 64, { approval: { requestedBy: 'Tom Okafor', at: now - day * 0.4, state: 'pending' } }),
    mk('t_xsell', 'draft', 71),
    mk('t_bday', 'stopped', 86),
  ];
}
