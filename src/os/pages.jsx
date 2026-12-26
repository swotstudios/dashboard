import React, { useState } from 'react';
import { ExternalLink, ChevronLeft, ChevronRight, Plus, SlidersHorizontal } from 'lucide-react';
import { addDays, daysBetween, todayStr, fmtDay, relDay } from '../lib/ops.js';
import {
  useOS, TaskRow, Capture, Block, Tabs, Empty, PillSelect, DateCell, Prop, byUrgency, dueTone, shortDate,
  STATUS, PHASES, PHASE_TONE, MOODS, useIsPhone,
} from './ui.jsx';
import { CheckIn, ClientTime, Yield, Mrr } from './hours.jsx';

const open = t => t.status !== 'Done';
const rows = (list, props) => list.map(t => <TaskRow key={t.id} t={t} {...props} />);
const dropTask = handler => ({
  onDragOver: e => { if (e.dataTransfer.types.includes('task')) e.preventDefault(); },
  onDrop: e => { const id = e.dataTransfer.getData('task'); if (id) { e.preventDefault(); handler(id); } },
});

// ── Oggi ──────────────────────────────────────────────────────────────────────

export function Today() {
  const { data, model, today, go, add } = useOS();
  const tasks = data.tasks.filter(open);
  const waiting = tasks.filter(t => t.status === 'In attesa cliente').sort(byUrgency);
  const active = tasks.filter(t => t.status !== 'In attesa cliente');
  const due = active.filter(t => t.scadenza && t.scadenza <= today).sort(byUrgency);
  const doing = active.filter(t => t.status === 'In progress' && !due.includes(t)).sort(byUrgency);
  const week = active.filter(t => t.scadenza > today && t.scadenza <= addDays(today, 7) && t.status !== 'In progress').sort(byUrgency);
  const undated = active.filter(t => !t.scadenza && t.status !== 'In progress').sort(byUrgency);
  const done = data.tasks.filter(t => !open(t) && t.editedAt && todayStr(new Date(t.editedAt)) === today);
  const contacts = model.boards.filter(b => b.contactDue);
  const calls = data.calls.filter(c => c.data >= today && c.data <= addDays(today, 7)).sort((a, b) => a.data.localeCompare(b.data));
  const late = model.boards.flatMap(b => b.openMilestones.filter(m => m.scadenza && m.scadenza <= addDays(today, 14)).map(m => ({ ...m, b })));

  const total = due.length + done.length;
  const now = new Date();
  const routine = now.getDay() === 5
    ? { text: 'È venerdì: guarda i clienti e segna il prossimo contatto.', action: 'Apri revisione', run: () => go('clienti') }
    : { text: 'Dopo una call, registrala e segna quando risentirvi.', action: 'Registra call', run: () => add({ kind: 'call' }) };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
          <p>{due.length ? `${due.length} ${due.length === 1 ? 'cosa' : 'cose'} da chiudere oggi` : 'Niente in scadenza oggi'}
            {done.length > 0 && ` · ${done.length} già ${done.length === 1 ? 'fatta' : 'fatte'}`}</p>
        </div>
      </header>
      {total > 0 && <div className="progress" title={`${done.length} di ${total}`}><i style={{ width: `${(done.length / total) * 100}%` }} /></div>}
      <div className="routine"><span>{routine.text}</span><button className="btn" onClick={routine.run}>{routine.action}</button></div>

      <Week />
      {now.getHours() >= 17 && <CheckIn />}

      <div className="split">
        <div>
          <Capture fields={{ scadenza: today }} placeholder="Aggiungi una task per oggi e premi Invio" />
          <Block icon="🔥" title="Oggi e in ritardo" count={due.length} tone="focus">
            {rows(due)}
            {!due.length && <Empty>Tutto pulito. Pesca qualcosa da “In corso” o “Senza data”.</Empty>}
          </Block>
          {doing.length > 0 && <Block icon="▶️" title="In corso" count={doing.length}>{rows(doing)}</Block>}
          {week.length > 0 && <Block icon="🗓️" title="Prossimi 7 giorni" count={week.length}>{rows(week)}</Block>}
          {waiting.length > 0 && <Block icon="⏳" title="In attesa cliente" count={waiting.length}>{rows(waiting)}</Block>}
          {undated.length > 0 && <Block icon="📥" title="Senza data" count={undated.length}>{rows(undated)}</Block>}
          {done.length > 0 && <Block icon="✅" title="Fatte oggi" count={done.length}>{rows(done)}</Block>}
        </div>
        <aside>
          {now.getHours() < 17 && <CheckIn />}
          <Block icon="📞" title="Call in arrivo" count={calls.length}>
            {calls.map(c => <CallLine key={c.id} c={c} />)}
            {!calls.length && <Empty>Nessuna call nei prossimi 7 giorni.</Empty>}
          </Block>
          <Block icon="👋" title="Da risentire" count={contacts.length}>
            {contacts.map(b => (
              <button key={b.key} className="line" onClick={() => go(`cliente/${b.key}`)}>
                <span>{b.nome}</span><small className="red">{relDay(b.cliente.prossimoContatto, today)}</small>
              </button>
            ))}
            {!contacts.length && <Empty>Nessun contatto in scadenza.</Empty>}
          </Block>
          <Block icon="🚩" title="Milestone vicine" count={late.length}>
            {late.map(m => (
              <button key={m.id} className="line" onClick={() => go(`cliente/${m.b.key}`)}>
                <span>{m.nome}<em>{m.b.nome}</em></span>
                <small className={m.scadenza < today ? 'red' : ''}>{fmtDay(m.scadenza, today)}</small>
              </button>
            ))}
            {!late.length && <Empty>Nessuna scadenza nei prossimi 14 giorni.</Empty>}
          </Block>
        </aside>
      </div>
    </>
  );
}

