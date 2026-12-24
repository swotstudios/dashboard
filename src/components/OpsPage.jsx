import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ExternalLink, Phone, CheckSquare, Flag, UserRound } from 'lucide-react';
import MetricCard from './MetricCard.jsx';
import { fetchOps, buildOps, todayStr, fmtDay, relDay, daysBetween } from '../lib/ops.js';

const TASK_STATUS = {
  'Not started':       { label: 'da iniziare',    color: '#6b6b6b' },
  'In progress':       { label: 'in corso',       color: '#5b9cf6' },
  'In attesa cliente': { label: 'attesa cliente', color: '#f0c94a' },
  'Done':              { label: 'fatta',          color: '#c8f04a' },
};
const PRIO_COLOR  = { Urgente: '#e05252', Prioritario: '#f0924a', Secondario: '#3a3a3a' };
const FASE_COLOR  = { Attivo: '#c8f04a', Lead: '#f0c94a', 'Preventivo inviato': '#f0924a', 'In pausa': '#6b6b6b', Chiuso: '#555555' };
const MS_COLOR    = { 'Not started': '#6b6b6b', 'In progress': '#5b9cf6', Done: '#c8f04a' };
const CALL_COLOR  = { Call: '#5b9cf6', Riunione: '#c8f04a', Messaggio: '#6b6b6b', Interna: '#9b9b9b' };
const SOURCE_NAME = { clienti: 'Progetti', tasks: 'Task', calls: 'Call', milestones: 'Roadmap' };
const UMORE_EMOJI = (u) => (u ? u.split(' ')[0] : '');

const mono = { fontFamily: 'var(--mono)' };

const pill = (active, color = '#c8f04a', bg = 'rgba(200,240,74,0.08)') => ({
  fontSize: '11px', ...mono,
  padding: '3px 11px', borderRadius: '20px',
  border: `0.5px solid ${active ? color : 'rgba(255,255,255,0.13)'}`,
  color: active ? color : '#6b6b6b',
  background: active ? bg : 'transparent',
  cursor: 'pointer', transition: 'all .12s', whiteSpace: 'nowrap',
});

function Chip({ color = '#6b6b6b', children, title }) {
  return (
    <span title={title} style={{
      ...mono, fontSize: '10px', letterSpacing: '.02em', whiteSpace: 'nowrap',
      padding: '1px 7px', borderRadius: '4px',
      color, border: `0.5px solid ${color}55`, background: `${color}14`,
    }}>{children}</span>
  );
}

function Link({ href }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" style={{ color: '#444', display: 'flex', lineHeight: 1, flexShrink: 0 }}>
      <ExternalLink size={10} />
    </a>
  );
}

function Section({ icon, title, count, children }) {
  return (
    <div style={{ marginTop: '14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
        {icon}
        <span style={{ ...mono, fontSize: '10px', color: '#555', letterSpacing: '.1em', textTransform: 'uppercase' }}>{title}</span>
        {count != null && <span style={{ ...mono, fontSize: '10px', color: '#444' }}>{count}</span>}
      </div>
      {children}
    </div>
  );
}

const Empty = () => <p style={{ ...mono, fontSize: '11px', color: '#383838' }}>—</p>;

// ── rows ──────────────────────────────────────────────────────────────────────

function DueChip({ date, today }) {
  const n = daysBetween(today, date);
  const color = n < 0 ? '#e05252' : n <= 7 ? '#f0924a' : '#6b6b6b';
  return <Chip color={color}>{fmtDay(date, today)}{n < 0 ? ` · ${-n} gg` : ''}</Chip>;
}

function TaskRow({ t, today }) {
  const st = TASK_STATUS[t.status] ?? TASK_STATUS['Not started'];
  const done = t.status === 'Done';
  return (
    <div style={{ display: 'flex', gap: '8px', padding: '5px 0', borderBottom: '0.5px solid rgba(255,255,255,0.04)' }}>
      <span title={t.priorita} style={{
        width: '6px', height: '6px', borderRadius: '50%', flexShrink: 0, marginTop: '6px',
        background: done ? '#2e2e2e' : PRIO_COLOR[t.priorita] ?? '#3a3a3a',
      }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{
            fontSize: '12.5px', color: done ? '#555' : 'var(--text)',
            textDecoration: done ? 'line-through' : 'none', overflowWrap: 'anywhere',
          }}>{t.title}</span>
          <Link href={t.notionUrl} />
        </div>
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '3px' }}>
          {t.status !== 'Not started' && !done && <Chip color={st.color}>{st.label}</Chip>}
          {t.scadenza && !done && <DueChip date={t.scadenza} today={today} />}
          {t.priorita === 'Urgente' && !done && <Chip color={PRIO_COLOR.Urgente}>urgente</Chip>}
          {t.blockedBy > 0 && !done && <Chip color="#f0c94a">bloccata</Chip>}
          {t.delega && <Chip color="#9b9b9b">delega</Chip>}
        </div>
      </div>
    </div>
  );
}

