import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { X, CheckCircle2, AlertCircle, Info, Plus, ChevronDown } from 'lucide-react';
import { useStore } from '../lib/store';
import { TEAM } from '../lib/data';
import type { JourneyStatus } from '../lib/types';

/** Focus the first control, trap Tab, close on Escape and restore focus on unmount. */
export function useDialog(ref: React.RefObject<HTMLElement>, onClose: () => void) {
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    setTimeout(() => { const first = ref.current?.querySelector<HTMLElement>('[data-autofocus], input:not([type=checkbox]):not([type=range]), textarea, select, button:not(.modal-x)'); first?.focus(); }, 30);
    const k = (e: KeyboardEvent) => {
      if (!ref.current) return;
      const stacked = document.querySelectorAll('[aria-modal="true"]');
      if (stacked.length && stacked[stacked.length - 1] !== ref.current) return; // only the top-most dialog reacts
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close.current(); return; }
      if (e.key === 'Tab') {
        const f = [...ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(x => !x.hasAttribute('disabled') && x.offsetParent !== null);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
      }
    };
    window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('keydown', k, true); if (prev && document.contains(prev)) prev.focus?.(); };
  }, []);
}

export function Modal({ title, icon, onClose, children, footer, size = '', labelledBy }: { title: React.ReactNode; icon?: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; size?: '' | 'wide' | 'xl'; labelledBy?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  const id = labelledBy || 'm-' + String(title).replace(/\W/g, '').slice(0, 12);
  return (
    <div className="scrim" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={'modal ' + size} role="dialog" aria-modal="true" aria-labelledby={id} ref={ref}>
        <div className="modal-h">{icon}<h2 id={id}>{title}</h2><span className="spacer" /><button className="btn icon ghost modal-x" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="modal-b">{children}</div>
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </div>
  );
}

export const Toggle = ({ on, onChange, label, id }: { on: boolean; onChange: (v: boolean) => void; label: string; id?: string }) => (
  <button type="button" id={id} className="toggle" role="switch" aria-checked={!!on} aria-label={label} onClick={() => onChange(!on)} />
);
export const ToggleRow = ({ on, onChange, title, desc, id }: { on: boolean; onChange: (v: boolean) => void; title: string; desc?: React.ReactNode; id?: string }) => (
  <div className="toggle-row"><div className="t"><b>{title}</b>{desc && <span>{desc}</span>}</div><Toggle on={on} onChange={onChange} label={title} id={id} /></div>
);
/** A labelled field: the label is wired to the control (or, for composite controls, to every unnamed control inside). */
export function Field({ label, hint, children, htmlFor, right }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string; right?: React.ReactNode }) {
  const id = useId(); const lid = id + 'l'; const hid = id + 'h';
  const ref = useRef<HTMLDivElement>(null);
  let forId = htmlFor; let ctl = children;
  if (!forId && React.isValidElement(children) && ['input', 'textarea', 'select'].includes(children.type as any)) { forId = (children.props as any).id || id + 'c'; ctl = React.cloneElement(children as any, { id: forId, 'aria-describedby': hint ? hid : undefined }); }
  if (!forId && React.isValidElement(children) && children.type === Select) { forId = (children.props as any).id || id + 'c'; ctl = React.cloneElement(children as any, { id: forId }); }
  useLayoutEffect(() => {
    ref.current?.querySelectorAll<HTMLElement>('input, select, textarea, [role=group], [role=switch]').forEach(el => {
      if (!el.id || el.id !== forId) if (!el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !(el.id && ref.current!.querySelector(`label[for="${CSS.escape(el.id)}"]`))) el.setAttribute('aria-labelledby', lid);
    });
  });
  return <div className="field" ref={ref}><label id={lid} htmlFor={forId}>{label}{right && <><span className="spacer" />{right}</>}</label>{ctl}{hint && <div className="hint" id={hid}>{hint}</div>}</div>;
}
export function Seg<T extends string>({ value, options, onChange, full, label }: { value: T; options: { v: T; l: React.ReactNode; icon?: React.ReactNode; a?: string }[]; onChange: (v: T) => void; full?: boolean; label?: string }) {
  return <div className={'seg' + (full ? ' full' : '')} role="group" aria-label={label}>{options.map(o => <button type="button" key={o.v} aria-pressed={value === o.v} aria-label={o.a} title={o.a} onClick={() => onChange(o.v)}>{o.icon}{o.l}</button>)}</div>;
}
export const Select = ({ value, onChange, options, id, placeholder, groups, label }: { value: any; onChange: (v: string) => void; options?: { v: string; l: string }[]; id?: string; placeholder?: string; groups?: { g: string; items: { v: string; l: string }[] }[]; label?: string }) => (
  <select id={id} className="select" aria-label={label} value={value ?? ''} onChange={e => onChange(e.target.value)}>
    {placeholder && <option value="" disabled>{placeholder}</option>}
    {options?.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
    {groups?.map(g => <optgroup key={g.g} label={g.g}>{g.items.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}</optgroup>)}
  </select>
);

export function MultiPick({ value, options, onChange, placeholder = 'Add…', id }: { value: string[]; options: { v: string; l: string }[]; onChange: (v: string[]) => void; placeholder?: string; id?: string }) {
  const rest = options.filter(o => !value.includes(o.v));
  return (
    <div className="row wrap" style={{ gap: 6 }}>
      {value.map(v => <span className="chip sel" key={v}>{options.find(o => o.v === v)?.l || v}<button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter(x => x !== v))}><X size={12} /></button></span>)}
      {rest.length > 0 && (
        <label className="chip" style={{ position: 'relative', cursor: 'pointer' }}>
          <Plus size={12} />{placeholder}
          <select id={id} aria-label={placeholder} value="" onChange={e => e.target.value && onChange([...value, e.target.value])} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}>
            <option value="" />{rest.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

export function Popover({ anchor, onClose, children, align = 'left', width }: { anchor: DOMRect; onClose: () => void; children: React.ReactNode; align?: 'left' | 'right'; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight || 0;
    const below = anchor.bottom + 6;
    setTop(below + h > window.innerHeight - 8 && anchor.top - h - 6 > 8 ? anchor.top - h - 6 : Math.max(8, Math.min(below, window.innerHeight - h - 8)));
  }, []);
  useEffect(() => { if (top != null) ref.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus(); }, [top != null]);
  useEffect(() => {
    const md = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    setTimeout(() => document.addEventListener('mousedown', md), 0); window.addEventListener('keydown', k, true);
    return () => { document.removeEventListener('mousedown', md); window.removeEventListener('keydown', k, true); };
  }, []);
  const style: React.CSSProperties = { top: top ?? anchor.bottom + 6, width, visibility: top == null ? 'hidden' : 'visible', maxHeight: 'calc(100vh - 16px)', overflowY: 'auto' };
  if (align === 'right') style.right = Math.max(8, window.innerWidth - anchor.right); else style.left = Math.min(anchor.left, window.innerWidth - (width || 220) - 8);
  return <div className="menu" ref={ref} style={style} role="menu" onKeyDown={e => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return; e.preventDefault();
    const items = [...(ref.current?.querySelectorAll<HTMLElement>('button') || [])]; const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  }}>{children}</div>;
}

export function MenuButton({ label, icon, children, className = 'btn', align = 'left', title, width }: { label?: React.ReactNode; icon?: React.ReactNode; children: (close: () => void) => React.ReactNode; className?: string; align?: 'left' | 'right'; title?: string; width?: number }) {
  const [r, setR] = useState<DOMRect | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button type="button" ref={btn} className={className} aria-haspopup="menu" aria-expanded={!!r} aria-label={title} title={title} onClick={e => setR(r ? null : (e.currentTarget as HTMLElement).getBoundingClientRect())}>{icon}{label}{label && <ChevronDown size={14} />}</button>
      {r && <Popover anchor={r} onClose={() => { setR(null); btn.current?.focus(); }} align={align} width={width}>{children(() => setR(null))}</Popover>}
    </>
  );
}

