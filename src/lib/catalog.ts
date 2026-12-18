import {
  Users, Zap, CalendarClock, Webhook, MapPin, UsersRound, Mail, BellRing, MessageSquare, MessageCircle, AppWindow,
  MonitorSmartphone, LayoutTemplate, Inbox, Megaphone, Headset, Clock, Hourglass, GitBranch, Split, FlaskConical, Route,
  Gauge, Redo2, Target, LogOut, UserCog, ListPlus, Award, Ticket, BrainCircuit, Sparkles, Database, StickyNote, Trophy, Send, MessagesSquare, WalletCards, ArrowRightLeft,
} from 'lucide-react';
import type { Category, Output, Issue, RuleGroup, Rule } from './types';
import { isGroup } from './types';
import { attrLabel, eventLabel, segName, EVENTS, PREDICTIVE, SEGMENTS, fmt } from './data';

export const CATEGORIES: { id: Category; label: string; color: string; desc: string }[] = [
  { id: 'entry', label: 'Entry triggers', color: '#0e9f6e', desc: 'How travelers enter the journey' },
  { id: 'message', label: 'Channels', color: '#2f6bff', desc: 'Messages across owned and paid channels' },
  { id: 'flow', label: 'Timing & flow', color: '#d97706', desc: 'Delays, waits, throttles and jumps' },
  { id: 'split', label: 'Branching & testing', color: '#d6336c', desc: 'Conditions, splits and experiments' },
  { id: 'ai', label: 'Intelligence', color: '#7048e8', desc: 'Predictions, recommendations, optimisation' },
  { id: 'data', label: 'Data & actions', color: '#0c8599', desc: 'Profile updates, rewards and integrations' },
  { id: 'end', label: 'Goals & exits', color: '#64748b', desc: 'Conversion milestones and exits' },
];
export const catColor = (c: Category) => CATEGORIES.find(x => x.id === c)?.color || '#64748b';