function CallRow({ c, today }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', padding: '4px 0', borderBottom: '0.5px solid rgba(255,255,255,0.04)' }}>
      <Chip color={CALL_COLOR[c.tipo] ?? '#6b6b6b'}>{(c.tipo ?? 'call').toLowerCase()}</Chip>
      <span style={{ fontSize: '12.5px', flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{c.titolo}</span>
      <Link href={c.notionUrl} />
      <span style={{ ...mono, fontSize: '10px', color: '#6b6b6b', whiteSpace: 'nowrap' }}>
        {fmtDay(c.data, today)}{c.ora ? ` ${c.ora}` : ''} · {relDay(c.data, today)}
      </span>
    </div>
  );
}

function MilestoneRow({ m, range, today }) {
  const color = MS_COLOR[m.status] ?? '#6b6b6b';
  const a = m.inizio ?? m.scadenza;
  const b = m.scadenza ?? m.inizio;
  const pos = d => (daysBetween(range.lo, d) / range.span) * 100;
  const left = a ? pos(a) : 0;
  const width = a ? Math.max(1.5, pos(b) - left) : 0;
  const late = m.scadenza && m.scadenza < today && m.status !== 'Done';
  return (
    <div style={{ padding: '5px 0', borderBottom: '0.5px solid rgba(255,255,255,0.04)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: color, flexShrink: 0, alignSelf: 'center' }} />
        <span style={{ fontSize: '12.5px', flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{m.nome}</span>
        <Link href={m.notionUrl} />
        <span style={{ ...mono, fontSize: '10px', color: late ? '#e05252' : '#6b6b6b', whiteSpace: 'nowrap' }}>
          {a ? (m.inizio && m.scadenza && m.inizio !== m.scadenza
            ? `${fmtDay(m.inizio, today)} → ${fmtDay(m.scadenza, today)}`
            : fmtDay(b, today)) : 'senza date'}
        </span>
      </div>
      <div style={{ position: 'relative', height: '4px', marginTop: '5px', background: 'rgba(255,255,255,0.04)', borderRadius: '2px' }}>
        {a && <div style={{ position: 'absolute', left: `${left}%`, width: `${width}%`, top: 0, bottom: 0, background: `${color}aa`, borderRadius: '2px' }} />}
        <div style={{ position: 'absolute', left: `${pos(today)}%`, top: '-2px', bottom: '-2px', width: '1px', background: '#e8e6e0', opacity: 0.55 }} />
      </div>
    </div>
  );
}

// ── client card ───────────────────────────────────────────────────────────────

const LIMIT = { tasks: 5, calls: 3, milestones: 4 };

function BoardCard({ b, today, showDone }) {
  const [expanded, setExpanded] = useState(false);
  const c = b.cliente;

  const shownTasks = expanded ? b.openTasks : b.openTasks.slice(0, LIMIT.tasks);
  const shownDone  = showDone ? b.doneTasks.slice(0, expanded ? 10 : 3) : [];
  const shownCalls = expanded ? b.upcomingCalls : b.upcomingCalls.slice(0, LIMIT.calls);
  const shownMs    = expanded ? b.openMilestones : b.openMilestones.slice(0, LIMIT.milestones);
  const hidden = (b.openTasks.length - shownTasks.length) + (b.upcomingCalls.length - shownCalls.length) + (b.openMilestones.length - shownMs.length);

  const range = useMemo(() => {
    const ds = b.openMilestones.flatMap(m => [m.inizio, m.scadenza]).filter(Boolean).concat(today).sort();
    const lo = ds[0], hi = ds[ds.length - 1];
    return { lo, span: Math.max(1, daysBetween(lo, hi)) };
  }, [b.openMilestones, today]);

  return (
    <div style={{
      background: 'var(--surface)', border: `0.5px solid ${b.attention >= 3 ? 'rgba(224,82,82,0.45)' : 'var(--border)'}`,
      borderRadius: 'var(--radius-lg)', padding: '1rem 1.15rem', minWidth: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 500, fontSize: '14px', overflowWrap: 'anywhere' }}>{b.nome}</span>
        <Link href={c?.notionUrl} />
        {c?.fase && <Chip color={FASE_COLOR[c.fase] ?? '#6b6b6b'}>{c.fase.toLowerCase()}</Chip>}
        {c?.umore && <span title={c.umore} style={{ fontSize: '13px' }}>{UMORE_EMOJI(c.umore)}</span>}
        {b.pseudo && <span style={{ ...mono, fontSize: '10px', color: '#555' }}>senza progetto collegato</span>}
      </div>

      {c && (c.servizi.length > 0 || c.prossimoContatto || c.ultimoFollowUp || c.scadenzaContratto) && (
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '6px', ...mono, fontSize: '10px', color: '#555' }}>
          {c.servizi.length > 0 && <span>{c.servizi.join(' · ')}</span>}
          {c.prossimoContatto && (
            <span style={{ color: b.contactDue ? '#e05252' : '#555' }}>
              contatto {fmtDay(c.prossimoContatto, today)}{b.contactDue ? ' · da fare' : ''}
            </span>
          )}
          {c.ultimoFollowUp && <span>follow-up {relDay(c.ultimoFollowUp, today)}</span>}
          {c.scadenzaContratto && <span>contratto → {fmtDay(c.scadenzaContratto, today)}</span>}
        </div>
      )}

      <Section icon={<CheckSquare size={11} color="#555" />} title="task" count={b.openTasks.length}>
        {shownTasks.length ? shownTasks.map(t => <TaskRow key={t.id} t={t} today={today} />) : (shownDone.length ? null : <Empty />)}
        {shownDone.length > 0 && (
          <p style={{ ...mono, fontSize: '10px', color: '#444', margin: '8px 0 2px' }}>completate · {b.doneTasks.length}</p>
        )}
        {shownDone.map(t => <TaskRow key={t.id} t={t} today={today} />)}
      </Section>

      <Section icon={<Phone size={11} color="#555" />} title="call" count={b.upcomingCalls.length || null}>
        {shownCalls.map(cl => <CallRow key={cl.id} c={cl} today={today} />)}
        {b.lastCall && (
          <p style={{ ...mono, fontSize: '10px', color: '#555', marginTop: shownCalls.length ? '6px' : 0 }}>
            ultima: {(b.lastCall.tipo ?? 'call').toLowerCase()} {fmtDay(b.lastCall.data, today)} · {relDay(b.lastCall.data, today)}
          </p>
        )}
        {!shownCalls.length && !b.lastCall && <Empty />}
      </Section>

      <Section icon={<Flag size={11} color="#555" />} title="roadmap"
        count={b.openMilestones.length ? `${b.openMilestones.length}${b.doneMilestones ? ` · ${b.doneMilestones} fatte` : ''}` : null}>
        {shownMs.length ? shownMs.map(m => <MilestoneRow key={m.id} m={m} range={range} today={today} />) : <Empty />}
      </Section>

      {(hidden > 0 || expanded) && (
        <button onClick={() => setExpanded(e => !e)} style={{ ...mono, fontSize: '10px', color: '#6b6b6b', marginTop: '10px' }}>
          {expanded ? 'mostra meno' : `+${hidden} altre voci`}
        </button>
      )}
    </div>
  );
}

// ── agenda ────────────────────────────────────────────────────────────────────

const AGENDA_ICON = {
  task:      <CheckSquare size={12} color="#6b6b6b" />,
  call:      <Phone size={12} color="#5b9cf6" />,
  milestone: <Flag size={12} color="#f0924a" />,
  contatto:  <UserRound size={12} color="#c8f04a" />,
};

function Agenda({ items, today }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 8);
  return (
    <div style={{ background: 'var(--surface)', border: '0.5px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '1rem 1.25rem', marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '8px' }}>
        <p style={{ ...mono, fontSize: '11px', color: 'var(--muted)', letterSpacing: '.06em', textTransform: 'uppercase' }}>
          da fare · scaduti e prossimi 14 giorni
        </p>
        <span style={{ ...mono, fontSize: '10px', color: '#444' }}>{items.length}</span>
      </div>
      {items.length === 0 && <p style={{ ...mono, fontSize: '12px', color: '#555' }}>niente in scadenza</p>}
      {shown.map((it, i) => (
        <div key={i} className="agenda-row" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '5px 0', borderBottom: '0.5px solid rgba(255,255,255,0.04)' }}>
          <span className="agenda-date" style={{ ...mono, fontSize: '10px', width: '134px', flexShrink: 0, whiteSpace: 'nowrap', color: it.overdue ? '#e05252' : '#6b6b6b' }}>
            {fmtDay(it.date, today)} · {relDay(it.date, today)}
          </span>
          {AGENDA_ICON[it.type]}
          <span style={{ fontSize: '12.5px', flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
            {it.title}
            {it.cliente && <span style={{ color: '#555' }}> · {it.cliente}</span>}
            {it.ora && <span style={{ color: '#555' }}> · {it.ora}</span>}
          </span>
          {it.prio === 'Urgente' && <Chip color={PRIO_COLOR.Urgente}>urgente</Chip>}
          <Link href={it.url} />
        </div>
      ))}
      {items.length > 8 && (
        <button onClick={() => setAll(a => !a)} style={{ ...mono, fontSize: '10px', color: '#6b6b6b', marginTop: '8px' }}>
          {all ? 'mostra meno' : `mostra tutti (${items.length})`}
        </button>
      )}
    </div>
  );
}

// ── page ──────────────────────────────────────────────────────────────────────

export default function OpsPage({ active }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);

  const [query, setQuery]       = useState('');
  const [showAll, setShowAll]   = useState(false);
  const [showDone, setShowDone] = useState(false);

  const today = useMemo(() => todayStr(), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchOps());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (active && !data && !loading && !error) load(); }, [active, data, loading, error, load]);

  const model = useMemo(() => (data ? buildOps(data, today) : null), [data, today]);

  const visible = useMemo(() => {
    if (!model) return [];
    const q = query.trim().toLowerCase();
    return model.boards.filter(b =>
      (showAll || b.hasWork || b.cliente?.fase === 'Attivo') &&
      (!q || b.nome.toLowerCase().includes(q)));
  }, [model, query, showAll]);

  const failed = data ? Object.keys(data.errors ?? {}) : [];

  return (
    <div style={{ display: active ? 'block' : 'none' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap',
        background: 'var(--surface)', border: '0.5px solid var(--border)',
        borderRadius: 'var(--radius-lg)', padding: '10px 16px', marginBottom: '1.25rem',
      }}>
        <input
          value={query} onChange={e => setQuery(e.target.value)} placeholder="cerca cliente…"
          style={{
            ...mono, fontSize: '12px', color: 'var(--text)', background: 'rgba(255,255,255,0.05)',
            border: '0.5px solid rgba(255,255,255,0.12)', borderRadius: '6px', padding: '4px 10px', outline: 'none', width: '170px',
          }}
        />
        <button onClick={() => setShowAll(v => !v)} style={pill(showAll, '#5b9cf6', 'rgba(91,156,246,0.08)')}>
          {showAll ? 'tutti i clienti' : 'solo con lavoro aperto'}
        </button>
        <button onClick={() => setShowDone(v => !v)} style={pill(showDone, '#f0924a', 'rgba(240,146,74,0.08)')}>
          task completate
        </button>
        <span style={{ flex: 1 }} />
        {data && <span style={{ ...mono, fontSize: '10px', color: '#444' }}>
          {new Date(data.generatedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
        </span>}
        <button onClick={load} disabled={loading} style={{
          display: 'flex', alignItems: 'center', gap: '6px', ...mono, fontSize: '11px', color: '#6b6b6b',
          padding: '4px 12px', border: '0.5px solid rgba(255,255,255,0.13)', borderRadius: 'var(--radius)',
          opacity: loading ? 0.4 : 1,
        }}>
          <RefreshCw size={12} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
          aggiorna
        </button>
      </div>

      {error && (
        <div style={{ background: 'rgba(224,82,82,0.1)', border: '0.5px solid var(--red)', borderRadius: 'var(--radius)', padding: '.75rem 1rem', color: 'var(--red)', ...mono, fontSize: '12px', marginBottom: '1.25rem' }}>
          {error}
        </div>
      )}

      {failed.length > 0 && (
        <div style={{ background: 'rgba(240,146,74,0.08)', border: '0.5px solid #f0924a', borderRadius: 'var(--radius)', padding: '.75rem 1rem', color: '#f0924a', ...mono, fontSize: '12px', marginBottom: '1.25rem' }}>
          Impossibile leggere: {failed.map(k => SOURCE_NAME[k] ?? k).join(', ')}. Collega l'integrazione al database in Notion (⋯ → Connessioni).
          <br /><span style={{ color: '#6b6b6b' }}>{failed.map(k => `${SOURCE_NAME[k] ?? k}: ${data.errors[k]}`).join(' · ')}</span>
        </div>
      )}

      {!model && !error && (
        <p style={{ ...mono, fontSize: '12px', color: 'var(--muted)', textAlign: 'center', padding: '3rem' }}>caricamento da notion…</p>
      )}

      {model && (
        <>
          <div className="metrics-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '1.25rem' }}>
            <MetricCard label="Task aperte" value={model.metrics.aperte} sub="non completate" />
            <MetricCard label="Scadute" value={model.metrics.scadute} sub="oltre la scadenza" danger={model.metrics.scadute > 0} />
            <MetricCard label="Urgenti" value={model.metrics.urgenti} sub="priorità urgente" />
            <MetricCard label="In scadenza" value={model.metrics.scadenza7} sub="entro 7 giorni" />
            <MetricCard label="Call" value={model.metrics.call7} sub="prossimi 7 giorni" />
            <MetricCard label="Milestone in corso" value={model.metrics.inCorso}
              sub={`${model.metrics.contatti} ${model.metrics.contatti === 1 ? 'contatto' : 'contatti'} da fare`} />
          </div>

          <Agenda items={model.agenda} today={today} />

          <p style={{ ...mono, fontSize: '11px', color: 'var(--muted)', letterSpacing: '.06em', textTransform: 'uppercase', marginBottom: '10px' }}>
            clienti · {visible.length}
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', gap: '10px', alignItems: 'start' }}>
            {visible.map(b => <BoardCard key={b.key} b={b} today={today} showDone={showDone} />)}
          </div>
          {visible.length === 0 && (
            <p style={{ ...mono, fontSize: '12px', color: 'var(--muted)', textAlign: 'center', padding: '3rem' }}>nessun cliente per i filtri selezionati</p>
          )}
        </>
      )}

      <p style={{ marginTop: '1.5rem', textAlign: 'center', fontSize: '10px', ...mono, color: 'rgba(255,255,255,0.12)' }}>
        swotstudios · fonte: notion / task · call · roadmap
      </p>
    </div>
  );
}
