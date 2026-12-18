// Personalisation: a real Liquid engine in strict mode, checked against the tracking plan.
//
// Strict mode means a field that does not exist is an error, not a blank. A message that would render
// "Hi , your stay in  is waiting" fails a check in the editor instead of reaching a traveler.
import { Liquid } from 'liquidjs';
import { ATTRIBUTES, EVENTS, SYSTEM_FIELDS, sampleEvent, type TestProfile } from './data';

const engine = new Liquid({ strictVariables: true, strictFilters: true, lenientIf: true, timezoneOffset: 0, cache: 200 });
engine.registerFilter('money', (v: any) => (v == null || v === '' ? '' : /^[€£$¥₹]/.test(String(v)) ? String(v) : '€' + (typeof v === 'number' ? v.toLocaleString('en-GB') : v)));

const tidy = (m: string) => String(m || '').split('\n')[0].replace(/, line:\d+, col:\d+$/, '').replace(/^undefined variable: (.*)$/, 'unknown field {{$1}}').replace(/^undefined filter: (.*)$/, 'unknown filter “$1”');

export type RenderResult = { ok: true; text: string } | { ok: false; error: string };
/** Render in strict mode. Never throws. */
export function renderStrict(template: string, context: Record<string, any>): RenderResult {
  if (!template || template.indexOf('{') < 0) return { ok: true, text: template || '' };
  try { return { ok: true, text: String(engine.parseAndRenderSync(template, context)) }; } catch (e: any) {
    // a field that is in the tracking plan but empty for this traveler is a different problem from a field that does not exist
    const msg = tidy(e?.message); const m = msg.match(/^unknown field \{\{(.*)\}\}$/);
    return { ok: false, error: m && fieldKind(m[1]) !== 'unknown' ? `{{${m[1]}}} has no value for this traveler and no default` : msg };
  }
}

export interface TokenReport { syntaxError?: string; /** dotted paths of every field the template reads from outside itself, e.g. "event.city" */ fields: string[] }
/** Parse a template and list the fields it reads. Loop variables and assigns are not reported. */
const NO_FIELDS: TokenReport = { fields: [] };
// The checks run on every edit and almost every template is unchanged between two edits, so parse each distinct text once.
const analysed = new Map<string, TokenReport>();
export function analyse(template: string): TokenReport {
  if (!template || template.indexOf('{') < 0) return NO_FIELDS;
  const hit = analysed.get(template); if (hit) return hit;
  let r: TokenReport;
  try { r = { fields: engine.globalFullVariablesSync(engine.parse(template)).map(String) }; } catch (e: any) { r = { syntaxError: tidy(e?.message), fields: [] }; }
  if (analysed.size > 5000) analysed.clear();
  analysed.set(template, r); return r;
}
/** Does the template give this field a fallback with the default filter? */
export const hasDefault = (template: string, field: string) => new RegExp(`\\{\\{-?\\s*${field.replace(/\./g, '\\.')}\\s*\\|[^}]*\\bdefault\\s*:`).test(template);

const ATTR_KEYS = new Set(ATTRIBUTES.map(a => a.key));
const SYS_KEYS = new Set(SYSTEM_FIELDS.map(f => f.key));
export type FieldKind = 'attribute' | 'system' | 'event' | 'context' | 'api' | 'unknown';
/** Classify a field against the tracking plan. */
export function fieldKind(path: string): FieldKind {
  const root = path.split(/[.[]/)[0];
  if (root === 'event') return 'event'; if (root === 'context') return 'context'; if (root === 'api') return 'api';
  if (ATTR_KEYS.has(root)) return 'attribute'; if (SYS_KEYS.has(root)) return 'system';
  return 'unknown';
}
/** Is `event.<prop>` a property of this event in the tracking plan? */
export const eventHasProp = (eventKey: string, path: string) => !!EVENTS.find(e => e.key === eventKey)?.props.some(p => p.key === path.split('.')[1]);

/** Every piece of personalised text in one language version of a message. */
export function messageTexts(content: any): { where: string; text: string }[] {
  if (!content) return [];
  const out: { where: string; text: string }[] = [];
  for (const k of ['subject', 'preheader', 'title', 'body', 'headline', 'cta', 'deepLink', 'url']) if (typeof content[k] === 'string' && content[k]) out.push({ where: k, text: content[k] });
  (content.blocks || []).forEach((b: any) => { if (typeof b.text === 'string' && b.text) out.push({ where: `${b.type} block`, text: b.text }); if (typeof b.url === 'string' && b.url) out.push({ where: 'button link', text: b.url }); });
  (content.buttons || []).forEach((b: any) => { if (typeof b === 'string' && b) out.push({ where: 'button', text: b }); });
  return out;
}

/**
 * What a message can read when it is rendered for one traveler.
 * `triggerEvent` is the event that started the journey (its properties become `event.*`);
 * `provided` are the journey-context values set by earlier steps (they become `context.*`).
 */
export function renderContext(p: TestProfile, opts: { triggerEvent?: string; provided?: string[]; journeyName?: string } = {}): Record<string, any> {
  const a = p.attrs; const days = a.next_check_in_date ? Math.max(0, Math.round((Date.parse(a.next_check_in_date) - Date.parse('2027-01-14')) / 864e5)) : undefined;
  const ctx: Record<string, any> = { ...a, user_id: p.id, short_link: 'trv.li/x8Kp2', journey_name: opts.journeyName || 'journey' };
  if (days !== undefined) ctx.days_until_check_in = days;
  for (const k of Object.keys(ctx)) if (ctx[k] === undefined) delete ctx[k];
  if (opts.triggerEvent) ctx.event = sampleEvent(opts.triggerEvent, p);
  const all: Record<string, any> = {
    recommendations: [{ name: 'Casa Azul Boutique Hotel', price: 129, rating: 9.1 }, { name: 'Memmo Alfama', price: 164, rating: 9.0 }, { name: 'Lisbon Story Guesthouse', price: 96, rating: 8.8 }],
    voucher_code: 'WINBACK15-4821', weather: { summary: 'Sunny, 19°C', temp_c: 19 }, points_awarded: 50,
  };
  ctx.context = {};
  for (const k of opts.provided || []) ctx.context[k] = k in all ? all[k] : `[${k}]`;
  return ctx;
}
