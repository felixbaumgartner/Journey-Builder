import { useMemo, useRef, useState } from 'react';
import { X, Plus, Trash2, ArrowUp, ArrowDown, Smartphone, Monitor, Sparkles, Send, Languages, Eye, Type, Image, MousePointerClick, Hotel, Minus, Luggage, Heading1, Wand2, AlertTriangle } from 'lucide-react';
import { useStore } from '../lib/store';
import { defOf, defaultContent, uid } from '../lib/catalog';
import { TOKENS, TEST_PROFILES, LOCALES } from '../lib/data';
import { renderStrict, renderContext, messageTexts } from '../lib/liquid';
import { providedBefore } from '../lib/engine';
import { Field, Select, Seg, useDialog } from './ui';

const TRANSLATIONS: Record<string, [RegExp, string][]> = {
  de: [[/Your dates are still available — for now\./g, 'Ihre Daten sind noch verfügbar – noch.'], [/Rooms at/g, 'Zimmer im'], [/are selling fast for your dates\. Pick up right where you left off — your details are saved\./g, 'sind für Ihre Daten gefragt. Machen Sie dort weiter, wo Sie aufgehört haben – Ihre Angaben sind gespeichert.'], [/Recommended for you/g, 'Für Sie empfohlen'], [/You received this email because you opted in to travel deals\. Unsubscribe · Preferences/g, 'Sie erhalten diese E-Mail, weil Sie Reiseangebote abonniert haben. Abmelden · Einstellungen'], [/Your room is waiting/g, 'Ihr Zimmer wartet'], [/Complete my booking/g, 'Buchung abschließen'], [/Still thinking about/g, 'Denken Sie noch an'], [/Hand-picked stays for you/g, 'Ausgewählte Unterkünfte für Sie'], [/Explore stays/g, 'Unterkünfte entdecken']],
  fr: [[/Your dates are still available — for now\./g, 'Vos dates sont encore disponibles, pour l’instant.'], [/Rooms at/g, 'Les chambres du'], [/are selling fast for your dates\. Pick up right where you left off — your details are saved\./g, 'partent vite pour vos dates. Reprenez là où vous vous êtes arrêté : vos informations sont enregistrées.'], [/Recommended for you/g, 'Recommandé pour vous'], [/You received this email because you opted in to travel deals\. Unsubscribe · Preferences/g, 'Vous recevez cet e-mail car vous êtes abonné à nos offres. Se désabonner · Préférences'], [/Your room is waiting/g, 'Votre chambre vous attend'], [/Complete my booking/g, 'Finaliser ma réservation'], [/Still thinking about/g, 'Vous pensez encore à'], [/Hand-picked stays for you/g, 'Des séjours choisis pour vous'], [/Explore stays/g, 'Découvrir']],
  es: [[/Your room is waiting/g, 'Tu habitación te espera'], [/Complete my booking/g, 'Completar mi reserva'], [/Still thinking about/g, '¿Sigues pensando en'], [/Explore stays/g, 'Explorar alojamientos']],
};

export interface RenderOpts { triggerEvent?: string; provided?: string[]; journeyName?: string }
/** Render personalisation for a test traveler with the real Liquid engine. Falls back to the raw text when it cannot render. */
export function render(text: string, profileId: string, opts: RenderOpts = {}) {
  const p = TEST_PROFILES.find(x => x.id === profileId)!;
  const r = renderStrict(text, renderContext(p, opts));
  return r.ok ? r.text : text;
}

const BLOCKS = [
  { type: 'hero', l: 'Hero heading', icon: Heading1 }, { type: 'text', l: 'Text', icon: Type }, { type: 'image', l: 'Image', icon: Image }, { type: 'button', l: 'Button', icon: MousePointerClick },
  { type: 'hotels', l: 'Hotel recommendations', icon: Hotel }, { type: 'booking', l: 'Booking summary', icon: Luggage }, { type: 'divider', l: 'Divider', icon: Minus }, { type: 'footer', l: 'Footer & unsubscribe', icon: Type },
];
const HOTELS = [['Casa Azul Boutique Hotel', '9.1 Superb', '€129', 'linear-gradient(135deg,#f6d365,#fda085)'], ['Memmo Alfama', '9.0 Superb', '€164', 'linear-gradient(135deg,#84fab0,#8fd3f4)'], ['Lisbon Story Guesthouse', '8.8 Fabulous', '€96', 'linear-gradient(135deg,#a18cd1,#fbc2eb)'], ['The Lumiares', '9.3 Superb', '€210', 'linear-gradient(135deg,#fccb90,#d57eeb)']];

