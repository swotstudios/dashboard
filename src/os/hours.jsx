import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, fmtDay } from '../lib/ops.js';
import { fmt } from '../lib/forecast.js';
import { timeReport } from '../lib/time.js';
import { useOS, Block, Empty } from './ui.jsx';

const STEPS = [0.5, 1, 2, 3, 4];
export const hrs = n => `${n.toLocaleString('it-IT', { maximumFractionDigits: 2 })} h`;
const total = list => list.reduce((s, h) => s + h.ore, 0);

export function Mrr({ id }) {
  const { model } = useOS();
  const value = model.mrr.get(id);
  return value ? <span className="mrr">MRR: {fmt(value)}</span> : null;
}

function useLog() {
  const { create } = useOS();
  const [busy, setBusy] = useState(false);
  const log = async ({ id, nome, ore, data, taskId, nota }) => {
    if (busy || !(ore > 0)) return false;
    setBusy(true);
    const ok = await create('time', { titolo: `${nome} · ${data}`, progettoId: id, ore, data, taskId: taskId || undefined, nota: nota || undefined });
    setBusy(false);
    return ok;
  };
  return [log, busy];
}

/** The evening check-in: one line per active client */
export function CheckIn() {
  const { data, model, today, patch, go } = useOS();
  const [log, busy] = useLog();
  const mine = data.hours.filter(h => h.data === today && h.ore > 0);
  const active = model.boards.filter(b => b.cliente?.fase === 'Attivo').sort((a, b) => a.nome.localeCompare(b.nome));
  return (
    <Block icon="⏱️" title="Quanto hai lavorato oggi?" hint={mine.length ? `${hrs(total(mine))} segnate` : 'Una stima va benissimo'}>
      {active.map(b => {
        const done = mine.filter(h => h.progettoIds[0] === b.key);
        return (
          <div key={b.key} className="checkin">
            <button className="checkin-name" onClick={() => go(`cliente/${b.key}`)}>{b.nome}{done.length > 0 && <b>{hrs(total(done))}</b>}</button>
            <div className="chips">
              {STEPS.slice(0, 3).map(n => (
                <button key={n} disabled={busy} aria-label={`Aggiungi ${n} ore a ${b.nome}`}
                  onClick={() => log({ id: b.key, nome: b.nome, ore: n, data: today })}>+{n.toLocaleString('it-IT')}</button>
              ))}
              {done.length > 0 && (
                <button aria-label={`Azzera le ore di oggi di ${b.nome}`} onClick={() => done.forEach(h => patch('time', h.id, { ore: 0 }, { undoable: false }))}>✕</button>
              )}
            </div>
          </div>
        );
      })}
      {!active.length && <Empty>Nessun cliente attivo.</Empty>}
    </Block>
  );
}