const NO_FILTERS = { q: '', when: '', status: '', priority: '' };
const WHEN = {
  late:  (d, today) => !!d && d < today,
  today: (d, today) => d === today,
  week:  (d, today) => !!d && d >= today && d <= addDays(today, 7),
  none:  d => !d,
};
function matches(t, f, today, cliente = '') {
  const q = f.q.trim().toLowerCase();
  return (!q || `${t.title} ${cliente} ${t.note}`.toLowerCase().includes(q))
    && (!f.when || (WHEN[f.when](t.scadenza, today) && (f.when !== 'late' || open(t))))
    && (!f.status || t.status === f.status)
    && (!f.priority || t.priorita === f.priority);
}

// the next seven days: see the load at a glance and plan on any of them
function Week() {
  const { data, today, add, patch } = useOS();
  const [day, setDay] = useState(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const on = d => data.tasks.filter(t => open(t) && t.scadenza === d);
  const callsOn = d => data.calls.filter(c => c.data === d);
  const weekday = d => new Date(`${d}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'short' });
  return (
    <div className="week">
      <div className="week-days">
        {days.map(d => (
          <button key={d} className={d === day ? 'on' : d === today ? 'now' : ''} aria-pressed={d === day}
            onClick={() => setDay(d === day ? null : d)} {...dropTask(id => patch('task', id, { scadenza: d }))}>
            <small>{weekday(d)}</small><b>{Number(d.slice(8))}</b>
            <i>{on(d).length || ''}{callsOn(d).length > 0 && ' 📞'}</i>
          </button>
        ))}
      </div>
      {day && (
        <Block title={new Date(`${day}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })} count={on(day).length}>
          {rows(on(day))}
          {callsOn(day).map(c => <CallLine key={c.id} c={c} />)}
          <button className="btn" onClick={() => add({ date: day })}><Plus size={14} /> Aggiungi in questo giorno</button>
        </Block>
      )}
    </div>
  );
}

// ── Task ──────────────────────────────────────────────────────────────────────

