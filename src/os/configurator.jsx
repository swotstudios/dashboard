import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { fmt } from '../lib/forecast.js';
import { mrrByClient, timeReport } from '../lib/time.js';
import {
  YEAR, STATI, CARICHI, uid, newClient, defaultScenario, months, clientRow, totals, parseScenario,
} from '../lib/portfolio.js';
import { useOS } from './ui.jsx';

const DRAFT = 'portfolio-draft';
const MESI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const NAMES = ['Portafoglio attuale', 'Scenario conservativo', 'Scenario Beauty Star', 'Scenario Caddy’s', 'Scenario massima redditività', 'Scenario post-automazione'];
const hours = n => `${n.toLocaleString('it-IT', { maximumFractionDigits: 1 })} h`;
const perHour = n => (n === null ? '—' : `${fmt(n)}/h`);
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const readDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT)); } catch { return null; } };
const writeDraft = v => {
  try { v ? localStorage.setItem(DRAFT, JSON.stringify(v)) : localStorage.removeItem(DRAFT); } catch { /* private mode */ }
};

function Num({ value, onChange, label, placeholder = '—', max }) {
  return (
    <input type="number" inputMode="decimal" min="0" max={max} aria-label={label} placeholder={placeholder}
      value={value ?? ''} onChange={e => onChange(e.target.value === '' ? null : Math.max(0, Number(e.target.value)))} />
  );
}

function Bar({ value, max, over, label }) {
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemax={max}>
      <i className={over ? 'over' : ''} style={{ width: `${Math.min(100, max ? (value / max) * 100 : 0)}%` }} />
    </div>
  );
}