/** Time block on a client page */
export function ClientTime({ b }) {
  const { data, today, patch } = useOS();
  const [log, busy] = useLog();
  const [date, setDate] = useState(today);
  const [taskId, setTaskId] = useState('');
  const [nota, setNota] = useState('');
  const [custom, setCustom] = useState('');
  const mine = data.hours.filter(h => h.progettoIds[0] === b.key && h.ore > 0).sort((x, y) => (y.data ?? '').localeCompare(x.data ?? ''));
  const month = mine.filter(h => h.data?.slice(0, 7) === today.slice(0, 7));
  const worked = new Set(month.map(h => h.data)).size;
  const titles = new Map(data.tasks.map(t => [t.id, t.title]));
  const save = async ore => {
    if (await log({ id: b.key, nome: b.nome, ore, data: date, taskId, nota: nota.trim() })) { setNota(''); setCustom(''); setTaskId(''); }
  };
  const when = date === today ? 'oggi' : date === addDays(today, -1) ? 'ieri' : `il ${fmtDay(date, today)}`;
  return (
    <Block icon="⏱️" title={`Quanto hai lavorato ${when} su questo cliente?`} tone="focus">
      <div className="time-form">
        <select value={taskId} onChange={e => setTaskId(e.target.value)} aria-label="Task">
          <option value="">Su quale task? (facoltativo)</option>
          {[...b.openTasks, ...b.doneTasks.slice(0, 10)].map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        <input value={nota} onChange={e => setNota(e.target.value)} placeholder="Nota (facoltativa)" aria-label="Nota" />
        <input type="date" value={date} max={today} onChange={e => setDate(e.target.value || today)} aria-label="Giorno" />
        <div className="chips">
          {STEPS.map(n => <button key={n} disabled={busy} onClick={() => save(n)}>{n.toLocaleString('it-IT')} h</button>)}
          <form onSubmit={e => { e.preventDefault(); save(Number(custom.replace(',', '.'))); }}>
            <input inputMode="decimal" value={custom} onChange={e => setCustom(e.target.value)} placeholder="altro" aria-label="Altre ore" />
          </form>
        </div>
      </div>
      <p className="empty">{month.length ? `Questo mese: ${hrs(total(month))} in ${worked} ${worked === 1 ? 'giorno' : 'giorni'}` : 'Ancora nessuna ora questo mese.'}</p>
      {mine.slice(0, 8).map(h => (
        <div key={h.id} className="row">
          <span className="row-title">{fmtDay(h.data, today)}<em>{[titles.get(h.taskIds[0]), h.nota].filter(Boolean).join(' · ')}</em></span>
          <label className="hours-edit">
            <input key={h.ore} inputMode="decimal" defaultValue={String(h.ore).replace('.', ',')} aria-label="Ore (0 per togliere)"
              onBlur={e => {
                const ore = Number(e.target.value.replace(',', '.'));
                if (e.target.value.trim() && ore >= 0 && ore !== h.ore) patch('time', h.id, { ore });
              }}
              onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /> h
          </label>
        </div>
      ))}
    </Block>
  );
}

/** Monthly ranking: revenue divided by the time it takes */
export function Yield() {
  const { data, model, today, go } = useOS();
  const [month, setMonth] = useState(today.slice(0, 7));
  const rows = timeReport(data.hours, data.fatture, month).filter(r => model.byId.has(r.id));
  const tracked = rows.filter(r => r.ore > 0).sort((a, b) => b.resa - a.resa);
  const untracked = rows.filter(r => !r.ore && r.ricavo > 0).sort((a, b) => b.ricavo - a.ricavo);
  const ore = tracked.reduce((s, r) => s + r.ore, 0);
  const ricavo = tracked.reduce((s, r) => s + r.ricavo, 0);
  const average = ore ? ricavo / ore : 0;
  const titles = new Map(data.tasks.map(t => [t.id, t.title]));
  const shift = n => setMonth(addDays(`${month}-01`, n > 0 ? 32 : -1).slice(0, 7));
  return (
    <>
      <div className="cal-head">
        <button className="btn" onClick={() => shift(-1)} aria-label="Mese precedente"><ChevronLeft size={14} /></button>
        <strong>{new Date(`${month}-15T12:00:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}</strong>
        <button className="btn" onClick={() => shift(1)} aria-label="Mese successivo"><ChevronRight size={14} /></button>
        <small>{ore ? `${hrs(ore)} segnate · resa media ${fmt(average)}/h` : 'Segna le ore per vedere la resa di ogni cliente.'}</small>
      </div>
      <Block title="Resa per ora" count={tracked.length} hint="Ricavi del mese diviso le ore segnate">
        {tracked.map(r => (
          <details key={r.id} className="yield">
            <summary>
              <span className="yield-name">{model.byId.get(r.id).nome}
                <em>{hrs(r.ore)} in {r.giorni} {r.giorni === 1 ? 'giorno' : 'giorni'} · media {hrs(r.media)} · ricavo {fmt(r.ricavo)}</em>
              </span>
              <strong className={r.resa >= average ? 'good' : 'low'}>{fmt(r.resa)}/h</strong>
              <i style={{ width: `${tracked[0].resa ? (r.resa / tracked[0].resa) * 100 : 0}%` }} />
            </summary>
            {r.tasks.map(([id, h]) => <div key={id} className="line"><span>{titles.get(id) ?? 'Senza task'}</span><small>{hrs(h)}</small></div>)}
            <div className="line">
              <span>Task ancora aperte</span><small>{model.byId.get(r.id).openTasks.length}</small>
            </div>
            <button className="btn" onClick={() => go(`cliente/${r.id}`)}>Apri cliente</button>
          </details>
        ))}
        {!tracked.length && <Empty>Nessuna ora segnata in questo mese.</Empty>}
      </Block>
      {untracked.length > 0 && (
        <Block title="Pagano, ma senza ore segnate" count={untracked.length}>
          {untracked.map(r => (
            <button key={r.id} className="line" onClick={() => go(`cliente/${r.id}`)}>
              <span>{model.byId.get(r.id).nome}</span><small>{fmt(r.ricavo)}</small>
            </button>
          ))}
        </Block>
      )}
    </>
  );
}