export const STATUS_LABEL: Record<JourneyStatus, string> = { draft: 'Draft', in_review: 'In review', scheduled: 'Scheduled', live: 'Live', paused: 'Paused', stopped: 'Stopped', archived: 'Archived' };
export const StatusPill = ({ s }: { s: JourneyStatus }) => <span className={'pill st-' + s}><span className="dot" />{STATUS_LABEL[s]}</span>;
export const Avatar = ({ who, size }: { who: string; size?: number }) => {
  const t = TEAM.find(x => x.name === who || x.id === who) || { initials: who.slice(0, 2).toUpperCase(), color: '#64748b', name: who };
  return <span className="avatar" title={t.name} role="img" aria-label={t.name} style={{ background: t.color, width: size, height: size }}>{t.initials}</span>;
};

export function Toasts() {
  const toasts = useStore(s => s.toasts); const top = useStore(s => !!s.composerId || s.settingsOpen);
  return (
    <div className={'toasts' + (top ? ' top' : '')} role="status" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={'toast ' + t.kind}>
          <span className="ic">{t.kind === 'ok' ? <CheckCircle2 size={18} /> : t.kind === 'err' ? <AlertCircle size={18} /> : <Info size={18} />}</span>
          {t.msg}
          {t.action && <button onClick={() => { t.action!.fn(); useStore.setState(s => ({ toasts: s.toasts.filter(x => x.id !== t.id) })); }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog() {
  const c = useStore(s => s.confirm); const set = useStore(s => s.set);
  if (!c) return null;
  return (
    <Modal title={c.title} onClose={() => set({ confirm: null })} footer={<>
      <button className="btn" onClick={() => set({ confirm: null })}>Cancel</button>
      <button className={'btn ' + (c.danger ? 'danger solid' : 'primary')} onClick={() => { c.fn(); set({ confirm: null }); }}>{c.ok}</button>
    </>}>
      <p className="muted" style={{ fontSize: 14 }}>{c.body}</p>
    </Modal>
  );
}

export const timeAgo = (t: number) => {
  const s = (Date.now() - t) / 1000;
  if (s < 45) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};
