import { api } from './api.js';

export const fetchOps = () => api('/api/ops'); // { clienti, tasks, calls, milestones, errors, generatedAt }
export const createItem = (kind, fields) => api('/api/ops', { method: 'POST', body: { kind, fields } });
export const updateItem = (kind, id, fields) => api('/api/ops', { method: 'PATCH', body: { kind, id, fields } });

// ── dates (all as local 'YYYY-MM-DD' strings) ─────────────────────────────────

const pad = n => String(n).padStart(2, '0');

export function todayStr(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const utc = s => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export function daysBetween(from, to) {
  return Math.round((utc(to) - utc(from)) / 86400000);
}

export function addDays(s, n) {
  const d = new Date(utc(s) + n * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

const MESI = ['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];

export function fmtDay(s, today) {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  const sameYear = !today || String(y) === today.slice(0, 4);
  return `${d} ${MESI[m - 1]}${sameYear ? '' : ` '${String(y).slice(2)}`}`;
}

export function relDay(s, today) {
  const n = daysBetween(today, s);
  if (n === 0) return 'oggi';
  if (n === 1) return 'domani';
  if (n === -1) return 'ieri';
  return n > 0 ? `tra ${n} gg` : `${-n} gg fa`;
}

// ── client matching ───────────────────────────────────────────────────────────

const norm = s => (s ?? '')
  .toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]/g, '');

// Task.Cliente is a free select, not a relation: link it to a Progetto only when unambiguous.
function matchProgetto(label, clienti) {
  const n = norm(label);
  if (!n) return null;
  const exact = clienti.filter(c => norm(c.nome) === n);
  if (exact.length === 1) return exact[0].id;
  if (n.length < 3) return null;
  const partial = clienti.filter(c => {
    const cn = norm(c.nome);
    return cn.includes(n) || (cn.length >= 3 && n.includes(cn));
  });
  return partial.length === 1 ? partial[0].id : null;
}

// ── ranking ───────────────────────────────────────────────────────────────────

const PRIO_RANK = { Urgente: 0, Prioritario: 1, Secondario: 2 };
export const isOpen = t => t.status !== 'Done';

function sortOpenTasks(list, today) {
  const key = t => [
    t.scadenza && t.scadenza < today ? 0 : 1,
    PRIO_RANK[t.priorita] ?? 2,
    t.scadenza ?? '9999-99-99',
    t.title,
  ];
  return [...list].sort((a, b) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] < kb[i]) return -1;
      if (ka[i] > kb[i]) return 1;
    }
    return 0;
  });
}

// ── main builder ──────────────────────────────────────────────────────────────