let rid = 0;
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${(rid++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const emptyGroup = (): RuleGroup => ({ id: uid('g'), combinator: 'and', rules: [] });
export const rule = (r: Partial<Rule>): Rule => ({ id: uid('r'), source: 'attribute', field: '', op: 'is', value: '', ...r });

const OP_LABEL: Record<string, string> = {
  is: 'is', is_not: 'is not', contains: 'contains', not_contains: 'does not contain', starts: 'starts with', one_of: 'is one of', exists: 'exists', not_exists: 'does not exist',
  eq: '=', neq: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤', between: 'between', is_true: 'is true', is_false: 'is false',
  before: 'is before', after: 'is after', last_days: 'in last', next_days: 'in next', more_than_days_ago: 'more than', today: 'is today', anniversary_today: 'anniversary is today',
  did: 'has done', did_not: 'has not done', count_gte: 'done at least', in: 'is in', not_in: 'is not in',
  opened: 'opened', clicked: 'clicked', not_opened: 'did not open', not_clicked: 'did not click', converted: 'converted',
};
export const opLabel = (op: string) => OP_LABEL[op] || op;

export function describeRule(r: Rule): string {
  if (r.source === 'segment') return `${r.op === 'not_in' ? 'Not in' : 'In'} “${segName(r.value)}”`;
  if (r.source === 'event') {
    const base = `${r.op === 'did_not' ? 'Has not done' : r.op === 'count_gte' ? `Did ${r.value || 1}+ ×` : 'Did'} ${eventLabel(r.field)}`;
    return base + (r.within ? ` in last ${r.within}d` : '') + (r.propFilters?.length ? ` (${r.propFilters.length} filter${r.propFilters.length > 1 ? 's' : ''})` : '');
  }
  if (r.source === 'predictive') return `${PREDICTIVE.find(p => p.key === r.field)?.label.split(' (')[0] || r.field} is ${r.value || '…'}`;
  if (r.source === 'engagement') return `${opLabel(r.op)} ${r.field ? 'step “' + r.field + '”' : 'previous message'}`;
  const v = ['exists', 'not_exists', 'is_true', 'is_false', 'today', 'anniversary_today'].includes(r.op) ? '' :
    r.op === 'between' ? ` ${r.value}–${r.value2}` : ['last_days', 'next_days', 'more_than_days_ago'].includes(r.op) ? ` ${r.value} days${r.op === 'more_than_days_ago' ? ' ago' : ''}` :
      ` ${Array.isArray(r.value) ? r.value.join(', ') : r.value === '' || r.value == null ? '…' : r.value}`;
  return `${attrLabel(r.field) || 'Attribute'} ${opLabel(r.op)}${v}`;
}
export function describeGroup(g: RuleGroup, depth = 0): string {
  if (!g || !g.rules.length) return 'No conditions yet';
  const parts = g.rules.map(r => (isGroup(r) ? `(${describeGroup(r, depth + 1)})` : describeRule(r)));
  return parts.join(g.combinator === 'and' ? ' AND ' : ' OR ');
}
export function countRules(g: RuleGroup): number { return g ? g.rules.reduce((n, r) => n + (isGroup(r) ? countRules(r) : 1), 0) : 0; }
function ruleIssues(g: RuleGroup): string | null {
  if (!g || !g.rules.length) return 'Add at least one condition';
  for (const r of g.rules) {
    if (isGroup(r)) { const x = ruleIssues(r); if (x) return x; continue; }
    if (r.source === 'segment' && !r.value) return 'Pick a segment in every condition';
    if (r.source !== 'segment' && r.source !== 'engagement' && !r.field) return 'Every condition needs a field';
    if (r.source === 'attribute' && !['exists', 'not_exists', 'is_true', 'is_false', 'today', 'anniversary_today'].includes(r.op) && (r.value === '' || r.value == null)) return `“${attrLabel(r.field)}” needs a value`;
  }
  return null;
}

/* ---------------- default message content ---------------- */
export function defaultContent(kind: string, ctx = 'generic') {
  const promos: Record<string, any> = {
    abandon: { subject: 'Still thinking about {{event.property_name | default: "your stay"}}?', pre: 'Your dates are still available — for now.', head: 'Your room is waiting, {{first_name | default: "traveler"}}', body: 'Rooms at {{event.property_name}} in {{event.city}} are selling fast for your dates. Pick up right where you left off — your details are saved.', cta: 'Complete my booking', push: 'Your Lisbon stay is almost booked 🧳', sms: '{{first_name}}, your stay at {{event.property_name}} is still available. Finish booking: {{short_link}} Reply STOP to opt out' },
    price: { subject: 'Price drop: {{event.property_name}} is now {{event.drop_pct}}% cheaper', pre: 'A place on your wishlist just got cheaper.', head: 'Good news — prices just dropped', body: '{{event.property_name}} in {{event.city}} is now {{event.new_price | money}} per night. Lock in this price with free cancellation on most rooms.', cta: 'See the new price', push: '{{event.property_name}} just dropped {{event.drop_pct}}%', sms: 'Price drop! {{event.property_name}} now {{event.new_price | money}}/night. {{short_link}} STOP to opt out' },
    pretrip: { subject: 'Your {{next_trip_city}} trip is coming up', pre: 'Everything you need before check-in.', head: '{{next_trip_city}} in {{days_until_check_in}} days', body: 'Check-in is on {{next_check_in_date | date: "%a %d %b"}}. Book an airport taxi, add attractions and review your property details — all in one place.', cta: 'Manage my trip', push: '{{days_until_check_in}} days to {{next_trip_city}} — get ready ✈️', sms: 'Your {{next_trip_city}} trip starts {{next_check_in_date}}. Manage booking: {{short_link}}' },
    review: { subject: 'How was {{property_name}}?', pre: 'Your review helps millions of travelers.', head: 'Tell us about your stay', body: 'Rate {{property_name}} in under a minute and earn {{context.points_awarded | default: 50}} loyalty points.', cta: 'Write a review', push: 'How was your stay at {{property_name}}? ⭐', sms: 'Thanks for staying with us! Rate {{property_name}}: {{short_link}}' },
    winback: { subject: 'We miss you, {{first_name}} — here’s 15% off', pre: 'Your next getaway is on us (partly).', head: 'It’s been a while', body: 'Here are stays we think you’ll love, based on your past trips. Use code {{context.voucher_code}} for 15% off your next booking.', cta: 'Find my next stay', push: '15% off your next getaway, {{first_name}}', sms: '{{first_name}}, 15% off your next stay with code {{context.voucher_code}} {{short_link}} STOP to opt out' },
    welcome: { subject: 'Welcome aboard, {{first_name}} 👋', pre: 'Here’s how to get the most from your account.', head: 'Welcome to smarter travel', body: 'Save properties to wishlists, get price-drop alerts and unlock member deals from your first booking.', cta: 'Start exploring', push: 'Welcome! Turn on price alerts for your saved stays', sms: 'Welcome! Your account is ready. {{short_link}}' },
    generic: { subject: 'Hand-picked stays for you, {{first_name}}', pre: 'Deals in places you love.', head: 'Your next trip starts here', body: 'Based on your recent searches for {{last_search_destination}}, we found stays with great reviews and flexible cancellation.', cta: 'Explore stays', push: 'New deals in {{last_search_destination}}', sms: 'New deals in {{last_search_destination}}: {{short_link}} STOP to opt out' },
  };
  const p = promos[ctx] || promos.generic;
  switch (kind) {
    case 'email': return {
      fromName: 'Journey Studio Travel', fromEmail: 'deals@mail.example-ota.com', replyTo: 'support@example-ota.com', subject: p.subject, preheader: p.pre,
      blocks: [
        { id: uid('b'), type: 'hero', text: p.head },
        { id: uid('b'), type: 'text', text: p.body },
        { id: uid('b'), type: 'button', text: p.cta, url: 'https://www.example-ota.com/trip?utm_source=journey' },
        ...(ctx === 'pretrip' ? [{ id: uid('b'), type: 'booking', text: 'Booking summary' }] : [{ id: uid('b'), type: 'hotels', text: 'Recommended for you', count: 3 }]),
        { id: uid('b'), type: 'footer', text: 'You received this email because you opted in to travel deals. Unsubscribe · Preferences' },
      ],
    };
    case 'push': return { title: p.push, body: p.pre, deepLink: 'app://trip/{{booking_id}}', image: true, buttons: ['View', 'Later'] };
    case 'sms': return { body: p.sms, senderId: 'TRAVEL', shortenLinks: true };
    case 'chat_apps': return { app: 'LINE', template: 'deal_alert_v1', header: 'image', body: p.body, buttons: [p.cta] };
    case 'whatsapp': return { template: ctx === 'pretrip' ? 'trip_reminder_v3' : ctx === 'abandon' ? 'cart_reminder_v2' : 'deal_alert_v1', header: 'image', body: p.body, buttons: [p.cta, 'Talk to support'] };
    case 'in_app': return { layout: 'modal', title: p.head, body: p.body, cta: p.cta, trigger: 'Next app open', expiryDays: 7 };
    case 'web_push': return { title: p.push, body: p.pre, url: 'https://www.example-ota.com/' };
    case 'onsite': return { placement: 'Homepage hero', headline: p.head, body: p.pre, cta: p.cta, expiryDays: 14 };
    case 'content_card': return { title: p.head, body: p.pre, cta: p.cta, pinned: false, expiryDays: 14 };
  }
  return {};
}

const msgDefaults = (kind: string, ctx?: string) => ({
  name: '', messageType: 'marketing', subscriptionGroup: kind === 'sms' || kind === 'whatsapp' ? 'Marketing — Deals & inspiration' : 'Marketing — Deals & inspiration',
  sto: false, quietHours: true, frequencyCap: true, fallback: false, locales: ['en'], content: { en: defaultContent(kind, ctx) },
  abTest: { enabled: false, variants: [], metric: 'Click rate', autoWinnerHours: 24 }, utm: true, conversionEvent: 'booking_confirmed',
});

/* ---------------- node catalog ---------------- */
export interface NodeDef {
  kind: string; category: Category; label: string; desc: string; icon: any; keywords?: string;
  defaults: (ctx?: string) => Record<string, any>;
  outputs: (c: Record<string, any>) => Output[];
  summary: (c: Record<string, any>) => string[];
  validate: (c: Record<string, any>) => Issue[];
  isEntry?: boolean; isChannel?: boolean; terminal?: boolean;
}

const one: Output[] = [{ id: 'next', label: 'Next', tone: 'neutral' }];
const withFallback = (c: any): Output[] => (c.fallback ? [{ id: 'next', label: 'Sent', tone: 'yes' }, { id: 'fallback', label: 'Unreachable', tone: 'no' }] : one);
const durText = (n: number, u: string) => `${n} ${n === 1 ? u.replace(/s$/, '') : u}`;

const KNOWN_TOKENS = new Set(['first_name', 'last_name', 'loyalty_tier', 'loyalty_points', 'home_city', 'currency', 'next_trip_city', 'next_check_in_date', 'next_check_out_date', 'booking_id', 'property_name', 'last_search_destination', 'last_viewed_property', 'wishlist_count', 'short_link', 'days_until_check_in', 'destination', 'user_id', 'journey_name', 'email', 'phone', 'country', 'language']);
export function unknownTokens(text: string): string[] {
  const out: string[] = [];
  String(text || '').replace(/\{\{\s*([\w.]+)/g, (_m, k: string) => { if (!KNOWN_TOKENS.has(k) && !/^(event|context|api|hotel|item)\./.test(k) && !out.includes(k)) out.push(k); return ''; });
  return out;
}
const channelValidate = (kind: string) => (c: any): Issue[] => {
  const all: Issue[] = [];
  const locs: string[] = c.locales?.length ? c.locales : ['en'];
  locs.forEach((loc, li) => {
    const tag = locs.length > 1 ? `[${loc.toUpperCase()}] ` : '';
    channelValidateOne(kind, c, c.content?.[loc] || {}).forEach(i => { if (li === 0 || i.level === 'error' || !all.some(x => x.msg.endsWith(i.msg))) all.push({ ...i, msg: tag + i.msg }); });
  });
  if (c.abTest?.enabled) {
    const vs = c.abTest.variants || [];
    const sum = vs.reduce((s: number, v: any) => s + Number(v.weight || 0), 0);
    if (vs.length < 2) all.push({ level: 'error', msg: 'Message test needs at least 2 variants' });
    else if (vs.some((v: any) => !(Number(v.weight) >= 0 && Number(v.weight) <= 100) || !Number.isInteger(Number(v.weight)))) all.push({ level: 'error', msg: 'Variant weights must be whole numbers from 0 to 100' });
    else if (sum !== 100) all.push({ level: 'error', msg: `Variant weights add up to ${sum}%, not 100%` });
  }
  return all;
};
const channelValidateOne = (kind: string, c: any, content: any): Issue[] => {
  const out: Issue[] = [];
  const texts = [content.subject, content.preheader, content.title, content.body, content.headline, content.cta, ...(content.blocks || []).map((b: any) => b.text)].join(' ');
  const unk = unknownTokens(texts);
  if (unk.length) out.push({ level: 'warning', msg: `Unknown personalisation token${unk.length > 1 ? 's' : ''}: ${unk.map(u => '{{' + u + '}}').join(', ')}` });
  if (kind === 'email') (content.blocks || []).filter((b: any) => b.type === 'button' && b.url && !/^https:\/\//.test(b.url)).forEach(() => out.push({ level: 'warning', msg: 'A button link is not an https:// URL' }));
  if (kind === 'email') {
    if (!content.subject?.trim()) out.push({ level: 'error', msg: 'Email subject is empty' });
    if (!content.fromEmail?.includes('@')) out.push({ level: 'error', msg: 'Sender address is invalid' });
    if (!content.blocks?.length) out.push({ level: 'error', msg: 'Email body has no content blocks' });
    if (c.messageType === 'marketing' && !content.blocks?.some((b: any) => b.type === 'footer')) out.push({ level: 'warning', msg: 'Marketing email has no unsubscribe footer' });
    if ((content.subject || '').length > 70) out.push({ level: 'warning', msg: 'Subject line over 70 characters may be truncated' });
  }
  if (kind === 'push' && !content.title?.trim()) out.push({ level: 'error', msg: 'Push title is empty' });
  if (kind === 'sms') {
    if (!content.body?.trim()) out.push({ level: 'error', msg: 'SMS body is empty' });
    if ((content.body || '').length > 160) out.push({ level: 'warning', msg: `SMS is ${(content.body || '').length} chars — sends as ${Math.ceil((content.body || '').length / 153)} segments` });
    if (c.messageType === 'marketing' && !/stop/i.test(content.body || '')) out.push({ level: 'warning', msg: 'Marketing SMS should include opt-out (STOP) text' });
  }
  if ((kind === 'whatsapp' || kind === 'chat_apps') && !content.template) out.push({ level: 'error', msg: 'Choose an approved WhatsApp template' });
  if (['in_app', 'content_card', 'onsite'].includes(kind) && !(content.title || content.headline)?.trim()) out.push({ level: 'error', msg: 'Headline is empty' });
  if (kind === 'web_push' && !content.title?.trim()) out.push({ level: 'error', msg: 'Notification title is empty' });
  return out;
};
const channelSummary = (kind: string) => (c: any): string[] => {
  const content = c.content?.[c.locales?.[0] || 'en'] || {};
  const head = content.subject || content.title || content.headline || content.body || content.template || '';
  const lines = [head ? `“${String(head).replace(/\{\{\s*([\w.]+)[^}]*\}\}/g, '[$1]').slice(0, 64)}${head.length > 64 ? '…' : ''}”` : 'No content yet'];
  const tags = [];
  if (c.locales?.length > 1) tags.push(`${c.locales.length} languages`);
  if (c.abTest?.enabled) tags.push(`${c.abTest.variants.length} variants`);
  if (c.sto) tags.push('Smart send time');
  if (c.messageType === 'transactional') tags.push('Transactional');
  if (tags.length) lines.push(tags.join(' · '));
  return lines;
};
const channel = (kind: string, label: string, desc: string, icon: any, keywords = ''): NodeDef => ({
  kind, category: 'message', label, desc, icon, keywords, isChannel: true,
  defaults: (ctx) => msgDefaults(kind, ctx), outputs: withFallback, summary: channelSummary(kind), validate: channelValidate(kind),
});

export const NODE_DEFS: NodeDef[] = [
  /* ---------- Entry ---------- */
  {
    kind: 'trigger_segment', category: 'entry', label: 'Audience entry', icon: Users, isEntry: true, keywords: 'segment list batch scheduled recurring',
    desc: 'Enter travelers from a segment once, or on a recurring schedule',
    defaults: () => ({ segment: 'seg_active', exclude: [], cadence: 'once', time: '09:00', days: ['Mon'], filters: { id: uid('g'), combinator: 'and', rules: [] } }),
    outputs: () => one,
    summary: c => [segName(c.segment), c.cadence === 'once' ? 'Runs once at launch' : c.cadence === 'daily' ? `Daily at ${c.time}` : c.cadence === 'weekly' ? `Weekly ${c.days?.join(', ')} ${c.time}` : 'Real-time as travelers qualify'],
    validate: c => (c.segment ? [] : [{ level: 'error', msg: 'Choose an entry segment' }]),
  },
  {
    kind: 'trigger_event', category: 'entry', label: 'Event trigger', icon: Zap, isEntry: true, keywords: 'behaviour action real-time abandon search booking',
    desc: 'Enter in real time when a traveler performs an event',
    defaults: () => ({ event: '', propFilters: [], audience: 'seg_all', delayMins: 0, filters: { id: uid('g'), combinator: 'and', rules: [] } }),
    outputs: () => one,
    summary: c => [c.event ? `When “${eventLabel(c.event)}”` : 'No event selected', (c.propFilters?.length ? `${c.propFilters.length} property filter${c.propFilters.length > 1 ? 's' : ''} · ` : '') + `Audience: ${segName(c.audience)}`],
    validate: c => (c.event ? [] : [{ level: 'error', msg: 'Choose the event that starts this journey' }]),
  },
  {
    kind: 'trigger_date', category: 'entry', label: 'Date-based entry', icon: CalendarClock, isEntry: true, keywords: 'check-in birthday anniversary before after date',
    desc: 'Enter relative to a date — e.g. 7 days before check-in, on birthdays',
    defaults: () => ({ attribute: 'next_check_in_date', offset: 7, direction: 'before', time: '10:00', recurring: false }),
    outputs: () => one,
    summary: c => [`${c.offset === 0 ? 'On' : `${durText(c.offset, 'days')} ${c.direction}`} ${attrLabel(c.attribute).toLowerCase()}`, `At ${c.time} traveler time${c.recurring ? ' · every year' : ''}`],
    validate: c => (c.attribute ? [] : [{ level: 'error', msg: 'Choose a date attribute' }]),
  },
  {
    kind: 'trigger_audience_change', category: 'entry', label: 'Segment change', icon: UsersRound, isEntry: true, keywords: 'enter exit segment membership',
    desc: 'Enter when a traveler joins or leaves a segment',
    defaults: () => ({ segment: 'seg_l2', change: 'enters' }),
    outputs: () => one,
    summary: c => [`When traveler ${c.change} “${segName(c.segment)}”`],
    validate: c => (c.segment ? [] : [{ level: 'error', msg: 'Choose a segment' }]),
  },
  {
    kind: 'trigger_geo', category: 'entry', label: 'Location arrival', icon: MapPin, isEntry: true, keywords: 'geofence airport city location arrive',
    desc: 'Enter when a traveler’s device arrives at an airport, city or property',
    defaults: () => ({ placeType: 'Airport', match: 'Destination of upcoming trip', radius: 2, dwellMins: 10 }),
    outputs: () => one,
    summary: c => [`Arrives at ${c.placeType.toLowerCase()}`, `${c.match} · ${c.radius} km radius`],
    validate: () => [],
  },
  {
    kind: 'trigger_api', category: 'entry', label: 'API trigger', icon: Webhook, isEntry: true, keywords: 'api webhook server backend',
    desc: 'Enter from your backend with a REST call and custom payload',
    defaults: () => ({ endpoint: '/v2/journeys/{journey_id}/trigger', auth: 'API key', schema: '{\n  "user_id": "string",\n  "booking_id": "string",\n  "reason": "string"\n}' }),
    outputs: () => one,
    summary: () => ['POST /v2/journeys/…/trigger', 'Payload available as {{api.*}}'],
    validate: () => [],
  },

  /* ---------- Channels ---------- */
  channel('email', 'Email', 'Rich HTML email with dynamic travel content', Mail, 'newsletter html'),
  channel('push', 'Mobile push', 'iOS and Android push notification', BellRing, 'notification app'),
  channel('sms', 'SMS', 'Text message with short links', MessageSquare, 'text message'),
  channel('whatsapp', 'WhatsApp', 'Approved WhatsApp Business template', MessageCircle, 'chat conversational'),
  channel('in_app', 'In-app message', 'Modal, banner or full-screen in the app', AppWindow, 'modal popup banner'),
  channel('web_push', 'Web push', 'Browser notification', MonitorSmartphone, 'browser'),
  channel('onsite', 'Website personalization', 'Personalised banner or hero on the website', LayoutTemplate, 'web onsite banner'),
  channel('content_card', 'App inbox card', 'Persistent card in the in-app inbox', Inbox, 'content card feed'),
  channel('chat_apps', 'Chat apps & RCS', 'LINE, KakaoTalk, WeChat, Viber, Telegram or RCS business messages', MessagesSquare, 'line kakao wechat viber telegram rcs asia'),
  {
    kind: 'ads', category: 'message', label: 'Ad audience sync', icon: Megaphone, keywords: 'paid google meta facebook retargeting',
    desc: 'Add or remove travelers from paid-media audiences',
    defaults: () => ({ platforms: ['Google Ads (Customer Match)', 'Meta (Custom Audiences)'], action: 'add', audienceName: 'Journey — retarget abandoners', removeAfterDays: 14 }),
    outputs: () => one,
    summary: c => [`${c.action === 'add' ? 'Add to' : 'Remove from'} “${c.audienceName}”`, c.platforms.map((p: string) => p.split(' (')[0]).join(', ')],
    validate: c => (c.platforms?.length ? [] : [{ level: 'error', msg: 'Select at least one ad platform' }]),
  },

  /* ---------- Timing & flow ---------- */
  {
    kind: 'delay', category: 'flow', label: 'Delay', icon: Clock, keywords: 'wait time pause',
    desc: 'Wait for a duration, until a date, or until a time of day',
    defaults: () => ({ mode: 'duration', amount: 1, unit: 'days', attribute: 'next_check_in_date', offset: 2, direction: 'before', time: '09:00', weekdays: [], intelligent: false }),
    outputs: () => one,
    summary: c => [
      c.mode === 'duration' ? `Wait ${durText(c.amount, c.unit)}` : c.mode === 'until_attr' ? `Until ${c.offset ? durText(c.offset, 'days') + ' ' + c.direction + ' ' : ''}${attrLabel(c.attribute).toLowerCase()}` : `Until next ${c.weekdays?.length ? c.weekdays.join('/') : 'day'} at ${c.time}`,
      ...(c.intelligent ? ['Intelligent timing on'] : []),
    ],
    validate: c => (c.mode === 'duration' && !(c.amount > 0) ? [{ level: 'error', msg: 'Delay must be longer than 0' }] : []),
  },
  {
    kind: 'wait_event', category: 'flow', label: 'Wait for event', icon: Hourglass, keywords: 'listen until timeout',
    desc: 'Hold travelers until they do something, with a timeout path',
    defaults: () => ({ event: 'booking_confirmed', propFilters: [], timeout: 3, unit: 'days' }),
    outputs: () => [{ id: 'yes', label: 'Event happened', tone: 'yes' }, { id: 'timeout', label: 'Timed out', tone: 'no' }],
    summary: c => [c.event ? `Wait for “${eventLabel(c.event)}”` : 'No event selected', `Up to ${durText(c.timeout, c.unit)}`],
    validate: c => [...(c.event ? [] : [{ level: 'error' as const, msg: 'Choose an event to wait for' }]), ...(c.timeout > 0 ? [] : [{ level: 'error' as const, msg: 'Timeout must be longer than 0' }])],
  },
  {
    kind: 'throttle', category: 'flow', label: 'Rate limit', icon: Gauge, keywords: 'throttle capacity call center',
    desc: 'Cap how many travelers pass per hour (protects call centres & partners)',
    defaults: () => ({ perHour: 5000, overflow: 'queue' }),
    outputs: () => one,
    summary: c => [`Max ${fmt(c.perHour)} travelers / hour`, c.overflow === 'queue' ? 'Overflow is queued' : 'Overflow exits'],
    validate: c => (c.perHour > 0 ? [] : [{ level: 'error', msg: 'Rate must be above 0' }]),
  },
  {
    kind: 'jump', category: 'flow', label: 'Jump to step', icon: Redo2, keywords: 'goto loop repeat',
    desc: 'Send travelers to another step (loops & re-use)', terminal: true,
    defaults: () => ({ target: '', maxLoops: 3 }),
    outputs: () => [],
    summary: c => [c.target ? 'Jumps to linked step' : 'No target selected', `Max ${c.maxLoops} loops per traveler`],
    validate: c => (c.target ? [] : [{ level: 'error', msg: 'Choose the step to jump to' }]),
  },

  /* ---------- Branching ---------- */
  {
    kind: 'condition', category: 'split', label: 'If / else', icon: GitBranch, keywords: 'condition decision filter branch yes no',
    desc: 'Branch on attributes, behaviour, segments or engagement',
    defaults: () => ({ rules: { id: uid('g'), combinator: 'and', rules: [] } }),
    outputs: () => [{ id: 'yes', label: 'Yes', tone: 'yes' }, { id: 'no', label: 'No', tone: 'no' }],
    summary: c => [describeGroup(c.rules).slice(0, 90)],
    validate: c => { const x = ruleIssues(c.rules); return x ? [{ level: 'error', msg: x }] : []; },
  },
  {
    kind: 'multi_split', category: 'split', label: 'Multi-way split', icon: Split, keywords: 'audience paths persona branch switch',
    desc: 'Route travelers into up to 8 paths by priority-ordered rules',
    defaults: () => ({ branches: [{ id: uid('br'), name: 'Path 1', rules: { id: uid('g'), combinator: 'and', rules: [] } }, { id: uid('br'), name: 'Path 2', rules: { id: uid('g'), combinator: 'and', rules: [] } }], everyoneElse: true }),
    outputs: c => [...c.branches.map((b: any) => ({ id: b.id, label: b.name, tone: 'neutral' as const })), ...(c.everyoneElse ? [{ id: 'else', label: 'Everyone else', tone: 'muted' as const }] : [])],
    summary: c => [`${c.branches.length} paths${c.everyoneElse ? ' + everyone else' : ''}`, 'First matching path wins'],
    validate: c => { const out: Issue[] = []; c.branches.forEach((b: any) => { const x = ruleIssues(b.rules); if (x) out.push({ level: 'error', msg: `${b.name}: ${x}` }); }); return out; },
  },
  {
    kind: 'ab_split', category: 'split', label: 'Random split', icon: FlaskConical, keywords: 'ab test experiment control holdout percentage',
    desc: 'Randomly split traffic between paths, with an optional control',
    defaults: () => ({ variants: [{ id: uid('v'), name: 'Variant A', weight: 45 }, { id: uid('v'), name: 'Variant B', weight: 45 }, { id: uid('v'), name: 'Control', weight: 10, control: true }], sticky: true }),
    outputs: c => c.variants.map((v: any) => ({ id: v.id, label: `${v.name} · ${v.weight}%`, tone: v.control ? 'muted' : 'neutral' })),
    summary: c => [c.variants.map((v: any) => `${v.name} ${v.weight}%`).join(' / ')],
    validate: c => {
      if (c.variants.some((v: any) => !(Number(v.weight) >= 0 && Number(v.weight) <= 100) || !Number.isInteger(Number(v.weight)))) return [{ level: 'error', msg: 'Each split weight must be a whole number from 0 to 100' }];
      const s = c.variants.reduce((a: number, v: any) => a + Number(v.weight || 0), 0);
      const dup = new Set(c.variants.map((v: any) => v.name.trim())).size !== c.variants.length;
      return [...(s === 100 ? [] : [{ level: 'error' as const, msg: `Split weights add up to ${s}%, not 100%` }]), ...(dup ? [{ level: 'warning' as const, msg: 'Two paths have the same name' }] : [])];
    },
  },
  {
    kind: 'experiment', category: 'split', label: 'Experiment', icon: Trophy, keywords: 'winner optimize bandit test',
    desc: 'Test paths and automatically route new travelers to the winner',
    defaults: () => ({ variants: [{ id: uid('v'), name: 'Path A' }, { id: uid('v'), name: 'Path B' }], metric: 'Booking conversion', minDays: 7, confidence: 95, mode: 'winner', controlPct: 0 }),
    outputs: c => c.variants.map((v: any) => ({ id: v.id, label: v.name, tone: 'neutral' })),
    summary: c => [`${c.variants.length} paths · optimise for ${c.metric.toLowerCase()}`, c.mode === 'bandit' ? 'Multi-armed bandit' : `Pick winner at ${c.confidence}% confidence, ≥${c.minDays}d`],
    validate: c => (c.variants.length >= 2 ? [] : [{ level: 'error', msg: 'An experiment needs at least 2 paths' }]),
  },

  /* ---------- Intelligence ---------- */
  {
    kind: 'predictive_split', category: 'ai', label: 'Predictive split', icon: BrainCircuit, keywords: 'ai ml model propensity churn score',
    desc: 'Branch on ML predictions such as booking propensity or churn risk',
    defaults: () => ({ model: 'booking_propensity' }),
    outputs: c => (PREDICTIVE.find(p => p.key === c.model)?.buckets || []).map(b => ({ id: b, label: b, tone: 'neutral' as const })),
    summary: c => [PREDICTIVE.find(p => p.key === c.model)?.label || '—', 'Scores refresh daily'],
    validate: () => [],
  },
  {
    kind: 'channel_optimizer', category: 'ai', label: 'Best channel', icon: Route, keywords: 'ai intelligent channel optimizer',
    desc: 'Pick the channel each traveler is most likely to engage with',
    defaults: () => ({ channels: ['email', 'push', 'whatsapp'], basis: 'Engagement history (AI)', requireReachable: true }),
    outputs: c => c.channels.map((ch: string) => ({ id: ch, label: NODE_DEFS.find(n => n.kind === ch)?.label || ch, tone: 'neutral' as const })),
    summary: c => [`${c.channels.length} channels ranked per traveler`, c.basis],
    validate: c => (c.channels.length >= 2 ? [] : [{ level: 'error', msg: 'Pick at least 2 channels' }]),
  },
  {
    kind: 'recommendation', category: 'ai', label: 'Recommendations', icon: Sparkles, keywords: 'ai personalize hotels destinations catalog',
    desc: 'Fetch personalised hotels, destinations or ancillaries for later messages',
    defaults: () => ({ strategy: 'Similar to last viewed property', count: 4, saveAs: 'recommendations', filters: ['Free cancellation', 'Review score 8+'] }),
    outputs: () => one,
    summary: c => [c.strategy, `${c.count} items → {{context.${c.saveAs}}}`],
    validate: () => [],
  },

  /* ---------- Data & actions ---------- */
  {
    kind: 'update_profile', category: 'data', label: 'Update profile', icon: UserCog, keywords: 'attribute set tag property',
    desc: 'Set, increment or clear a profile attribute or tag',
    defaults: () => ({ updates: [{ attribute: 'travel_persona', op: 'set', value: 'Couple' }] }),
    outputs: () => one,
    summary: c => c.updates.slice(0, 2).map((u: any) => `${u.op === 'set' ? 'Set' : u.op === 'increment' ? 'Increment' : u.op === 'tag' ? 'Add tag' : 'Clear'} ${u.op === 'tag' ? u.value : attrLabel(u.attribute)}${u.op === 'set' || u.op === 'increment' ? ' → ' + u.value : ''}`),
    validate: c => (c.updates.length ? [] : [{ level: 'error', msg: 'Add at least one update' }]),
  },
  {
    kind: 'add_to_segment', category: 'data', label: 'Add to list', icon: ListPlus, keywords: 'static list segment audience',
    desc: 'Add travelers to (or remove from) a static list',
    defaults: () => ({ action: 'add', list: 'Journey — engaged travelers' }),
    outputs: () => one,
    summary: c => [`${c.action === 'add' ? 'Add to' : 'Remove from'} “${c.list}”`],
    validate: c => (c.list ? [] : [{ level: 'error', msg: 'Name the list' }]),
  },
  {
    kind: 'voucher', category: 'data', label: 'Issue voucher', icon: Ticket, keywords: 'coupon discount promo code',
    desc: 'Assign a unique promo code from a voucher pool',
    defaults: () => ({ pool: 'WINBACK15 — 15% off next stay', expiryDays: 30, saveAs: 'voucher_code', onEmpty: 'continue' }),
    outputs: () => one,
    summary: c => [c.pool, `Expires after ${c.expiryDays} days · {{context.${c.saveAs}}}`],
    validate: c => (c.pool ? [] : [{ level: 'error', msg: 'Choose a voucher pool' }]),
  },
  {
    kind: 'loyalty', category: 'data', label: 'Loyalty reward', icon: Award, keywords: 'points tier credit reward',
    desc: 'Award points, wallet credit or a tier upgrade',
    defaults: () => ({ type: 'points', amount: 250, reason: 'Journey reward' }),
    outputs: () => one,
    summary: c => [c.type === 'points' ? `+${c.amount} loyalty points` : c.type === 'credit' ? `€${c.amount} travel credit` : 'Tier upgrade', c.reason],
    validate: c => (c.type === 'tier' || c.amount > 0 ? [] : [{ level: 'error', msg: 'Reward amount must be above 0' }]),
  },
  {
    kind: 'wallet', category: 'data', label: 'Wallet pass', icon: WalletCards, keywords: 'apple google wallet pass booking card',
    desc: 'Create or update an Apple / Google Wallet pass for the booking',
    defaults: () => ({ action: 'create', passType: 'Booking confirmation', fields: ['Check-in date', 'Property address', 'Booking ID'], notify: true }),
    outputs: () => one,
    summary: c => [`${c.action === 'create' ? 'Create' : 'Update'} “${c.passType}” pass`, c.notify ? 'Lock-screen notification on update' : 'Silent update'],
    validate: c => (c.fields?.length ? [] : [{ level: 'error', msg: 'Choose at least one pass field' }]),
  },
  {
    kind: 'webhook', category: 'data', label: 'Webhook', icon: Send, keywords: 'http api request integration connected content',
    desc: 'Call an external API; optionally save the response for later steps',
    defaults: () => ({ method: 'POST', url: 'https://api.partner.example.com/v1/events', headers: 'Authorization: Bearer ••••••', body: '{\n  "user_id": "{{user_id}}",\n  "booking_id": "{{booking_id}}"\n}', saveAs: '', retries: 3 }),
    outputs: () => [{ id: 'next', label: 'Success', tone: 'yes' }, { id: 'fail', label: 'Failed', tone: 'no' }],
    summary: c => [`${c.method} ${c.url.replace(/^https?:\/\//, '').slice(0, 38)}`, c.saveAs ? `Saves response → {{context.${c.saveAs}}}` : `${c.retries} retries`],
    validate: c => (/^https:\/\//.test(c.url) ? [] : [{ level: 'error', msg: 'Webhook URL must start with https://' }]),
  },
  {
    kind: 'data_lookup', category: 'data', label: 'Data lookup', icon: Database, keywords: 'connected content weather catalog fetch enrich',
    desc: 'Enrich the journey with live data such as weather, booking or catalog',
    defaults: () => ({ source: 'Destination weather forecast', saveAs: 'weather' }),
    outputs: () => one,
    summary: c => [c.source, `→ {{context.${c.saveAs}}}`],
    validate: () => [],
  },
  {
    kind: 'agent_task', category: 'data', label: 'Notify team', icon: Headset, keywords: 'slack crm task agent call center sales',
    desc: 'Create a CRM task or alert your team in Slack / Teams',
    defaults: () => ({ destination: 'Slack #vip-travelers', message: 'High-value traveler {{first_name}} abandoned a {{event.total_price | money}} booking', assignee: 'VIP desk' }),
    outputs: () => one,
    summary: c => [c.destination, `Assignee: ${c.assignee}`],
    validate: () => [],
  },

  /* ---------- End ---------- */
  {
    kind: 'move_journey', category: 'end', label: 'Move to journey', icon: ArrowRightLeft, keywords: 'handoff transfer enter another journey',
    desc: 'Hand travelers to another journey (e.g. booked → pre-trip) and exit this one', terminal: true,
    defaults: () => ({ target: '', keepContext: true }),
    outputs: () => [],
    summary: c => [c.targetName ? `Enter “${c.targetName}”` : 'No journey selected', c.keepContext ? 'Carries journey context over' : 'Starts fresh'],
    validate: c => (c.target ? [] : [{ level: 'error', msg: 'Choose the journey to move travelers into' }]),
  },
  {
    kind: 'goal', category: 'end', label: 'Conversion goal', icon: Target, keywords: 'milestone conversion checkpoint',
    desc: 'Track a conversion milestone; optionally exit travelers who reach it',
    defaults: () => ({ event: 'booking_confirmed', windowDays: 7, exit: true, name: 'Booked' }),
    outputs: () => one,
    summary: c => [`“${c.name}” = ${eventLabel(c.event)}`, `${c.windowDays}-day window${c.exit ? ' · exits on goal' : ''}`],
    validate: c => (c.event ? [] : [{ level: 'error', msg: 'Choose the goal event' }]),
  },
  {
    kind: 'exit', category: 'end', label: 'Exit', icon: LogOut, keywords: 'end stop finish',
    desc: 'Travelers leave the journey here', terminal: true,
    defaults: () => ({ reason: 'Completed' }),
    outputs: () => [],
    summary: c => [`Reason: ${c.reason}`],
    validate: () => [],
  },
];

export const NOTE_ICON = StickyNote;
/** Steps that act outside the journey: a message, or an action another system sees. These must happen at most once. */
export const hasSideEffect = (kind: string) => !!defOf(kind)?.isChannel || ['ads', 'webhook', 'voucher', 'loyalty', 'wallet', 'agent_task', 'update_profile', 'add_to_segment'].includes(kind);
export const defOf = (kind: string) => NODE_DEFS.find(d => d.kind === kind);
export const ICONS_EXTRA = { Gauge };

export function segmentSize(id: string) { return SEGMENTS.find(s => s.id === id)?.size || 0; }
export function eventVolume(k: string) { return EVENTS.find(e => e.key === k)?.volume || 0; }

/** Repair any node coming from storage or an import so the canvas can always render it. */
export function sanitizeJourneyGraph(nodes: any[], edges: any[]): { nodes: any[]; edges: any[]; dropped: number } {
  let dropped = 0;
  const ok = (Array.isArray(nodes) ? nodes : []).filter(n => {
    const good = n && typeof n.id === 'string' && (n.type === 'note' || (n.type === 'journey' && defOf(n?.data?.kind)));
    if (!good) dropped++; return good;
  }).map((n, i) => {
    const pos = n.position && isFinite(n.position.x) && isFinite(n.position.y) ? { x: Number(n.position.x), y: Number(n.position.y) } : { x: (i % 4) * 320, y: Math.floor(i / 4) * 220 };
    if (n.type === 'note') return { id: n.id, type: 'note', position: pos, style: n.style || { width: 230 }, data: { kind: 'note', label: 'Note', config: { text: String(n.data?.config?.text ?? ''), color: n.data?.config?.color || 'yellow' } } };
    const d = defOf(n.data.kind)!;
    const def = d.defaults();
    const config = { ...def, ...(n.data.config && typeof n.data.config === 'object' ? n.data.config : {}) };
    if (d.isChannel) { config.locales = Array.isArray(config.locales) && config.locales.length ? config.locales : ['en']; config.content = { ...def.content, ...(config.content || {}) }; config.locales.forEach((l: string) => { if (!config.content[l]) config.content[l] = structuredClone(def.content.en); }); }
    return { id: n.id, type: 'journey', position: pos, data: { kind: n.data.kind, label: String(n.data.label || d.label), config, notes: n.data.notes, disabled: !!n.data.disabled } };
  });
  const ids = new Set(ok.map(n => n.id));
  const byId = new Map(ok.map(n => [n.id, n]));
  const taken = new Set<string>(); const usedIds = new Set<string>();
  const okEdges: { id: string; source: string; sourceHandle: string; target: string; type: string }[] = [];
  for (const e of Array.isArray(edges) ? edges : []) {
    if (!e || typeof e !== 'object' || !ids.has(e.source) || !ids.has(e.target) || e.source === e.target) continue;
    const src = byId.get(e.source), tgt = byId.get(e.target);
    if (src.type !== 'journey' || tgt.type !== 'journey' || defOf(tgt.data.kind)!.isEntry) continue; // notes and entry triggers take no incoming connections
    const outs = defOf(src.data.kind)!.outputs(src.data.config).map(o => o.id);
    const handle = outs.includes(e.sourceHandle) ? e.sourceHandle : !e.sourceHandle && outs.length ? outs[0] : null;
    if (handle == null || taken.has(e.source + ':' + handle)) continue; // unknown output, or that output is already connected
    taken.add(e.source + ':' + handle);
    let id = typeof e.id === 'string' && e.id && !usedIds.has(e.id) ? e.id : uid('e'); usedIds.add(id);
    okEdges.push({ id, source: e.source, sourceHandle: handle, target: e.target, type: 'journey' });
  }
  dropped += (Array.isArray(edges) ? edges.length : 0) - okEdges.length;
  return { nodes: ok, edges: okEdges, dropped };
}