export function Tasks() {
  const { data, model, today, patch } = useOS();
  const [view, setView] = useState('board');
  const [client, setClient] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const mine = data.tasks.filter(t => !client || model.owner.get(t.id)?.key === client);
  const list = mine.filter(t => showDone || open(t)).sort(byUrgency);
  const [filters, setFilters] = useState(NO_FILTERS);
  const phone = useIsPhone();
  const [openFilters, setOpenFilters] = useState(false);
  const active = [client, filters.when, filters.status, filters.priority].filter(Boolean).length;
  const found = list.filter(t => matches(t, filters, today, model.owner.get(t.id)?.nome));
  const filtering = client || Object.values(filters).some(Boolean);
  const reset = () => { setFilters(NO_FILTERS); setClient(null); };
  const chips = (key, options) => options.map(([value, label]) => (
    <button key={value} className={filters[key] === value ? 'on' : ''} aria-pressed={filters[key] === value}
      onClick={() => setFilters(f => ({ ...f, [key]: f[key] === value ? '' : value }))}>{label}</button>
  ));
  const groups = [...new Set(list.map(t => model.owner.get(t.id)?.nome ?? 'Senza cliente'))].sort();
  const withTasks = model.boards.filter(b => b.tasks.length).sort((a, b) => a.nome.localeCompare(b.nome));

  return (
    <>
      <header className="page-head">
        <h1>Task</h1>
        {view !== 'lista' && (
          <PillSelect value={client} placeholder="Tutti i clienti" label="Filtra per cliente"
            options={withTasks.map(b => [b.key, b.nome])} onChange={setClient} />
        )}
      </header>
      <Tabs value={view} onChange={setView} tabs={[['board', 'Lavagna'], ['cliente', 'Per cliente'], ['lista', 'Tutte per data']]} />
      <Capture fields={client && !client.startsWith('label:') ? { progettoId: client } : {}} />

      {view === 'board' && (
        <div className="board">
          {Object.entries(STATUS).map(([status, s]) => {
            const cards = status === 'Done'
              ? mine.filter(t => t.status === 'Done').sort((a, b) => (b.editedAt ?? '').localeCompare(a.editedAt ?? '')).slice(0, 12)
              : list.filter(t => t.status === status);
            return (
              <div key={status} className="column" {...dropTask(id => {
                if (data.tasks.find(t => t.id === id)?.status !== status) patch('task', id, { status });
              })}>
                <h3><span className={`dot ${s.tone}`} />{s.label}<span className="count">{cards.length}</span></h3>
                {cards.map(t => <CardView key={t.id} t={t} />)}
                {!cards.length && <Empty>Trascina qui</Empty>}
              </div>
            );
          })}
        </div>
      )}

      {view !== 'board' && (
        <label className="toggle"><input type="checkbox" checked={showDone} onChange={e => { setShowDone(e.target.checked); if (!e.target.checked) setFilters(f => (f.status === 'Done' ? { ...f, status: '' } : f)); }} /> Mostra completate</label>
      )}
      {view === 'cliente' && groups.map(g => {
        const items = list.filter(t => (model.owner.get(t.id)?.nome ?? 'Senza cliente') === g);
        return <Block key={g} title={g} count={items.length}>{rows(items, { showClient: false })}</Block>;
      })}
      {view === 'lista' && <>
        <div className="filters">
          <input className="search" type="search" value={filters.q} aria-label="Cerca tra le task"
            placeholder="Cerca per titolo, cliente o note" onChange={e => setFilters(f => ({ ...f, q: e.target.value }))} />
          {phone && (
            <button className="btn" aria-expanded={openFilters} onClick={() => setOpenFilters(v => !v)}>
              <SlidersHorizontal size={14} /> Filtri{active > 0 && ` (${active})`}
            </button>
          )}
          {(!phone || openFilters) && <>
          <PillSelect value={client} placeholder="Tutti i clienti" label="Cliente"
            options={withTasks.map(b => [b.key, b.nome])} onChange={setClient} />
          <div className="chips"><span>Scadenza</span>{chips('when', [['late', 'In ritardo'], ['today', 'Oggi'], ['week', '7 giorni'], ['none', 'Senza data']])}</div>
          <div className="chips"><span>Stato</span>{chips('status', Object.entries(STATUS).filter(([k]) => showDone || k !== 'Done').map(([k, v]) => [k, v.label]))}</div>
          <div className="chips"><span>Priorità</span>{chips('priority', [['Urgente', 'Urgente'], ['Prioritario', 'Prioritaria'], ['Secondario', 'Secondaria']])}</div>
          </>}
          {filtering && <button className="btn" onClick={reset}>Azzera filtri</button>}
        </div>
        <Block title="Ordinate per scadenza" count={filtering ? `${found.length} di ${data.tasks.filter(t => showDone || open(t)).length}` : list.length}>
          {rows(found)}
          {!found.length && <Empty>Nessuna task con questi filtri.</Empty>}
        </Block>
      </>}
    </>
  );

}

function CardView({ t }) {
  const { model, today, openTask } = useOS();
  const b = model.owner.get(t.id);
  return (
    <button className="card" draggable onDragStart={e => e.dataTransfer.setData('task', t.id)} onClick={() => openTask(t.id)}>
      <span>{t.title}</span>
      <span className="card-meta">
        {b && <em>{b.nome}</em>}
        {t.scadenza && <em className={dueTone(t.scadenza, today, t.status === 'Done')}>{fmtDay(t.scadenza, today)}</em>}
        {t.priorita !== 'Secondario' && t.status !== 'Done' && <em className={t.priorita === 'Urgente' ? 'red' : 'orange'}>{t.priorita}</em>}
      </span>
    </button>
  );
}

// ── Clienti ───────────────────────────────────────────────────────────────────