const CTX_COPY: Record<string, Record<string, string[]>> = {
  abandon: { Friendly: ['Your {{event.city}} getaway is one tap away, {{first_name}}', 'Psst… your room at {{event.property_name}} is still free', 'Ready when you are: finish booking {{event.city}}'], Urgent: ['Only 2 rooms left at {{event.property_name}} for your dates', 'Prices for {{event.city}} may rise — lock yours in now', 'Don’t lose your {{event.city}} dates, {{first_name}}'], Luxury: ['An exceptional stay awaits in {{event.city}}', '{{first_name}}, {{event.property_name}} is holding your room — for now', 'Complete your {{event.city}} escape in style'], Concise: ['Finish your {{event.city}} booking', '{{event.property_name}}: still available', 'Your stay, one step away'] },
  price: { Friendly: ['Good news, {{first_name}}: {{event.property_name}} just got cheaper', 'Your saved stay dropped {{event.drop_pct}}%', 'That place you liked? Now {{event.new_price | money}} a night'], Urgent: ['Price drop on {{event.property_name}} — book before it changes', '{{event.drop_pct}}% off your saved stay, today only?', 'Lowest price we’ve seen for {{event.property_name}}'], Luxury: ['{{event.property_name}}, now more within reach', 'A rare moment: your saved suite is {{event.drop_pct}}% less', 'Indulge for less at {{event.property_name}}'], Concise: ['Price drop: {{event.property_name}}', 'Now {{event.new_price | money}}/night', '{{event.drop_pct}}% cheaper'] },
  pretrip: { Friendly: ['{{next_trip_city}} is almost here, {{first_name}}!', 'Ready for {{next_trip_city}}? Here’s your checklist', 'A smooth arrival in {{next_trip_city}} starts here'], Urgent: ['Book your airport taxi before it sells out', 'Check-in is in {{days_until_check_in}} days — anything missing?', 'Last chance to add breakfast to your stay'], Luxury: ['Arrive in {{next_trip_city}} in comfort', 'Your private transfer to {{property_name}} awaits', 'Make {{next_trip_city}} unforgettable'], Concise: ['{{days_until_check_in}} days to {{next_trip_city}}', 'Add an airport taxi', 'Your trip checklist'] },
  generic: { Friendly: ['Hand-picked stays for you, {{first_name}}', 'Fresh ideas for your next trip', 'Places we think you’ll love'], Urgent: ['Deals in {{last_search_destination}} ending soon', 'Today’s best prices for {{last_search_destination}}', 'Don’t miss these {{last_search_destination}} deals'], Luxury: ['Exceptional stays, curated for you', 'Five-star escapes in {{last_search_destination}}', 'Your next luxury getaway'], Concise: ['New deals in {{last_search_destination}}', 'Stays you’ll like', 'Trip ideas inside'] },
};
const ctxOf = (n: any) => { const t = JSON.stringify(n.data.config.content || {}) + n.data.label; return /abandon|room is waiting|finish/i.test(t) ? 'abandon' : /price|drop/i.test(t) ? 'price' : /trip|check-in|taxi|weather|next_trip/i.test(t) ? 'pretrip' : 'generic'; };
const AI_VARIANTS: Record<string, string[]> = {
  Friendly: ['Your {{event.city}} getaway is just one tap away, {{first_name}}', 'Psst… your room at {{event.property_name}} is still free', 'Ready when you are: finish booking {{event.city}}'],
  Urgent: ['Only 2 rooms left at {{event.property_name}} for your dates', 'Prices for {{event.city}} may rise — lock yours in now', 'Don’t lose your {{event.city}} dates, {{first_name}}'],
  Luxury: ['An exceptional stay awaits in {{event.city}}', '{{first_name}}, your suite at {{event.property_name}} is reserved — for now', 'Complete your {{event.city}} escape in style'],
  Concise: ['Finish your {{event.city}} booking', '{{event.property_name}}: still available', 'Your stay, 1 step away'],
};

