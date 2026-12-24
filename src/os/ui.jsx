import React, { createContext, useContext, useEffect, useState } from 'react';
import { Check, X, Plus } from 'lucide-react';
import { addDays, daysBetween, fmtDay } from '../lib/ops.js';

export const Ctx = createContext(null);
export const useOS = () => useContext(Ctx);

export const STATUS = {
  'Not started':       { label: 'Da fare',        tone: 'gray' },
  'In progress':       { label: 'In corso',       tone: 'blue' },
  'In attesa cliente': { label: 'Attesa cliente', tone: 'yellow' },
  Done:                { label: 'Fatta',          tone: 'green' },
};
export const PRIO = {
  Urgente:     { label: 'Urgente',     tone: 'red' },
  Prioritario: { label: 'Prioritaria', tone: 'orange' },
  Secondario:  { label: 'Secondaria',  tone: 'gray' },
};
export const PHASES = ['Lead', 'Preventivo inviato', 'Attivo', 'In pausa', 'Chiuso'];
export const PHASE_TONE = { Lead: 'yellow', 'Preventivo inviato': 'orange', Attivo: 'green', 'In pausa': 'gray', Chiuso: 'gray' };
export const MOODS = ['🌟 Entusiasta', '😊 Felice', '😐 Neutro', '😤 Stressato', '😠 Insoddisfatto'];
export const CALL_TYPES = ['Call', 'Riunione', 'Messaggio', 'Interna'];

const RANK = { Urgente: 0, Prioritario: 1, Secondario: 2 };
export const byUrgency = (a, b) =>
  (a.scadenza ?? '9999').localeCompare(b.scadenza ?? '9999') || (RANK[a.priorita] - RANK[b.priorita]) || a.title.localeCompare(b.title);

export function PillSelect({ value, options, onChange, tone = 'gray', label, placeholder }) {
  return (
    <select className={`pill ${tone}`} value={value ?? ''} aria-label={label} title={label}
      onClick={e => e.stopPropagation()} onChange={e => onChange(e.target.value || null)}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map(o => (Array.isArray(o)
        ? <option key={o[0]} value={o[0]}>{o[1]}</option>
        : <option key={o} value={o}>{o}</option>))}
    </select>
  );
}

// commits on blur or Enter, so a half-typed year is never sent to Notion
export function DateCell({ value, onChange, label = 'Scadenza', tone = '' }) {
  return (
    <input type="date" className={`date ${tone} ${value ? '' : 'unset'}`} aria-label={label} title={label}
      key={value ?? ''} defaultValue={value ?? ''} onClick={e => e.stopPropagation()}
      onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={e => e.target.value !== (value ?? '') && onChange(e.target.value || null)} />
  );
}

export function dueTone(date, today, done) {
  if (done || !date) return '';
  const n = daysBetween(today, date);
  return n < 0 ? 'red' : n <= 1 ? 'orange' : '';
}

export function CheckCircle({ done, priority, onClick }) {
  const [popping, setPopping] = useState(false);
  const click = e => {
    e.stopPropagation();
    if (popping) return;
    if (done) return onClick();
    setPopping(true);
    setTimeout(() => { setPopping(false); onClick(); }, 380);
  };
  return (
    <button className={`check ${PRIO[priority]?.tone ?? 'gray'} ${done || popping ? 'on' : ''}`} onClick={click}
      aria-label={done ? 'Riapri' : 'Completa'} title={done ? 'Riapri' : 'Completa'}>
      <Check size={13} strokeWidth={3.5} />
    </button>
  );
}

export function TaskRow({ t, showClient = true }) {
  const { model, today, patch, openTask, go } = useOS();
  const done = t.status === 'Done';
  const board = model.owner.get(t.id);
  const set = fields => patch('task', t.id, fields);
  return (
    <div className={`row ${done ? 'done' : ''}`} draggable
      onDragStart={e => e.dataTransfer.setData('task', t.id)}>
      <CheckCircle done={done} priority={t.priorita} onClick={() => set({ status: done ? 'Not started' : 'Done' })} />
      <button className="row-title" onClick={() => openTask(t.id)}>{t.title}</button>
      <div className="row-props">
        {showClient && board && (
          <button className="client" onClick={() => !board.pseudo && go(`cliente/${board.key}`)}>{board.nome}</button>
        )}
        <PillSelect label="Stato" tone={STATUS[t.status]?.tone} value={t.status}
          options={Object.entries(STATUS).map(([k, v]) => [k, v.label])} onChange={status => set({ status })} />
        <PillSelect label="Priorità" tone={PRIO[t.priorita]?.tone} value={t.priorita}
          options={Object.entries(PRIO).map(([k, v]) => [k, v.label])} onChange={priorita => set({ priorita })} />
        <DateCell value={t.scadenza} tone={dueTone(t.scadenza, today, done)} onChange={scadenza => set({ scadenza })} />
        {!done && (
          <span className="snooze">
            <button onClick={() => set({ scadenza: addDays(today, 1) })}>domani</button>
            <button onClick={() => set({ scadenza: addDays(today, 7) })}>+7g</button>
          </span>
        )}
      </div>
    </div>
  );
}

// type a title, press Enter: the fastest way to capture a task
export function Capture({ fields = {}, placeholder = 'Aggiungi una task e premi Invio' }) {
  const { create } = useOS();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    if (await create('task', { status: 'Not started', priorita: 'Secondario', ...fields, title: title.trim() })) setTitle('');
    setBusy(false);
  };
  return (
    <form className="capture" onSubmit={submit}>
      <Plus size={16} />
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder={busy ? 'Salvo su Notion…' : placeholder}
        disabled={busy} aria-label="Nuova task" />
    </form>
  );
}

export function Block({ icon, title, count, hint, children, tone = '' }) {
  return (
    <section className={`block ${tone}`}>
      <header><h2>{icon} {title}</h2>{count != null && <span className="count">{count}</span>}{hint && <small>{hint}</small>}</header>
      {children}
    </section>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <nav className="tabs">
      {tabs.map(([k, l]) => <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}
    </nav>
  );
}

export const Empty = ({ children }) => <p className="empty">{children}</p>;

export function Overlay({ onClose, side, title, children }) {
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className={`overlay ${side ? 'side' : ''}`} onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-label={title}>
        <header><h2>{title}</h2><button onClick={onClose} aria-label="Chiudi"><X size={18} /></button></header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export const Prop = ({ label, children }) => <div className="prop"><span>{label}</span><div>{children}</div></div>;

export const shortDate = (d, today) => (d ? fmtDay(d, today) : '—');