export default function Configurator() {
  const { data, today, create, patch } = useOS();
  const saved = data.scenarios
    .filter(p => !p.archiviato)
    .map(p => ({ page: p, ...parseScenario(p.dati) }))
    .filter(s => s.clients)
    .sort((a, b) => a.page.nome.localeCompare(b.page.nome));

  const [draft, setDraft] = useState(() => {
    const d = readDraft();
    if (d) return d;
    const first = saved[0];
    return first
      ? { uid: first.uid, nome: first.page.nome, clients: first.clients, settings: first.settings, dirty: false }
      : { uid: uid(), nome: NAMES[0], ...defaultScenario(), dirty: true };
  });
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const current = saved.find(s => s.uid === draft.uid);
  const update = next => { writeDraft(next); setDraft(next); };
  const edit = fields => update({ ...draft, ...fields, dirty: true });
  const setClient = (id, fields) => edit({ clients: draft.clients.map(c => (c.id === id ? { ...c, ...fields } : c)) });
  const setSetting = (key, v) => edit({ settings: { ...draft.settings, [key]: v } });

  const open = key => {
    setConfirmDelete(false);
    const s = saved.find(x => x.uid === key);
    if (!s) return;
    writeDraft(null);
    setDraft({ uid: s.uid, nome: s.page.nome, clients: s.clients, settings: s.settings, dirty: false });
  };

  const save = async asNew => {
    const key = asNew || !current ? uid() : draft.uid;
    const nome = draft.nome.trim() || 'Scenario senza nome';
    const final = asNew && current && nome === current.page.nome ? `${nome} (copia)` : nome;
    const dati = JSON.stringify({ uid: key, clients: draft.clients, settings: draft.settings });
    setBusy(true);
    let ok = true;
    if (!asNew && current) await patch('scenario', current.page.id, { nome: final, dati }, { undoable: false });
    else ok = await create('scenario', { nome: final, dati });
    setBusy(false);
    if (ok) { writeDraft(null); setDraft({ ...draft, uid: key, nome: final, dirty: false }); }
  };

  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    await patch('scenario', current.page.id, { archiviato: true }, { undoable: false });
    writeDraft(null);
    setDraft({ ...draft, uid: uid(), dirty: true });
    setConfirmDelete(false);
  };

  const t = totals(draft);
  const s = draft.settings;
  const overTarget = t.annuo > s.target;
  const overSoglia = t.annuo > s.soglia;
  const partial = t.mancanti.length > 0;

  // real figures from Notion, shown next to the estimates
  const byName = new Map(data.clienti.map(c => [norm(c.nome), c.id]));
  const realMrr = mrrByClient(data.fatture, today.slice(0, 7));
  const realHours = new Map(timeReport(data.hours, [], today.slice(0, 7)).map(r => [r.id, r.ore]));

  return (
    <div className="config">
      <div className="filters">
        <select className="search" value={current ? draft.uid : ''} aria-label="Scenario salvato" onChange={e => open(e.target.value)}>
          {!current && <option value="">Bozza non salvata</option>}
          {saved.map(x => <option key={x.uid} value={x.uid}>{x.page.nome}</option>)}
        </select>
        <input className="search" value={draft.nome} list="scenario-names" aria-label="Nome scenario" onChange={e => edit({ nome: e.target.value })} />
        <datalist id="scenario-names">{NAMES.map(n => <option key={n} value={n} />)}</datalist>
        <button className="btn primary" disabled={busy || (!draft.dirty && !!current)} onClick={() => save(false)}>Salva</button>
        {current && <button className="btn" disabled={busy} onClick={() => save(true)}>Salva come nuovo</button>}
        {current && <button className="btn" onClick={remove}>{confirmDelete ? 'Confermi?' : 'Elimina scenario'}</button>}
        {draft.dirty && <small className="empty">Modifiche non salvate</small>}
      </div>

      <div className="kpis">
        <div className="kpi">
          <span>Fatturato {YEAR}</span>
          <strong>{fmt(t.annuo)}</strong>
          <Bar value={t.annuo} max={s.target} over={overTarget} label="Fatturato rispetto al target" />
          <small className={overTarget ? 'orange' : ''}>
            {overTarget ? `Target superato di ${fmt(-t.margine)}` : `Mancano ${fmt(t.margine)} a ${fmt(s.target)}`}
          </small>
        </div>
        <div className="kpi">
          <span>Netto medio al mese</span>
          <strong>{fmt(t.nettoMese)}</strong>
          <small>Stima: accantonamento {s.tasse}%{s.costi ? `, costi ${fmt(s.costi)}/mese` : ''}</small>
        </div>
        <div className="kpi">
          <span>Ore a settimana {partial && '(parziale)'}</span>
          <strong>{hours(t.oreSettimana)}</strong>
          <Bar value={t.oreSettimana} max={s.oreSettimana} over={t.oreSettimana > s.oreSettimana} label="Ore rispetto all'obiettivo" />
          <small>Dopo automazione {hours(t.oreSettimanaDopo)} · obiettivo {s.oreSettimana} h</small>
        </div>
        <div className="kpi">
          <span>Valore orario {partial && '(parziale)'}</span>
          <strong>{perHour(t.resa)}</strong>
          <small>Dopo automazione {perHour(t.resaDopo)}</small>
        </div>
      </div>

      {overSoglia
        ? <div className="banner">Sopra {fmt(s.soglia)}: nel forfettario si esce subito dal regime. Conta l’incassato nell’anno; verificalo con il commercialista.</div>
        : overTarget && <div className="banner">Sopra {fmt(s.target)}: nel forfettario si esce dal regime dall’anno dopo. Conta l’incassato nell’anno.</div>}
      {partial && <p className="empty">Ore e valore orario sono parziali: mancano le ore di {t.mancanti.join(', ')}.</p>}

      <details className="block">
        <summary>Tutti i numeri</summary>
        <div className="line"><span>Fatturato mensile ricorrente ({t.scelti} clienti)</span><small>{fmt(t.mensile)}</small></div>
        <div className="line"><span>Margine residuo sul target</span><small>{fmt(t.margine)}</small></div>
        <div className="line"><span>Netto annuale stimato</span><small>{fmt(t.netto)}</small></div>
        <div className="line"><span>Ore di gestione al mese, media</span><small>{hours(t.oreMese)} → {hours(t.oreMeseDopo)}</small></div>
        <div className="line"><span>Ore recuperabili con l’automazione, al mese</span><small>{hours(t.recuperabili)}</small></div>
      </details>

      <details className="block">
        <summary>Impostazioni</summary>
        <div className="settings">
          {[['target', 'Target annuale €'], ['soglia', 'Seconda soglia €'], ['tasse', 'Accantonamento %'], ['oreSettimana', 'Ore a settimana'],
            ['altreOre', 'Altre ore a settimana (commerciale, admin, urgenze)'], ['costi', 'Costi al mese €'], ['extra', 'Extra una tantum nell’anno €']].map(([key, label]) => (
            <label key={key}>{label}<Num label={label} value={s[key]} onChange={v => setSetting(key, v)} /></label>
          ))}
        </div>
      </details>

      <div className="block portfolio">
        <table>
          <thead>
            <tr>{['', 'Cliente', 'Stato', 'Fee/mese', 'Da', 'Mesi', `Anno ${YEAR}`, 'Ore/mese', 'Autom. %', 'Ore dopo', '€/h', '€/h dopo', 'Carico', ''].map((h, i) => <th key={i}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {draft.clients.map(c => {
              const r = clientRow(c);
              const id = byName.get(norm(c.nome));
              const mrr = realMrr.get(id);
              const worked = realHours.get(id);
              const set = fields => setClient(c.id, fields);
              const name = c.nome || 'nuovo cliente';
              return (
                <tr key={c.id} className={c.on ? '' : 'off'}>
                  <td className="c-on"><input type="checkbox" checked={c.on} aria-label={`Includi ${name}`} onChange={e => set({ on: e.target.checked })} /></td>
                  <td className="c-name"><input value={c.nome} placeholder="Nome cliente" aria-label="Nome cliente" onChange={e => set({ nome: e.target.value })} /></td>
                  <td data-label="Stato"><select value={c.stato} aria-label={`Stato ${name}`} onChange={e => set({ stato: e.target.value })}>{STATI.map(x => <option key={x}>{x}</option>)}</select></td>
                  <td data-label="Fee/mese">
                    <Num label={`Fee ${name}`} value={c.fee} onChange={fee => set({ fee })} />
                    {mrr && mrr !== c.fee && <em>in fatture {fmt(mrr)}</em>}
                  </td>
                  <td data-label="Da"><select value={c.da} aria-label={`Mese di partenza ${name}`} onChange={e => set({ da: Number(e.target.value) })}>{MESI.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></td>
                  <td data-label="Mesi"><Num label={`Mesi ${name}`} max="12" placeholder={String(months({ ...c, mesi: null }))} value={c.mesi} onChange={mesi => set({ mesi })} /></td>
                  <td data-label={`Anno ${YEAR}`} className="out">{fmt(r.annuo)}</td>
                  <td data-label="Ore/mese">
                    <Num label={`Ore ${name}`} value={c.ore} onChange={ore => set({ ore })} />
                    {worked > 0 && <em>segnate {hours(worked)} questo mese</em>}
                  </td>
                  <td data-label="Autom. %"><Num label={`Automazione ${name}`} max="100" value={c.auto} onChange={auto => set({ auto })} /></td>
                  <td data-label="Ore dopo" className="out">{r.dopo === null ? '—' : hours(r.dopo)}</td>
                  <td data-label="€/h" className="out">{r.resa === null ? '—' : fmt(r.resa)}</td>
                  <td data-label="€/h dopo" className="out">{r.resaDopo === null ? '—' : fmt(r.resaDopo)}</td>
                  <td data-label="Carico"><select value={c.carico ?? ''} aria-label={`Carico mentale ${name}`} onChange={e => set({ carico: e.target.value || null })}><option value="">—</option>{CARICHI.map(x => <option key={x}>{x}</option>)}</select></td>
                  <td className="c-del"><button aria-label={`Elimina ${name}`} title="Elimina" onClick={() => edit({ clients: draft.clients.filter(x => x.id !== c.id) })}><Trash2 size={14} /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button className="btn" onClick={() => edit({ clients: [...draft.clients, newClient()] })}><Plus size={14} /> Aggiungi cliente</button>
      </div>
    </div>
  );
}
