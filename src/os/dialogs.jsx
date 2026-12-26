import React, { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { addDays } from '../lib/ops.js';
import { useOS, Overlay, Prop, PillSelect, DateCell, CheckCircle, STATUS, PRIO, CALL_TYPES } from './ui.jsx';

export function TaskSheet({ id, onClose }) {
  const { data, model, today, patch } = useOS();
  const t = data.tasks.find(x => x.id === id);
  if (!t) return null;
  const set = fields => patch('task', t.id, fields);
  return (
    <Overlay side title="Task" onClose={onClose}>
      <div className="title-line">
        <CheckCircle done={t.status === 'Done'} priority={t.priorita}
          onClick={() => set({ status: t.status === 'Done' ? 'Not started' : 'Done' })} />
        <textarea className="title-input" rows={2} defaultValue={t.title} aria-label="Titolo"
          onBlur={e => e.target.value.trim() && e.target.value !== t.title && set({ title: e.target.value.trim() })} />
      </div>
      {t.status !== 'Done' && (
        <div className="quick">
          <button className="btn primary" onClick={() => { set({ status: 'Done' }); onClose(); }}>✓ Fatta</button>
          <button className="btn" onClick={() => set({ scadenza: today })}>Oggi</button>
          <button className="btn" onClick={() => set({ scadenza: addDays(today, 1) })}>Domani</button>
          <button className="btn" onClick={() => set({ scadenza: addDays(today, 7) })}>+7 giorni</button>
        </div>
      )}
      <Prop label="Stato">
        <PillSelect tone={STATUS[t.status]?.tone} value={t.status} label="Stato"
          options={Object.entries(STATUS).map(([k, v]) => [k, v.label])} onChange={status => set({ status })} />
      </Prop>
      <Prop label="Priorità">
        <PillSelect tone={PRIO[t.priorita]?.tone} value={t.priorita} label="Priorità"
          options={Object.entries(PRIO).map(([k, v]) => [k, v.label])} onChange={priorita => set({ priorita })} />
      </Prop>
      <Prop label="Scadenza"><DateCell value={t.scadenza} onChange={scadenza => set({ scadenza })} /></Prop>
      <Prop label="Cliente">
        <PillSelect value={t.progettoIds[0]} label="Cliente" placeholder="Nessuno"
          options={model.clienti.map(c => [c.id, c.nome])} onChange={progettoId => set({ progettoId })} />
      </Prop>
      <label className="notes">Note
        <textarea rows={8} defaultValue={t.note} placeholder="Scrivi qui…"
          onBlur={e => e.target.value !== t.note && set({ note: e.target.value })} />
      </label>
      <a className="btn" href={t.notionUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Apri in Notion</a>
    </Overlay>
  );
}

const KINDS = [['task', 'Task'], ['call', 'Call'], ['milestone', 'Milestone']];

export function NewSheet({ preset, onClose }) {
  const { model, today, create, patch } = useOS();
  const [kind, setKind] = useState(preset.kind ?? 'task');
  const [f, setF] = useState({
    name: '', progettoId: preset.progettoId ?? '', date: preset.date ?? (preset.kind === 'call' ? today : ''),
    end: '', priorita: 'Secondario', tipo: 'Call', next: '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));

  const submit = async e => {
    e.preventDefault();
    const name = f.name.trim();
    if (!name || busy) return;
    const progettoId = f.progettoId || undefined;
    const date = f.date || undefined;
    const fields = {
      task:      { title: name, progettoId, priorita: f.priorita, status: 'Not started', scadenza: date },
      call:      { titolo: name, progettoId, tipo: f.tipo, data: date },
      milestone: { nome: name, progettoId, status: 'Not started', inizio: date, scadenza: f.end || undefined },
    }[kind];
    setBusy(true);
    const ok = await create(kind, fields);
    // after a call, the routine is to note when to get back to the client
    if (ok && kind === 'call' && progettoId) {
      await patch('client', progettoId, { ultimoFollowUp: date ?? today, ...(f.next ? { prossimoContatto: f.next } : {}) }, { undoable: false });
    }
    setBusy(false);
    if (ok) onClose();
  };

  const chips = (key, options) => (
    <div className="chips">
      {options.map(([v, l]) => <button type="button" key={l} className={f[key] === v ? 'on' : ''} onClick={() => set(key, v)}>{l}</button>)}
    </div>
  );

  return (
    <Overlay title="Nuovo" onClose={onClose}>
      <form onSubmit={submit} className="form">
        <div className="chips">
          {KINDS.map(([k, l]) => (
            <button type="button" key={k} className={kind === k ? 'on' : ''}
              onClick={() => { setKind(k); if (k === 'call' && !f.date) set('date', today); }}>{l}</button>
          ))}
        </div>
        <input className="big" autoFocus enterKeyHint="done" value={f.name} onChange={e => set('name', e.target.value)}
          placeholder={kind === 'call' ? 'Di cosa avete parlato?' : 'Cosa c’è da fare?'} aria-label="Titolo" />
        <label>Cliente
          <select value={f.progettoId} onChange={e => set('progettoId', e.target.value)}>
            <option value="">Nessuno</option>
            {model.clienti.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </label>
        <label>{kind === 'task' ? 'Scadenza' : kind === 'call' ? 'Data' : 'Inizio'}
          <input type="date" value={f.date} onChange={e => set('date', e.target.value)} />
        </label>
        {kind === 'task' && chips('date', [[today, 'Oggi'], [addDays(today, 1), 'Domani'], [addDays(today, 7), 'Tra 7 giorni'], ['', 'Senza data']])}
        {kind === 'task' && chips('priorita', Object.entries(PRIO).map(([k, v]) => [k, v.label]))}
        {kind === 'call' && <>
          {chips('tipo', CALL_TYPES.map(t => [t, t]))}
          {f.progettoId && <label>Prossimo contatto<input type="date" value={f.next} onChange={e => set('next', e.target.value)} /></label>}
        </>}
        {kind === 'milestone' && <label>Scadenza<input type="date" value={f.end} onChange={e => set('end', e.target.value)} /></label>}
        <button className="btn primary" disabled={busy || !f.name.trim()}>{busy ? 'Salvo su Notion…' : 'Crea su Notion'}</button>
      </form>
    </Overlay>
  );
}

export function Palette({ pages, onClose }) {
  const { data, model, go, openTask, create } = useOS();
  const [q, setQ] = useState('');
  const [index, setIndex] = useState(0);

  const results = useMemo(() => {
    const n = q.trim().toLowerCase();
    const has = s => s.toLowerCase().includes(n);
    const list = [
      ...pages.filter(p => has(p.label)).map(p => ({ type: 'Sezione', label: p.label, run: () => go(p.id) })),
      ...model.clienti.filter(c => n && has(c.nome)).map(c => ({ type: 'Cliente', label: c.nome, run: () => go(`cliente/${c.id}`) })),
      ...data.tasks.filter(t => n && has(t.title)).sort((a, b) => (a.status === 'Done') - (b.status === 'Done'))
        .map(t => ({ type: t.status === 'Done' ? 'Task fatta' : 'Task', label: t.title, run: () => openTask(t.id) })),
    ].slice(0, 9);
    if (n) list.push({ type: 'Crea task', label: q.trim(), run: () => create('task', { title: q.trim(), status: 'Not started', priorita: 'Secondario' }) });
    return list;
  }, [q, data, model, pages, go, openTask, create]);

  const pick = r => { if (!r) return; onClose(); r.run(); };
  const onKey = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(i + 1, results.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(i - 1, 0)); }
    if (e.key === 'Enter') { e.preventDefault(); pick(results[index]); }
  };

  return (
    <Overlay title="Cerca" onClose={onClose}>
      <div className="capture">
        <Search size={16} />
        <input autoFocus value={q} placeholder="Cerca task, clienti, sezioni…" aria-label="Cerca"
          onChange={e => { setQ(e.target.value); setIndex(0); }} onKeyDown={onKey} />
      </div>
      {results.map((r, i) => (
        <button key={i} className={`result ${i === index ? 'on' : ''}`} onClick={() => pick(r)} onMouseEnter={() => setIndex(i)}>
          <span>{r.label}</span><small>{r.type}</small>
        </button>
      ))}
    </Overlay>
  );
}