export function buildOps(data, today) {
  const { clienti = [], tasks = [], calls = [], milestones = [] } = data;
  const soon = addDays(today, 7);
  const horizon = addDays(today, 14);

  const boards = new Map();
  const boardFor = (key, base) => {
    if (!boards.has(key)) boards.set(key, { key, ...base, tasks: [], calls: [], milestones: [] });
    return boards.get(key);
  };
  for (const c of clienti) boardFor(c.id, { cliente: c, nome: c.nome, pseudo: false });

  const owner = new Map();
  const attach = (item, field) => {
    const targets = [];
    for (const pid of item.progettoIds ?? []) if (boards.has(pid)) targets.push(boards.get(pid));
    if (!targets.length && field === 'tasks' && item.clienteLabel) {
      const pid = matchProgetto(item.clienteLabel, clienti);
      if (pid) targets.push(boards.get(pid));
      else targets.push(boardFor(`label:${norm(item.clienteLabel)}`, { cliente: null, nome: item.clienteLabel, pseudo: true }));
    }
    for (const b of targets) b[field].push(item);
    if (targets.length) owner.set(item.id, targets[0].nome);
  };

  tasks.forEach(t => attach(t, 'tasks'));
  calls.forEach(c => attach(c, 'calls'));
  milestones.forEach(m => attach(m, 'milestones'));

  const nameOf = item => owner.get(item.id) ?? null;

  for (const b of boards.values()) {
    const open = b.tasks.filter(isOpen);
    b.openTasks = sortOpenTasks(open, today);
    b.doneTasks = b.tasks.filter(t => !isOpen(t)).sort((x, y) => (y.editedAt ?? '').localeCompare(x.editedAt ?? ''));
    b.upcomingCalls = b.calls.filter(c => c.data && c.data >= today).sort((x, y) => x.data.localeCompare(y.data));
    b.lastCall = b.calls.filter(c => c.data && c.data < today).sort((x, y) => y.data.localeCompare(x.data))[0] ?? null;
    b.openMilestones = b.milestones
      .filter(m => m.status !== 'Done')
      .sort((x, y) => (x.inizio ?? x.scadenza ?? '9999').localeCompare(y.inizio ?? y.scadenza ?? '9999'));
    b.doneMilestones = b.milestones.filter(m => m.status === 'Done').length;

    const c = b.cliente;
    b.contactDue = !!(c?.prossimoContatto && c.prossimoContatto <= today && !['Chiuso', 'In pausa'].includes(c.fase));
    b.overdue  = b.openTasks.filter(t => t.scadenza && t.scadenza < today).length;
    b.urgent   = b.openTasks.filter(t => t.priorita === 'Urgente').length;
    b.dueSoon  = b.openTasks.filter(t => t.scadenza && t.scadenza >= today && t.scadenza <= soon).length;
    b.hasWork  = b.openTasks.length > 0 || b.upcomingCalls.length > 0 || b.openMilestones.length > 0;
    b.attention = b.overdue * 3 + b.urgent * 2 + b.dueSoon + (b.contactDue ? 2 : 0);
  }

  const allBoards = [...boards.values()].sort((a, b) =>
    (b.attention - a.attention) || (b.openTasks.length - a.openTasks.length) || a.nome.localeCompare(b.nome));

  const openAll = tasks.filter(isOpen);
  const metrics = {
    aperte:    openAll.length,
    scadute:   openAll.filter(t => t.scadenza && t.scadenza < today).length,
    urgenti:   openAll.filter(t => t.priorita === 'Urgente').length,
    scadenza7: openAll.filter(t => t.scadenza && t.scadenza >= today && t.scadenza <= soon).length,
    call7:     calls.filter(c => c.data && c.data >= today && c.data <= soon).length,
    inCorso:   milestones.filter(m => m.status === 'In progress').length,
    contatti:  allBoards.filter(b => b.contactDue).length,
  };

  const agenda = [];
  for (const t of openAll) {
    if (t.scadenza && t.scadenza <= horizon) {
      agenda.push({ type: 'task', date: t.scadenza, title: t.title, cliente: nameOf(t), url: t.notionUrl,
        overdue: t.scadenza < today, prio: t.priorita });
    }
  }
  for (const c of calls) {
    if (c.data && c.data >= today && c.data <= horizon) {
      agenda.push({ type: 'call', date: c.data, title: c.titolo, cliente: nameOf(c), url: c.notionUrl,
        overdue: false, tipo: c.tipo, ora: c.ora });
    }
  }
  for (const m of milestones) {
    if (m.status !== 'Done' && m.scadenza && m.scadenza <= horizon) {
      agenda.push({ type: 'milestone', date: m.scadenza, title: m.nome, cliente: nameOf(m), url: m.notionUrl,
        overdue: m.scadenza < today });
    }
  }
  for (const b of allBoards) {
    const c = b.cliente;
    if (c?.prossimoContatto && c.prossimoContatto <= horizon && !['Chiuso', 'In pausa'].includes(c.fase)) {
      agenda.push({ type: 'contatto', date: c.prossimoContatto, title: 'Prossimo contatto', cliente: b.nome,
        url: c.notionUrl, overdue: c.prossimoContatto < today });
    }
  }
  agenda.sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type));

  return { boards: allBoards, metrics, agenda };
}