export function Composer() {
  const st = useStore();
  const j = st.cur()!;
  const node = j.nodes.find(n => n.id === st.composerId);
  const [locale, setLocale] = useState<string>(node?.data.config.locales?.[0] || 'en');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [profile, setProfile] = useState('tp1');
  const [raw, setRaw] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [focusField, setFocusField] = useState<string>('subject');
  const [tone, setTone] = useState('Friendly');
  const [aiOut, setAiOut] = useState<string[] | null>(null);
  const [testTo, setTestTo] = useState('qa-team@example-ota.com');
  const dlg = useRef<HTMLDivElement>(null);
  const lastSel = useRef<{ field: string; start: number; end: number } | null>(null);
  useDialog(dlg, () => st.set({ composerId: null }));
  if (!node) return null;
  const d = defOf(node.data.kind)!; const kind = node.data.kind; const c = node.data.config;
  const locs: string[] = c.locales?.length ? c.locales : ['en'];
  const loc = locs.includes(locale) ? locale : locs[0];
  const content = c.content?.[loc] || defaultContent(kind);
  const set = (patch: Record<string, any>, key = 'content') => st.updateConfig(node.id, { content: { ...c.content, [loc]: { ...content, ...patch } } }, key + ':' + Object.keys(patch).join());
  const entryEv = j.nodes.find(n => n.data.kind === 'trigger_event' && n.data.config.event)?.data.config.event;
  const rOpts: RenderOpts = { triggerEvent: entryEv, provided: providedBefore(node.id, j), journeyName: j.name };
  const R = (t: string) => (raw ? t : render(t, profile, rOpts));
  // strict rendering: list what would stop this message being sent to the traveler being previewed
  const rc = renderContext(TEST_PROFILES.find(x => x.id === profile)!, rOpts);
  const renderErrors = [...new Set(messageTexts(content).map(x => ({ x, r: renderStrict(x.text, rc) })).filter(y => !y.r.ok).map(y => `${(y.r as any).error} in the ${y.x.where}`))];
  const track = (field: string) => (e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => { const el = e.currentTarget; lastSel.current = { field, start: el.selectionStart ?? el.value.length, end: el.selectionEnd ?? el.value.length }; setFocusField(field); };
  const insertToken = (t: string) => {
    const tok = `{{${t}}}`;
    const sel = lastSel.current && lastSel.current.field === focusField ? lastSel.current : null;
    const ins = (v: string) => { const a = sel ? Math.min(sel.start, v.length) : v.length; const b = sel ? Math.min(sel.end, v.length) : v.length; return v.slice(0, a) + tok + v.slice(b); };
    if (focusField.startsWith('block:')) { const id = focusField.slice(6); set({ blocks: content.blocks.map((b: any) => (b.id === id ? { ...b, text: ins(b.text || '') } : b)) }); }
    else set({ [focusField]: ins(content[focusField] || '') });
    if (sel) lastSel.current = { ...sel, start: sel.start + tok.length, end: sel.start + tok.length };
    st.toast(`Inserted ${tok}`, 'info');
  };
  const validRecipients = testTo.split(',').map(x => x.trim()).filter(Boolean).every(x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x) || /^\+?[\d\s-]{7,}$/.test(x)) && !!testTo.trim();
  const translate = (to: string) => {
    const src = c.content[locs[0]]; const rules = TRANSLATIONS[to] || [];
    const tr = (s: string) => rules.reduce((a, [re, r]) => a.replace(re, r), s);
    const walk = (o: any): any => (typeof o === 'string' ? tr(o) : Array.isArray(o) ? o.map(walk) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'id' || k === 'url' ? v : walk(v)])) : o);
    st.updateConfig(node.id, { content: { ...c.content, [to]: walk(structuredClone(src)) }, locales: locs.includes(to) ? locs : [...locs, to] });
    setLocale(to); st.toast(TRANSLATIONS[to] ? `Draft ${LOCALES.find(l => l.code === to)?.label} translation created — phrases without a match stay in English; review before publishing` : `${LOCALES.find(l => l.code === to)?.label} added as a copy of the source — translate it before publishing`, 'info');
  };
  const field = (k: string, label: string, opts: { area?: boolean; max?: number; hint?: string } = {}) => (
    <Field label={label} htmlFor={'f-' + k} hint={opts.hint} right={opts.max ? <span className={'charcount' + ((content[k] || '').length > opts.max ? ' over' : '')}>{(content[k] || '').length}/{opts.max}</span> : undefined}>
      {opts.area ? <textarea id={'f-' + k} className="input" rows={4} value={content[k] || ''} onFocus={track(k)} onSelect={track(k)} onKeyUp={track(k)} onClick={track(k)} onChange={e => set({ [k]: e.target.value })} />
        : <input id={'f-' + k} className="input" value={content[k] || ''} onFocus={track(k)} onSelect={track(k)} onKeyUp={track(k)} onClick={track(k)} onChange={e => set({ [k]: e.target.value })} />}
    </Field>
  );
  const blocks: any[] = content.blocks || [];
  const mvBlock = (i: number, dir: number) => { const a = [...blocks]; const t = a[i + dir]; if (!t) return; a[i + dir] = a[i]; a[i] = t; set({ blocks: a }); };

  return (
    <div className="scrim" onMouseDown={e => e.target === e.currentTarget && st.set({ composerId: null })}>
      <div className="modal xl" role="dialog" aria-modal="true" aria-labelledby="cmp-title" ref={dlg}>
        <div className="modal-h">
          <div className="jn-ic" style={{ ['--c' as any]: '#2f5bff' }}><d.icon size={18} /></div>
          <div style={{ flex: 1, minWidth: 0 }}><div className="tiny muted b">{d.label} editor</div><h2 id="cmp-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{node.data.label}</h2></div>
          <div className="row wrap" role="group" aria-label="Language">
            <Languages size={16} className="muted" />
            {locs.map(l => <button key={l} aria-pressed={l === loc} aria-label={`Edit ${l.toUpperCase()} version`} className={'chip' + (l === loc ? ' sel' : '')} onClick={() => setLocale(l)}>{l.toUpperCase()}</button>)}
            <select className="select" style={{ width: 130, height: 28, fontSize: 12.5 }} value="" aria-label="Add translation" onChange={e => e.target.value && translate(e.target.value)}>
              <option value="">+ Translate…</option>{LOCALES.filter(l => !locs.includes(l.code)).map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </div>
          <button className="btn primary" onClick={() => st.set({ composerId: null })}>Done</button>
          <button className="btn icon ghost" aria-label="Close editor" onClick={() => st.set({ composerId: null })}><X size={18} /></button>
        </div>
        <div className="composer" style={{ flex: 1 }}>
          {/* ---------------- left: fields */}
          <div className="cmp-l">
            {kind === 'email' && <>
              <div className="grid2">
                <Field label="From name" htmlFor="f-fromName"><input id="f-fromName" className="input" value={content.fromName} onChange={e => set({ fromName: e.target.value })} /></Field>
                <Field label="From address" htmlFor="f-fromEmail"><input id="f-fromEmail" className={'input' + (content.fromEmail?.includes('@') ? '' : ' err')} value={content.fromEmail} onChange={e => set({ fromEmail: e.target.value })} /></Field>
              </div>
              {field('subject', 'Subject line', { max: 70 })}
              {field('preheader', 'Preheader', { max: 110, hint: 'Shown after the subject in most inboxes' })}
              <div className="sect">
                <div className="sect-h">Content blocks<span className="spacer" />
                  <select className="select" style={{ width: 150, height: 28, fontSize: 12.5 }} value="" aria-label="Add block" onChange={e => { if (!e.target.value) return; const id = uid('b'); set({ blocks: [...blocks.slice(0, -1), { id, type: e.target.value, text: e.target.value === 'button' ? 'View deal' : e.target.value === 'hotels' ? 'Recommended for you' : e.target.value === 'text' ? 'Write something…' : e.target.value === 'hero' ? 'Headline' : '', count: 3, url: 'https://www.example-ota.com/' }, ...blocks.slice(-1)] }); setSel(id); }}>
                    <option value="">+ Add block</option>{BLOCKS.map(b => <option key={b.type} value={b.type}>{b.l}</option>)}
                  </select>
                </div>
                {blocks.map((b, i) => {
                  const B = BLOCKS.find(x => x.type === b.type)!;
                  return (
                    <div key={b.id} className={'blk' + (sel === b.id ? ' on' : '')} onClick={() => setSel(b.id)}>
                      <span className="gh"><B.icon size={14} /></span>
                      <div>
                        <div className="bt">{B.l}</div>
                        {['hero', 'text', 'button', 'footer', 'hotels'].includes(b.type) && (b.type === 'text' || b.type === 'footer'
                          ? <textarea className="input" rows={b.type === 'text' ? 3 : 2} aria-label={`${B.l} text`} value={b.text} onFocus={track('block:' + b.id)} onSelect={track('block:' + b.id)} onKeyUp={track('block:' + b.id)} onClick={track('block:' + b.id)} onChange={e => set({ blocks: blocks.map(x => (x.id === b.id ? { ...x, text: e.target.value } : x)) })} />
                          : <input className="input" aria-label={`${B.l} text`} value={b.text} onFocus={track('block:' + b.id)} onSelect={track('block:' + b.id)} onKeyUp={track('block:' + b.id)} onClick={track('block:' + b.id)} onChange={e => set({ blocks: blocks.map(x => (x.id === b.id ? { ...x, text: e.target.value } : x)) })} />)}
                        {b.type === 'button' && <input className="input mono" style={{ marginTop: 6 }} aria-label="Button link" value={b.url} onChange={e => set({ blocks: blocks.map(x => (x.id === b.id ? { ...x, url: e.target.value } : x)) })} />}
                        {b.type === 'hotels' && <div className="row small muted" style={{ marginTop: 6 }}>Show<input className="input" type="number" min={1} max={4} style={{ width: 60 }} aria-label="Number of hotels" value={b.count} onChange={e => set({ blocks: blocks.map(x => (x.id === b.id ? { ...x, count: Number(e.target.value) } : x)) })} />from {'{{context.recommendations}}'}</div>}
                      </div>
                      <div style={{ display: 'grid', gap: 2 }}>
                        <button className="btn icon sm ghost" aria-label="Move block up" disabled={i === 0} onClick={() => mvBlock(i, -1)}><ArrowUp size={13} /></button>
                        <button className="btn icon sm ghost" aria-label="Move block down" disabled={i === blocks.length - 1} onClick={() => mvBlock(i, 1)}><ArrowDown size={13} /></button>
                        <button className="btn icon sm ghost" aria-label="Delete block" onClick={() => set({ blocks: blocks.filter(x => x.id !== b.id) })}><Trash2 size={13} /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>}
            {kind === 'push' && <>{field('title', 'Title', { max: 50 })}{field('body', 'Message', { area: true, max: 178 })}{field('deepLink', 'Deep link')}
              <label className="row small"><input type="checkbox" checked={!!content.image} onChange={e => set({ image: e.target.checked })} />Rich image (destination photo)</label>
              <Field label="Action buttons"><input className="input" value={(content.buttons || []).join(', ')} onChange={e => set({ buttons: e.target.value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 3) })} /></Field></>}
            {kind === 'sms' && <>{field('body', 'Message', { area: true, max: 160, hint: `${Math.max(1, Math.ceil((content.body || '').length / 153))} segment(s) · links are shortened & tracked` })}
              <Field label="Sender ID"><input className="input" value={content.senderId} onChange={e => set({ senderId: e.target.value })} /></Field></>}
            {(kind === 'whatsapp' || kind === 'chat_apps') && <>
              {kind === 'chat_apps' && <Field label="App"><Select value={content.app} onChange={v => set({ app: v })} options={['LINE', 'KakaoTalk', 'WeChat', 'Viber', 'Telegram', 'RCS (Android Messages)'].map(x => ({ v: x, l: x }))} /></Field>}
              <Field label="Approved template" hint={kind === 'whatsapp' ? 'Templates are pre-approved by Meta. Only the variables below can change.' : 'Business templates registered with the app provider. Only the variables below can change.'}><Select value={content.template} onChange={v => set({ template: v })} options={['cart_reminder_v2', 'trip_reminder_v3', 'deal_alert_v1', 'review_request_v1', 'payment_due_v2'].map(x => ({ v: x, l: x }))} /></Field>
              <Field label="Header"><Seg full value={content.header} onChange={v => set({ header: v })} options={[{ v: 'image', l: 'Image' }, { v: 'text', l: 'Text' }, { v: 'none', l: 'None' }]} /></Field>
              {field('body', 'Template variables ({{1}} body text)', { area: true, max: 1024, hint: 'Must match the approved template’s variable slots' })}
              <Field label="Buttons"><input className="input" value={(content.buttons || []).join(', ')} onChange={e => set({ buttons: e.target.value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 3) })} /></Field></>}
            {kind === 'in_app' && <>
              <Field label="Layout"><Seg full value={content.layout} onChange={v => set({ layout: v })} options={[{ v: 'modal', l: 'Modal' }, { v: 'banner', l: 'Banner' }, { v: 'full', l: 'Full screen' }]} /></Field>
              {field('title', 'Headline', { max: 60 })}{field('body', 'Body', { area: true, max: 200 })}{field('cta', 'Button')}
              <div className="grid2"><Field label="Show"><Select value={content.trigger} onChange={v => set({ trigger: v })} options={['Next app open', 'On search results', 'On property page', 'Immediately'].map(x => ({ v: x, l: x }))} /></Field>
                <Field label="Expires (days)"><input className="input" type="number" value={content.expiryDays} onChange={e => set({ expiryDays: Number(e.target.value) })} /></Field></div></>}
            {kind === 'web_push' && <>{field('title', 'Title', { max: 50 })}{field('body', 'Body', { max: 120 })}{field('url', 'Click URL')}</>}
            {kind === 'onsite' && <>
              <Field label="Placement"><Select value={content.placement} onChange={v => set({ placement: v })} options={['Homepage hero', 'Search results banner', 'Property page sidebar', 'Checkout reassurance'].map(x => ({ v: x, l: x }))} /></Field>
              {field('headline', 'Headline', { max: 60 })}{field('body', 'Sub-copy', { max: 140 })}{field('cta', 'Button')}
              <Field label="Expires (days)"><input className="input" type="number" value={content.expiryDays} onChange={e => set({ expiryDays: Number(e.target.value) })} /></Field></>}
            {kind === 'content_card' && <>{field('title', 'Title', { max: 60 })}{field('body', 'Body', { area: true, max: 160 })}{field('cta', 'Button')}
              <label className="row small"><input type="checkbox" checked={!!content.pinned} onChange={e => set({ pinned: e.target.checked })} />Pin to top of inbox</label></>}
          </div>

          {/* ---------------- centre: preview */}
          <div className="cmp-c">
            <div className="prev-tools">
              {kind === 'email' && <Seg value={device} onChange={v => setDevice(v as any)} options={[{ v: 'desktop', l: 'Desktop', icon: <Monitor size={14} /> }, { v: 'mobile', l: 'Mobile', icon: <Smartphone size={14} /> }]} label="Preview device" />}
              <Seg value={raw ? 'raw' : 'p'} onChange={v => setRaw(v === 'raw')} options={[{ v: 'p', l: 'Personalised', icon: <Eye size={14} /> }, { v: 'raw', l: 'Liquid' }]} label="Preview mode" />
            </div>
            <div style={{ marginTop: 44 }}>
              {!raw && renderErrors.length > 0 && <div className="callout err" role="alert" style={{ marginBottom: 12, maxWidth: 600 }}><AlertTriangle size={16} /><span><b>{TEST_PROFILES.find(x => x.id === profile)!.name} would not receive this message.</b> {renderErrors.slice(0, 3).join('; ')}. Add a default, for example <span className="mono">{'{{ field | default: "…" }}'}</span>, or fix the field.</span></div>}
              {kind === 'email' && (
                <div className={'email-prev' + (device === 'mobile' ? ' mobile' : '')}>
                  <div className="email-meta"><span style={{ color: '#64748b' }}>{content.fromName} &lt;{content.fromEmail}&gt;</span><b>{R(content.subject)}</b><span style={{ color: '#64748b' }}>{R(content.preheader)}</span></div>
                  {blocks.map(b => (
                    <div key={b.id} onClick={() => setSel(b.id)} style={{ outline: sel === b.id ? '2px solid #2f5bff' : undefined, outlineOffset: -2, cursor: 'pointer' }}>
                      {b.type === 'hero' && <div className="em-hero">{R(b.text)}</div>}
                      {b.type === 'text' && <div className="em-text">{R(b.text)}</div>}
                      {b.type === 'button' && <div className="em-btn"><span>{R(b.text)}</span></div>}
                      {b.type === 'image' && <div className="em-img" />}
                      {b.type === 'divider' && <div className="em-div" />}
                      {b.type === 'hotels' && <><div className="em-text" style={{ fontWeight: 700, color: '#0f172a' }}>{R(b.text)}</div><div className="em-hotels">{HOTELS.slice(0, b.count || 3).map(h => <div className="em-hotel" key={h[0]}><div className="im" style={{ background: h[3] }} /><div><b>{h[0]}</b>{h[1]} · from {h[2]}</div></div>)}</div></>}
                      {b.type === 'booking' && <div className="em-book"><b>{R('{{property_name | default: "Casa Azul Boutique Hotel"}}')}</b><span>Check-in {R('{{next_check_in_date | default: "2027-01-21" | date: "%a %d %b"}}')} · 4 nights · 2 adults</span><span style={{ color: '#64748b' }}>Booking {R('{{booking_id | default: "BK-48213077"}}')}</span></div>}
                      {b.type === 'footer' && <div className="em-foot">{R(b.text)}</div>}
                    </div>
                  ))}
                </div>
              )}
              {kind === 'push' && <div className="phone"><div className="scr lock"><div className="notch" /><div className="time">9:41</div><div className="date">Wednesday 17 December</div>
                <div className="notif"><div className="ap"><Send size={16} /></div><div><div className="row"><b>Journey Studio Travel</b><span className="spacer" /><span style={{ fontSize: 11, opacity: .6 }}>now</span></div><b style={{ display: 'block' }}>{R(content.title)}</b><span>{R(content.body)}</span></div>{content.image && <div className="img" />}{content.buttons?.length > 0 && <div className="acts">{content.buttons.map((b: string) => <span key={b}>{b}</span>)}</div>}</div></div></div>}
              {kind === 'sms' && <div className="phone"><div className="scr sms-scr"><div className="notch" /><div style={{ textAlign: 'center', fontSize: 12, color: '#64748b' }}>{content.senderId} · Text message</div><div className="bubble">{R(content.body)}</div></div></div>}
              {(kind === 'whatsapp' || kind === 'chat_apps') && <div className="phone"><div className="scr wa-scr" style={kind === 'chat_apps' ? { background: content.app === 'LINE' ? '#8cabd9' : content.app === 'KakaoTalk' ? '#b2c7d9' : '#eef1f6' } : undefined}>{kind === 'chat_apps' && <div style={{ textAlign: 'center', fontSize: 12, color: '#0f172a', fontWeight: 600 }}>{content.app}</div>}<div className="notch" /><div className="wa-bubble">{content.header === 'image' && <div className="wimg" />}<div className="wb">{R(content.body)}</div></div>{(content.buttons || []).map((b: string) => <div className="wa-btn" key={b}>{b}</div>)}</div></div>}
              {(kind === 'in_app' || kind === 'content_card') && <div className="phone"><div className="scr inapp-scr"><div className="notch" />
                {kind === 'in_app' && content.layout !== 'banner' ? <div className="inapp-modal" style={content.layout === 'full' ? { top: 0, bottom: 0, left: 0, right: 0, transform: 'none', borderRadius: 0 } : undefined}><div className="im" style={content.layout === 'full' ? { height: 300 } : undefined} /><div className="c"><b>{R(content.title)}</b><span>{R(content.body)}</span><div className="cta">{R(content.cta)}</div></div></div>
                  : kind === 'in_app' ? <div className="inapp-banner"><b>{R(content.title)}</b><span style={{ opacity: .8 }}>{R(content.body)}</span></div>
                    : <div style={{ display: 'grid', gap: 10 }}><b style={{ fontSize: 18 }}>Inbox</b><div style={{ background: '#fff', borderRadius: 14, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,.08)' }}><div style={{ height: 110, background: 'linear-gradient(135deg,#f6d365,#fda085)' }} /><div style={{ padding: 12, display: 'grid', gap: 4, fontSize: 13 }}><b>{R(content.title)}</b><span style={{ color: '#64748b' }}>{R(content.body)}</span><b style={{ color: '#2f5bff' }}>{R(content.cta)} →</b></div></div><div style={{ height: 80, background: '#fff', borderRadius: 14, opacity: .6 }} /></div>}
              </div></div>}
              {kind === 'web_push' && <div className="site-prev"><div className="site-bar"><i /><i /><i /><span>www.example-ota.com</span></div><div style={{ padding: 20, background: '#f1f5f9', minHeight: 240, position: 'relative' }}><div style={{ position: 'absolute', right: 16, top: 16, width: 330, background: '#fff', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,.15)', padding: 12, display: 'grid', gridTemplateColumns: '40px 1fr', gap: 10, fontSize: 13 }}><div className="notif ap" style={{ width: 40, height: 40, borderRadius: 8, background: 'linear-gradient(135deg,#2f5bff,#00a3ff)' }} /><div><b>{R(content.title)}</b><div style={{ color: '#64748b' }}>{R(content.body)}</div><div style={{ fontSize: 11, color: '#64748b' }}>example-ota.com</div></div></div></div></div>}
              {kind === 'onsite' && <div className="site-prev"><div className="site-bar"><i /><i /><i /><span>www.example-ota.com · {content.placement}</span></div><div className="site-hero"><b>{R(content.headline)}</b><span>{R(content.body)}</span><span className="cta">{R(content.cta)}</span></div><div className="site-body"><div /><div /><div /></div></div>}
            </div>
          </div>

          {/* ---------------- right: personalisation + AI + test */}
          <div className="cmp-r">
            <Field label="Preview as traveler"><Select value={profile} onChange={setProfile} options={TEST_PROFILES.map(p => ({ v: p.id, l: `${p.name} · ${p.attrs.language.toUpperCase()}` }))} /></Field>
            <div className="sect">
              <div className="sect-h">Personalisation</div>
              <div className="hint">Click to insert into the focused field. Add a fallback with <span className="mono">| default: "…"</span></div>
              <div className="tokens">{TOKENS.map(g => <div key={g.group}><div className="tiny muted b" style={{ marginBottom: 4 }}>{g.group}</div><div className="row wrap" style={{ gap: 4 }}>{g.items.map(t => <button key={t} className="token" onClick={() => insertToken(t)}>{t}</button>)}</div></div>)}</div>
            </div>
            <div className="ai-card">
              <div className="ah"><Sparkles size={16} />AI copy assistant</div>
              <p>Generate on-brand alternatives for the {kind === 'email' ? 'subject line' : 'headline'}.</p>
              <Seg full value={tone} onChange={setTone} options={Object.keys(AI_VARIANTS).map(t => ({ v: t, l: t }))} label="Tone" />
              <button className="btn sm" onClick={() => setAiOut((CTX_COPY[ctxOf(node)] || AI_VARIANTS)[tone] || AI_VARIANTS[tone])}><Wand2 size={14} />Generate</button>
              {aiOut && aiOut.map(o => <button key={o} className="opt" onClick={() => {
                const target = kind === 'email' ? 'subject' : kind === 'onsite' ? 'headline' : kind === 'sms' || kind === 'whatsapp' || kind === 'chat_apps' ? 'body' : 'title';
                let v = o; if (kind === 'sms' && c.messageType === 'marketing') v = `${o} {{short_link}} Reply STOP to opt out`;
                set({ [target]: v }); st.toast('Applied AI suggestion');
              }}><span className="ot"><b style={{ fontWeight: 500 }}>{render(o, profile, rOpts)}</b><span>Use this</span></span></button>)}
            </div>
            <div className="sect">
              <div className="sect-h">Send a test</div>
              <input className={'input' + (validRecipients ? '' : ' err')} aria-label="Test recipients (comma-separated emails or phone numbers)" aria-invalid={!validRecipients} value={testTo} onChange={e => setTestTo(e.target.value)} />
              {!validRecipients && <div className="small down" role="alert">Enter valid email addresses or phone numbers, separated by commas.</div>}
              <button className="btn sm" disabled={!validRecipients} style={{ justifySelf: 'start' }} onClick={() => st.toast(`Test queued to ${testTo} as ${TEST_PROFILES.find(p => p.id === profile)!.name} (demo — nothing is sent)`, 'info')}><Send size={14} />Send test</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