export function Clients() {
  const { model, today, patch, go } = useOS();
  const [view, setView] = useState(new Date().getDay() === 5 ? 'revisione' : 'attivi');
  const [q, setQ] = useState('');
  const clients = model.boards.filter(b => !b.pseudo && b.nome.toLowerCase().includes(q.toLowerCase()));
  const active = clients.filter(b => b.cliente.fase === 'Attivo')
    .sort((a, b) => (a.cliente.prossimoContatto ?? '9999').localeCompare(b.cliente.prossimoContatto ?? '9999') || a.nome.localeCompare(b.nome));
  const review = active.filter(b => !b.cliente.prossimoContatto || b.cliente.prossimoContatto <= today);
  const set = (b, fields) => patch('client', b.key, fields);

  return (
    <>
      <header className="page-head">
        <h1>Clienti</h1>
        <input className="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Cerca cliente" />
      </header>
      <Tabs value={view} onChange={setView} tabs={[
        ['attivi', `Attivi ${active.length}`], ['revisione', `Revisione ${review.length}`], ['ore', 'Ore e resa'], ['lavagna', 'Lavagna'], ['tutti', 'Tutti'],
      ]} />

      {view === 'ore' && <Yield />}

      {view === 'attivi' && (
        <div className="grid">
          {active.map(b => (
            <button key={b.key} className={`client-card ${b.overdue ? 'late' : ''}`} onClick={() => go(`cliente/${b.key}`)}>
              <strong>{b.cliente.umore?.split(' ')[0]} {b.nome} <Mrr id={b.key} /></strong>
              <small>{b.cliente.servizi.join(' · ') || '—'}</small>
              <span className="next">{b.openTasks[0]?.title ?? 'Nessuna task aperta'}</span>
              <span className="card-meta">
                <em>{b.openTasks.length} task</em>
                {b.overdue > 0 && <em className="red">{b.overdue} in ritardo</em>}
                <em className={b.contactDue ? 'red' : ''}>
                  {b.cliente.prossimoContatto ? `contatto ${fmtDay(b.cliente.prossimoContatto, today)}` : 'contatto da fissare'}
                </em>
              </span>
            </button>
          ))}
        </div>
      )}

      {view === 'revisione' && (
        <Block title="Segna il prossimo contatto" count={review.length} hint="Attivi senza una data o con la data passata">
          {review.map(b => (
            <div key={b.key} className="row">
              <button className="row-title" onClick={() => go(`cliente/${b.key}`)}>
                {b.nome} <Mrr id={b.key} />
                <em>{b.cliente.ultimoFollowUp ? `ultimo follow-up ${relDay(b.cliente.ultimoFollowUp, today)}` : 'mai segnato'}</em>
              </button>
              <div className="row-props">
                <button className="btn" onClick={() => set(b, { ultimoFollowUp: today, prossimoContatto: addDays(today, 7) })}>Sentito oggi, +7g</button>
                <button className="btn" onClick={() => set(b, { prossimoContatto: addDays(today, 14) })}>+14g</button>
                <DateCell label="Prossimo contatto" value={b.cliente.prossimoContatto} onChange={prossimoContatto => set(b, { prossimoContatto })} />
              </div>
            </div>
          ))}
          {!review.length && <Empty>Revisione completata: ogni cliente attivo ha un prossimo contatto. 🎉</Empty>}
        </Block>
      )}

      {view === 'lavagna' && (
        <div className="board">
          {PHASES.filter(p => p !== 'Chiuso').map(phase => {
            const cards = clients.filter(b => b.cliente.fase === phase);
            return (
              <div key={phase} className="column"
                onDragOver={e => { if (e.dataTransfer.types.includes('client')) e.preventDefault(); }}
                onDrop={e => {
                  const b = model.byId.get(e.dataTransfer.getData('client'));
                  if (b && b.cliente.fase !== phase) set(b, { fase: phase });
                }}>
                <h3><span className={`dot ${PHASE_TONE[phase]}`} />{phase}<span className="count">{cards.length}</span></h3>
                {cards.map(b => (
                  <button key={b.key} className="card" draggable onDragStart={e => e.dataTransfer.setData('client', b.key)}
                    onClick={() => go(`cliente/${b.key}`)}>
                    <span>{b.cliente.umore?.split(' ')[0]} {b.nome} <Mrr id={b.key} /></span>
                    <span className="card-meta"><em>{b.cliente.servizi.join(' · ')}</em></span>
                  </button>
                ))}
                {!cards.length && <Empty>Trascina qui</Empty>}
              </div>
            );
          })}
        </div>
      )}

      {view === 'tutti' && (
        <Block title="Storico" count={clients.length}>
          {[...clients].sort((a, b) => a.nome.localeCompare(b.nome)).map(b => (
            <div key={b.key} className="row">
              <button className="row-title" onClick={() => go(`cliente/${b.key}`)}>{b.nome} <Mrr id={b.key} /></button>
              <div className="row-props">
                <PillSelect label="Fase" placeholder="Senza fase" tone={PHASE_TONE[b.cliente.fase]} value={b.cliente.fase}
                  options={PHASES} onChange={fase => set(b, { fase })} />
              </div>
            </div>
          ))}
        </Block>
      )}
    </>
  );
}

