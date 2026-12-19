import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { renderStrict, analyse, fieldKind, hasDefault, renderContext, messageTexts } from '../src/lib/liquid';
import { TEST_PROFILES, EVENTS, sampleEvent, ATTRIBUTES } from '../src/lib/data';
import { TEMPLATES } from '../src/lib/templates';
import { defOf, NODE_DEFS, defaultContent } from '../src/lib/catalog';
import { validateJourney } from '../src/lib/engine';
import { mkJourney, mkNode } from './arbitraries';

describe('strict Liquid rendering', () => {
  const maya = TEST_PROFILES[0];
  it('renders fields, filters, defaults and loops', () => {
    const ctx = renderContext(maya, { triggerEvent: 'booking_abandoned', provided: ['recommendations', 'voucher_code'] });
    expect(renderStrict('Hi {{ first_name }}', ctx)).toEqual({ ok: true, text: 'Hi Maya' });
    expect(renderStrict('{{ next_check_in_date | date: "%a %d %b" }}', ctx)).toEqual({ ok: true, text: 'Thu 21 Jan' });
    expect(renderStrict('{{ event.total_price | money }}', ctx)).toEqual({ ok: true, text: '€612' });
    expect(renderStrict('{{ nope | default: "traveler" }}', ctx)).toEqual({ ok: true, text: 'traveler' });
    expect(renderStrict('{% for h in context.recommendations %}{{ h.name }};{% endfor %}', ctx)).toEqual({ ok: true, text: 'Casa Azul Boutique Hotel;Memmo Alfama;Lisbon Story Guesthouse;' });
  });
  it('a mistyped field, an unknown filter and broken syntax are errors, not blanks', () => {
    const ctx = renderContext(maya);
    expect(renderStrict('Hi {{ frist_name }}', ctx)).toEqual({ ok: false, error: 'unknown field {{frist_name}}' });
    expect(renderStrict('{{ first_name | shout }}', ctx).ok).toBe(false);
    expect(renderStrict('{% if %}', ctx).ok).toBe(false);
    expect(renderStrict('{{ context.voucher_code }}', ctx)).toEqual({ ok: false, error: '{{context.voucher_code}} has no value for this traveler and no default' }); // no earlier step issued a voucher
  });
  it('never throws, whatever the text', () => {
    fc.assert(fc.property(fc.string(), fc.constantFrom(...TEST_PROFILES), (t, p) => { const r = renderStrict(t, renderContext(p)); expect(typeof r.ok).toBe('boolean'); analyse(t); }), { numRuns: 500 });
    fc.assert(fc.property(fc.array(fc.constantFrom('{{', '}}', '{%', '%}', ' first_name ', '|', ' default: "x" ', 'if', 'endif', 'for a in b', 'endfor', '.', '"', 'event.city'), { maxLength: 12 }), parts => { const t = parts.join(''); renderStrict(t, renderContext(maya)); analyse(t); }), { numRuns: 800 });
  });
  it('text without personalisation is returned unchanged', () => {
    fc.assert(fc.property(fc.string().filter(s => !s.includes('{')), t => { expect(renderStrict(t, renderContext(maya))).toEqual({ ok: true, text: t }); }));
  });
});

describe('the tracking plan is the single schema', () => {
  it('every attribute and system field is recognised; anything else is unknown', () => {
    for (const a of ATTRIBUTES) expect(fieldKind(a.key)).toBe('attribute');
    expect(fieldKind('short_link')).toBe('system'); expect(fieldKind('event.city')).toBe('event'); expect(fieldKind('context.weather.summary')).toBe('context'); expect(fieldKind('frist_name')).toBe('unknown');
  });
  it('every event has a sample value for every property in the plan', () => {
    for (const e of EVENTS) { const s = sampleEvent(e.key, TEST_PROFILES[0]); for (const p of e.props) expect(s[p.key], `${e.key}.${p.key}`).not.toBeUndefined(); }
  });
  it('validation flags a field outside the plan, an event property the trigger does not have, and context nothing sets', () => {
    const mk = (subject: string, trigger = 'booking_abandoned') => { const t = mkNode('t', 'trigger_event'); t.data.config.event = trigger; const e = mkNode('e', 'email'); e.data.config.content.en.subject = subject; e.data.config.content.en.blocks = [{ id: 'b', type: 'footer', text: 'Unsubscribe' }]; return mkJourney([t, e], [{ id: 'x', source: 't', sourceHandle: 'next', target: 'e', type: 'journey' }]); };
    const msgs = (j: any) => validateJourney(j).filter(i => i.nodeId === 'e').map(i => `${i.level}: ${i.msg}`).join(' | ');
    expect(msgs(mk('Hi {{frist_name}}'))).toContain('error: Unknown field in the subject: {{frist_name}}');
    expect(msgs(mk('Now {{event.drop_pct}}% off'))).toContain('error: {{event.drop_pct}} is not a property of the trigger event “Checkout abandoned”');
    expect(msgs(mk('Now {{event.drop_pct}}% off', 'price_dropped'))).not.toContain('drop_pct');
    expect(msgs(mk('Code {{context.voucher_code}}'))).toContain('error: {{context.voucher_code}} is not set by any earlier step');
    expect(msgs(mk('Code {{context.voucher_code | default: "WELCOME"}}'))).not.toContain('voucher_code');
    expect(msgs(mk('Your trip to {{next_trip_city}}'))).toContain('warning: {{next_trip_city}} has no default');
    expect(msgs(mk('{% if %}'))).toContain('error: Personalisation error in the subject');
    const bad = mk('ok'); bad.nodes[0].data.config.propFilters = [{ prop: 'nope', op: 'is', value: 1 }];
    expect(validateJourney(bad).some(i => /“nope” is not a property of Checkout abandoned/.test(i.msg))).toBe(true);
  });
});