export function Client({ id }) {
  const { model, today, patch, go, add } = useOS();
  const b = model.byId.get(id);
  if (!b?.cliente) return <Empty>Cliente non trovato.</Empty>;
  const c = b.cliente;
  const set = fields => patch('client', c.id, fields);
  const calls = [...b.calls].sort((x, y) => (y.data ?? '').localeCompare(x.data ?? ''));
  return (
    <>
      <button className="back" onClick={() => go('clienti')}><ChevronLeft size={14} /> Clienti</button>
      <header className="page-head">
        <div><h1>{c.umore?.split(' ')[0]} {c.nome} <Mrr id={c.id} /></h1><p>{c.servizi.join(' · ')}</p></div>
        <a className="btn" href={c.notionUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Notion</a>
      </header>
      <ClientTime key={c.id} b={b} />
      <div className="props">
        <Prop label="Fase"><PillSelect label="Fase" placeholder="Senza fase" tone={PHASE_TONE[c.fase]} value={c.fase} options={PHASES} onChange={fase => set({ fase })} /></Prop>
        <Prop label="Umore"><PillSelect label="Umore" placeholder="—" value={c.umore} options={MOODS} onChange={umore => set({ umore })} /></Prop>
        <Prop label="Prossimo contatto"><DateCell label="Prossimo contatto" tone={b.contactDue ? 'red' : ''} value={c.prossimoContatto} onChange={prossimoContatto => set({ prossimoContatto })} /></Prop>
        <Prop label="Ultimo follow-up"><DateCell label="Ultimo follow-up" value={c.ultimoFollowUp} onChange={ultimoFollowUp => set({ ultimoFollowUp })} /></Prop>
        <Prop label="Fine contratto">{shortDate(c.scadenzaContratto, today)}</Prop>
      </div>
      <div className="split">
        <div>
          <Capture fields={{ progettoId: c.id }} placeholder={`Nuova task per ${c.nome}`} />
          <Block icon="✅" title="Task aperte" count={b.openTasks.length}>
            {rows(b.openTasks, { showClient: false })}
            {!b.openTasks.length && <Empty>Nessuna task aperta.</Empty>}
          </Block>
          {b.doneTasks.length > 0 && (
            <details className="block"><summary>Completate ({b.doneTasks.length})</summary>{rows(b.doneTasks.slice(0, 40), { showClient: false })}</details>
          )}
          <label className="block notes">Note cliente
            <textarea key={c.id} rows={6} defaultValue={c.note} placeholder="Tutto quello da ricordare su questo cliente…"
              onBlur={e => e.target.value !== c.note && set({ note: e.target.value })} />
          </label>
        </div>
        <aside>
          <Block icon="📞" title="Call" count={calls.length}>
            <button className="btn" onClick={() => add({ kind: 'call', progettoId: c.id })}><Plus size={14} /> Registra call</button>
            {calls.slice(0, 8).map(x => <CallLine key={x.id} c={x} hideClient />)}
          </Block>
          <Block icon="🚩" title="Roadmap" count={b.openMilestones.length}>
            <button className="btn" onClick={() => add({ kind: 'milestone', progettoId: c.id })}><Plus size={14} /> Milestone</button>
            {b.milestones.map(m => <MilestoneLine key={m.id} m={m} />)}
          </Block>
        </aside>
      </div>
    </>
  );
}

// ── Call ──────────────────────────────────────────────────────────────────────

function CallLine({ c, hideClient }) {
  const { model, today } = useOS();
  const name = model.byId.get(c.progettoIds[0])?.nome;
  return (
    <a className="line" href={c.notionUrl} target="_blank" rel="noreferrer">
      <span>{c.titolo}<em>{[!hideClient && name, c.tipo, c.ora].filter(Boolean).join(' · ')}</em></span>
      <small>{shortDate(c.data, today)}</small>
    </a>
  );
}

export function Calls() {
  const { data, today, add } = useOS();
  const sorted = [...data.calls].sort((a, b) => (b.data ?? '').localeCompare(a.data ?? ''));
  const upcoming = sorted.filter(c => c.data >= today).reverse();
  const past = sorted.filter(c => !(c.data >= today));
  const months = [...new Set(past.map(c => c.data?.slice(0, 7) ?? ''))];
  const label = m => (m ? new Date(`${m}-15T12:00:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }) : 'Senza data');
  return (
    <>
      <header className="page-head">
        <div><h1>Call e riunioni</h1><p>Dopo una call aggiungi una riga e scegli il cliente.</p></div>
        <button className="btn primary" onClick={() => add({ kind: 'call' })}><Plus size={14} /> Registra call</button>
      </header>
      <Block title="In arrivo" count={upcoming.length}>
        {upcoming.map(c => <CallLine key={c.id} c={c} />)}
        {!upcoming.length && <Empty>Nessuna call programmata.</Empty>}
      </Block>
      {months.map(m => {
        const items = past.filter(c => (c.data?.slice(0, 7) ?? '') === m);
        return <Block key={m} title={label(m)} count={items.length}>{items.map(c => <CallLine key={c.id} c={c} />)}</Block>;
      })}
    </>
  );
}

// ── Piano ─────────────────────────────────────────────────────────────────────

function MilestoneLine({ m }) {
  const { today, patch } = useOS();
  return (
    <div className="line">
      <span>{m.nome}<em className={m.status !== 'Done' && m.scadenza < today ? 'red' : ''}>
        {[m.inizio, m.scadenza].filter(Boolean).map(d => fmtDay(d, today)).join(' → ') || 'senza date'}</em></span>
      <PillSelect label="Stato milestone" tone={STATUS[m.status]?.tone} value={m.status}
        options={['Not started', 'In progress', 'Done'].map(k => [k, STATUS[k].label])}
        onChange={status => patch('milestone', m.id, { status })} />
    </div>
  );
}

function Calendar() {
  const { data, model, today, patch, openTask, add } = useOS();
  const phone = useIsPhone();
  const [picked, setPicked] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const first = `${month}-01`;
  const offset = (new Date(`${first}T12:00:00`).getDay() + 6) % 7;
  const start = addDays(first, -offset);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const shift = n => setMonth(addDays(first, n > 0 ? 32 : -1).slice(0, 7));
  return (
    <>
      <div className="cal-head">
        <button className="btn" onClick={() => shift(-1)} aria-label="Mese precedente"><ChevronLeft size={14} /></button>
        <strong>{new Date(`${first}T12:00:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}</strong>
        <button className="btn" onClick={() => shift(1)} aria-label="Mese successivo"><ChevronRight size={14} /></button>
        <button className="btn" onClick={() => setMonth(today.slice(0, 7))}>Oggi</button>
        {!phone && <small>Trascina una task per spostarla, clicca un giorno vuoto per crearne una.</small>}
      </div>
      {phone ? <>
        <div className="calendar mini">
          {['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((d, i) => <b key={i}>{d}</b>)}
          {days.map(d => {
            const tasks = data.tasks.filter(t => t.scadenza === d && open(t));
            const calls = data.calls.some(c => c.data === d);
            return (
              <button key={d} aria-label={fmtDay(d, today)} aria-pressed={d === picked}
                className={`day ${d.slice(0, 7) !== month ? 'out' : ''} ${d === today ? 'now' : ''} ${d === picked ? 'picked' : ''}`}
                onClick={() => setPicked(d)}>
                <span>{Number(d.slice(8))}</span>
                <span className="dots">
                  {tasks.length > 0 && <i className={d < today ? 'red' : 'blue'} />}
                  {calls && <i className="green" />}
                </span>
              </button>
            );
          })}
        </div>
        <Block title={new Date(`${picked}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}>
          {rows(data.tasks.filter(t => t.scadenza === picked))}
          {data.calls.filter(c => c.data === picked).map(c => <CallLine key={c.id} c={c} />)}
          {!data.tasks.some(t => t.scadenza === picked) && !data.calls.some(c => c.data === picked) && <Empty>Giornata libera.</Empty>}
          <button className="btn" onClick={() => add({ date: picked })}><Plus size={14} /> Aggiungi in questo giorno</button>
        </Block>
      </> : <div className="calendar">
        {['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map(d => <b key={d}>{d}</b>)}
        {days.map(d => (
          <div key={d} className={`day ${d.slice(0, 7) !== month ? 'out' : ''} ${d === today ? 'now' : ''}`}
            onClick={e => e.target === e.currentTarget && add({ date: d })}
            {...dropTask(id => patch('task', id, { scadenza: d }))}>
            <span>{Number(d.slice(8))}</span>
            {data.tasks.filter(t => t.scadenza === d).map(t => (
              <button key={t.id} draggable onDragStart={e => e.dataTransfer.setData('task', t.id)} onClick={() => openTask(t.id)}
                title={`${t.title} — ${model.owner.get(t.id)?.nome ?? ''}`}
                className={`event ${t.status === 'Done' ? 'done' : dueTone(d, today) || 'blue'}`}>{t.title}</button>
            ))}
            {data.calls.filter(c => c.data === d).map(c => (
              <a key={c.id} className="event green" href={c.notionUrl} target="_blank" rel="noreferrer" title={c.titolo}>📞 {c.titolo}</a>
            ))}
          </div>
        ))}
      </div>}
    </>
  );
}

// view preferences stay on this device
function useSaved(key, initial) {
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) ?? initial; } catch { return initial; }
  });
  const save = next => {
    setValue(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ }
  };
  return [value, save];
}

const toggle = (list, key) => (list.includes(key) ? list.filter(k => k !== key) : [...list, key]);

function Timeline() {
  const { model, today, go } = useOS();
  const [view, setView] = useSaved('timeline-view', { hidden: [], closed: [], tasks: true, milestones: true });
  const set = fields => setView({ ...view, ...fields });
  const from = addDays(today, -14), span = 104;
  const pos = d => Math.min(100, Math.max(0, (daysBetween(from, d) / span) * 100));
  const items = b => [
    ...(view.milestones ? b.openMilestones : []).filter(m => m.inizio || m.scadenza)
      .map(m => ({ id: m.id, name: m.nome, a: m.inizio ?? m.scadenza, z: m.scadenza ?? m.inizio, kind: 'milestone' })),
    ...(view.tasks ? b.openTasks : []).filter(t => t.scadenza)
      .map(t => ({ id: t.id, name: t.title, a: t.scadenza, z: t.scadenza, kind: 'task' })),
  ].sort((x, y) => x.a.localeCompare(y.a));
  const lanes = model.boards.map(b => ({ b, list: items(b) })).filter(l => l.list.length);
  const shown = lanes.filter(l => !view.hidden.includes(l.b.key));
  const keys = lanes.map(l => l.b.key);
  const allClosed = shown.length > 0 && shown.every(l => view.closed.includes(l.b.key));
  const ticks = [0, 30, 60, 90].map(n => addDays(today, n));
  const count = (list, kind) => list.filter(i => i.kind === kind).length;
  const bar = i => (
    <i key={i.id} className={`${i.kind} ${i.z < today ? 'late' : ''}`} title={`${i.name}: ${fmtDay(i.a, today)} → ${fmtDay(i.z, today)}`}
      style={{ left: `${Math.min(pos(i.a), 98.5)}%`, width: `${Math.max(1.5, pos(i.z) - pos(i.a))}%` }} />
  );

  return (
    <>
      <div className="filters">
        <div className="chips">
          <span>Progetti</span>
          {lanes.map(({ b }) => {
            const on = !view.hidden.includes(b.key);
            return <button key={b.key} className={on ? 'on' : ''} aria-pressed={on} onClick={() => set({ hidden: toggle(view.hidden, b.key) })}>{b.nome}</button>;
          })}
        </div>
        <button className="btn" onClick={() => set({ hidden: [] })}>Tutti</button>
        <button className="btn" onClick={() => set({ hidden: keys })}>Nessuno</button>
        <button className="btn" onClick={() => set({ closed: allClosed ? [] : keys })}>{allClosed ? 'Mostra le voci' : 'Nascondi le voci'}</button>
        <label className="toggle"><input type="checkbox" checked={view.tasks} onChange={e => set({ tasks: e.target.checked })} /> Task</label>
        <label className="toggle"><input type="checkbox" checked={view.milestones} onChange={e => set({ milestones: e.target.checked })} /> Milestone</label>
      </div>

      <div className="timeline">
        <div className="t-row t-head"><span /><div>{ticks.map(d => <small key={d} style={{ left: `${pos(d)}%` }}>{fmtDay(d, today)}</small>)}</div></div>
        {shown.map(({ b, list }) => {
          const closed = view.closed.includes(b.key);
          const summary = [[count(list, 'task'), 'task'], [count(list, 'milestone'), 'milestone']]
            .filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(' · ');
          return (
            <div key={b.key} className="t-group">
              <div className="t-row">
                <span className="t-client">
                  <button aria-expanded={!closed} aria-label={`${closed ? 'Mostra' : 'Nascondi'} le voci di ${b.nome}`}
                    onClick={() => set({ closed: toggle(view.closed, b.key) })}>{closed ? '▸' : '▾'}</button>
                  <button onClick={() => !b.pseudo && go(`cliente/${b.key}`)}>{b.nome}</button>
                  <small>{summary}</small>
                </span>
                <div>{closed && <><u style={{ left: `${pos(today)}%` }} />{list.map(bar)}</>}</div>
              </div>
              {!closed && list.map(i => (
                <div key={i.id} className="t-row">
                  <span title={i.name}>{i.name}</span>
                  <div><u style={{ left: `${pos(today)}%` }} />{bar(i)}</div>
                </div>
              ))}
            </div>
          );
        })}
        {!shown.length && <Empty>{lanes.length ? 'Nessun progetto selezionato.' : 'Nessuna attività con una data.'}</Empty>}
      </div>
    </>
  );
}

function Rollup() {
  const { data, model, today, patch, go, add } = useOS();
  const [client, setClient] = useState(null);
  const [showDone, setShowDone] = useState(true);

  const groups = model.boards.filter(b => b.milestones.length).sort((a, b) => a.nome.localeCompare(b.nome));
  const orphans = data.milestones.filter(m => !m.progettoIds.some(id => model.byId.has(id)));
  if (orphans.length) groups.push({ key: 'none', nome: 'Senza progetto', pseudo: true, milestones: orphans });
  const shown = groups.filter(g => !client || g.key === client);
  const byDate = (a, b) => (a.inizio ?? a.scadenza ?? '9999').localeCompare(b.inizio ?? b.scadenza ?? '9999');

  return (
    <>
      <div className="filters">
        <PillSelect value={client} placeholder="Tutti i clienti" label="Cliente"
          options={groups.map(g => [g.key, g.nome])} onChange={setClient} />
        <label className="toggle"><input type="checkbox" checked={showDone} onChange={e => setShowDone(e.target.checked)} /> Mostra completate</label>
        <button className="btn" onClick={() => add({ kind: 'milestone', progettoId: client && client !== 'none' ? client : undefined })}>
          <Plus size={14} /> Milestone
        </button>
      </div>
      {shown.map(g => {
        const done = g.milestones.filter(m => m.status === 'Done').length;
        const starts = g.milestones.map(m => m.inizio ?? m.scadenza).filter(Boolean).sort();
        const ends = g.milestones.map(m => m.scadenza ?? m.inizio).filter(Boolean).sort();
        const list = g.milestones.filter(m => showDone || m.status !== 'Done').sort(byDate);
        return (
          <section key={g.key} className="block">
            <header>
              <h2><button onClick={() => !g.pseudo && go(`cliente/${g.key}`)}>{g.nome}</button></h2>
              <span className="count">{done} di {g.milestones.length} completate</span>
              <small>{starts.length ? `${fmtDay(starts[0], today)} → ${fmtDay(ends[ends.length - 1], today)}` : 'senza date'}</small>
            </header>
            <div className="progress"><i style={{ width: `${(done / g.milestones.length) * 100}%` }} /></div>
            {list.map(m => {
              const set = fields => patch('milestone', m.id, fields);
              const closed = m.status === 'Done';
              return (
                <div key={m.id} className={`row ${closed ? 'done' : ''}`}>
                  <a className="row-title" href={m.notionUrl} target="_blank" rel="noreferrer">
                    {m.nome}{m.categorie.length > 0 && <em>{m.categorie.join(' · ')}</em>}
                  </a>
                  <div className="row-props">
                    <PillSelect label="Stato milestone" tone={STATUS[m.status]?.tone} value={m.status}
                      options={['Not started', 'In progress', 'Done'].map(k => [k, STATUS[k].label])} onChange={status => set({ status })} />
                    <DateCell label="Inizio" value={m.inizio} onChange={inizio => set({ inizio })} />
                    <span aria-hidden="true">→</span>
                    <DateCell label="Scadenza" value={m.scadenza} tone={dueTone(m.scadenza, today, closed)} onChange={scadenza => set({ scadenza })} />
                  </div>
                </div>
              );
            })}
            {!list.length && <Empty>Tutte le milestone sono completate.</Empty>}
          </section>
        );
      })}
      {!shown.length && <Empty>Nessun roll up per questo filtro.</Empty>}
    </>
  );
}

export function Plan() {
  const [view, setView] = useState('calendario');
  return (
    <>
      <header className="page-head"><h1>Pianificazione</h1></header>
      <Tabs value={view} onChange={setView} tabs={[['calendario', 'Calendario'], ['timeline', 'Timeline 90 giorni'], ['rollup', 'Roll up progetti']]} />
      {view === 'calendario' ? <Calendar /> : view === 'timeline' ? <Timeline /> : <Rollup />}
    </>
  );
}
