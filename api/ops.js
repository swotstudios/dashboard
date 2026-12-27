// api/ops.js — Vercel Serverless Function: reads and writes the Notion operational databases

import { checkAccess, pageBelongsTo } from './_auth.js';

// Database IDs (not secrets). Override with env vars if the databases ever move.
const DB = {
  calls:   process.env.NOTION_CALLS_DB_ID   || '440f4d7241f38152acbef198b1661f4e',
  roadmap: process.env.NOTION_ROADMAP_DB_ID || '3c0f4d7241f3803bacdef44752aa071d',
  time:    process.env.NOTION_TIME_DB_ID    || '442f4d7241f3818a98b4faf49245ab89',
  scenarios: process.env.NOTION_SCENARIOS_DB_ID || '443f4d7241f38123a8cfe74202020984',
};
// The tasks database holds two data sources (one is an empty leftover), which the
// 2022-06-28 API rejects, so tasks are read straight from their data source.
const TASKS_DATA_SOURCE = process.env.NOTION_TASKS_DS_ID || 'd5be4f92-74e4-43b5-8b2d-498e2a978b71';

const text = rt => (rt ?? []).map(t => t.plain_text).join('');
const day  = d => (d?.start ? d.start.slice(0, 10) : null);
const ids  = rel => (rel ?? []).map(r => r.id);
const names = ms => (ms ?? []).map(o => o.name);

// ── writes ───────────────────────────────────────────────────────────────────

const title  = v => ({ title: [{ text: { content: String(v).slice(0, 2000) } }] });
const rich   = v => ({ rich_text: v ? [{ text: { content: String(v).slice(0, 2000) } }] : [] });
const date   = v => ({ date: v ? { start: v } : null });
const select = v => ({ select: v ? { name: v } : null });
const status = v => ({ status: { name: v } });
const rel    = v => ({ relation: v ? [{ id: v }] : [] });
const number = v => ({ number: Math.min(24, Math.max(0, Number(v) || 0)) });

const check  = v => ({ checkbox: !!v });
// Notion caps each rich text item at 2000 characters, so long JSON is split
const long   = v => ({ rich_text: (String(v).match(/[\s\S]{1,2000}/g) ?? []).slice(0, 100).map(content => ({ text: { content } })) });

// Only these fields can ever be written: request key -> [Notion property, encoder]
const FIELDS = {
  task: {
    title: ['Task', title], status: ['Status', status], priorita: ['Priorità', status],
    scadenza: ['Scadenza', date], note: ['Note', rich], progettoId: ['Progetti', rel],
  },
  call: { titolo: ['Titolo', title], tipo: ['Tipo', select], data: ['Data', date], progettoId: ['Cliente', rel] },
  milestone: {
    nome: ['Milestone', title], status: ['Status', status], inizio: ['Inizio', date],
    scadenza: ['Scadenza', date], progettoId: ['Progetti', rel],
  },
  time: {
    titolo: ['Voce', title], data: ['Data', date], ore: ['Ore', number], nota: ['Nota', rich],
    progettoId: ['Cliente', rel], taskId: ['Task', rel],
  },
  scenario: { nome: ['Nome', title], dati: ['Dati', long], archiviato: ['Archiviato', check] },
  client: {
    prossimoContatto: ['Prossimo contatto', date], ultimoFollowUp: ['Ultimo Follow Up', date],
    note: ['Note', rich], umore: ['Umore Cliente', select], fase: ['Fase', select],
  },
};
const REQUIRED = { task: 'title', call: 'titolo', milestone: 'nome', time: 'titolo', scenario: 'nome' };

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || '{}');
}

async function write(req, res, { token, headers, progetti }) {
  try {
    const { kind, id, fields = {} } = await readBody(req);
    const spec = FIELDS[kind];
    if (!spec) return res.status(400).json({ error: 'Tipo non valido' });

    const properties = {};
    for (const [key, value] of Object.entries(fields)) {
      if (spec[key]) properties[spec[key][0]] = spec[key][1](value);
    }
    if (!Object.keys(properties).length) return res.status(400).json({ error: 'Niente da salvare' });

    const parents = { task: TASKS_DATA_SOURCE, call: DB.calls, milestone: DB.roadmap, client: progetti, time: DB.time, scenario: DB.scenarios };
    const h = { ...headers, 'Notion-Version': '2025-09-03' };
    let r;
    if (req.method === 'PATCH') {
      if (!(await pageBelongsTo(id, parents[kind], token))) return res.status(403).json({ error: 'Pagina non consentita' });
      r = await fetch(`https://api.notion.com/v1/pages/${id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ properties }) });
    } else {
      if (!REQUIRED[kind] || !String(fields[REQUIRED[kind]] ?? '').trim()) return res.status(400).json({ error: 'Titolo obbligatorio' });
      // calls and roadmap are addressed by database id, tasks by data source id
      const parent = kind === 'task' ? { data_source_id: parents[kind] } : { database_id: parents[kind] };
      const version = kind === 'task' ? '2025-09-03' : '2022-06-28';
      r = await fetch('https://api.notion.com/v1/pages', {
        method: 'POST', headers: { ...headers, 'Notion-Version': version }, body: JSON.stringify({ parent, properties }),
      });
    }
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: data.message });
    return res.status(200).json({ ok: true, id: data.id, url: data.url });
  } catch (e) {
    return res.status(500).json({ error: String(e.message ?? e) });
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed' });
  if (!checkAccess(req, res)) return;

  const NOTION_TOKEN   = process.env.NOTION_TOKEN;
  const PROGETTI_DB_ID = process.env.NOTION_DATABASE_ID;
  if (!NOTION_TOKEN || !PROGETTI_DB_ID) {
    return res.status(500).json({ error: 'Missing env vars' });
  }

  const headers = {
    'Authorization': `Bearer ${NOTION_TOKEN}`,
    'Notion-Version': '2022-06-28',
    'Content-Type': 'application/json',
  };

  if (req.method !== 'GET') return write(req, res, { token: NOTION_TOKEN, headers, progetti: PROGETTI_DB_ID });

  async function queryAll(path, version = '2022-06-28') {
    const results = [];
    let cursor;
    do {
      const body = { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) };
      let data;
      for (let attempt = 0; ; attempt++) {
        const r = await fetch(`https://api.notion.com/v1/${path}/query`, {
          method: 'POST', headers: { ...headers, 'Notion-Version': version }, body: JSON.stringify(body),
        });
        if (r.status === 429 && attempt < 3) {
          const wait = Number(r.headers.get('retry-after') || 1);
          await new Promise(ok => setTimeout(ok, wait * 1000));
          continue;
        }
        data = await r.json();
        if (!r.ok) throw new Error(data.message || `Notion ${r.status}`);
        break;
      }
      results.push(...data.results);
      cursor = data.has_more ? data.next_cursor : undefined;
    } while (cursor);
    return results;
  }

  const sources = {
    clienti:    () => queryAll(`databases/${PROGETTI_DB_ID}`),
    tasks:      () => queryAll(`data_sources/${TASKS_DATA_SOURCE}`, '2025-09-03'),
    calls:      () => queryAll(`databases/${DB.calls}`),
    milestones: () => queryAll(`databases/${DB.roadmap}`),
    hours:      () => queryAll(`databases/${DB.time}`),
    scenarios:  () => queryAll(`databases/${DB.scenarios}`),
  };

  const keys = Object.keys(sources);
  const settled = await Promise.allSettled(keys.map(k => sources[k]()));

  const raw = {};
  const errors = {};
  settled.forEach((s, i) => {
    if (s.status === 'fulfilled') raw[keys[i]] = s.value;
    else { raw[keys[i]] = []; errors[keys[i]] = String(s.reason?.message ?? s.reason); }
  });

  const clienti = raw.clienti.map(page => {
    const p = page.properties;
    return {
      id:               page.id,
      nome:             text(p.Cliente?.title) || '—',
      fase:             p.Fase?.select?.name ?? null,
      statoLavori:      names(p['Stato Lavori']?.multi_select),
      servizi:          names(p.Servizio?.multi_select),
      umore:            p['Umore Cliente']?.select?.name ?? null,
      tipo:             p.Select?.select?.name ?? null,
      prossimoContatto: day(p['Prossimo contatto']?.date),
      ultimoFollowUp:   day(p['Ultimo Follow Up']?.date),
      dataConsegna:     day(p['Data Consegna']?.date),
      scadenzaContratto: day(p['Scadenza contratto']?.date),
      note:             text(p.Note?.rich_text),
      notionUrl:        page.url,
    };
  });

  const tasks = raw.tasks.map(page => {
    const p = page.properties;
    return {
      id:           page.id,
      title:        text(p.Task?.title) || '(senza titolo)',
      status:       p.Status?.status?.name ?? 'Not started',
      priorita:     p['Priorità']?.status?.name ?? 'Secondario',
      scadenza:     day(p.Scadenza?.date),
      clienteLabel: p.Cliente?.select?.name ?? null,
      progettoIds:  ids(p.Progetti?.relation),
      note:         text(p.Note?.rich_text),
      delega:       (p.Assegnato?.multi_select ?? []).length > 0,
      isSubtask:    (p['Parent task']?.relation ?? []).length > 0,
      blockedBy:    (p['Blocked by']?.relation ?? []).length,
      editedAt:     page.last_edited_time,
      notionUrl:    page.url,
    };
  });

  const calls = raw.calls.map(page => {
    const p = page.properties;
    const start = p.Data?.date?.start ?? null;
    return {
      id:          page.id,
      titolo:      text(p.Titolo?.title) || '(senza titolo)',
      tipo:        p.Tipo?.select?.name ?? null,
      data:        start ? start.slice(0, 10) : null,
      ora:         start && start.length > 10 ? start.slice(11, 16) : null,
      progettoIds: ids(p.Cliente?.relation),
      notionUrl:   page.url,
    };
  });

  const milestones = raw.milestones.map(page => {
    const p = page.properties;
    return {
      id:          page.id,
      nome:        text(p.Milestone?.title) || '(senza titolo)',
      inizio:      day(p.Inizio?.date),
      scadenza:    day(p.Scadenza?.date),
      categorie:   names(p['Categoria di servizio']?.multi_select),
      status:      p.Status?.status?.name ?? 'Not started',
      progettoIds: ids(p.Progetti?.relation),
      notionUrl:   page.url,
    };
  });

  const hours = raw.hours.map(page => {
    const p = page.properties;
    return {
      id:          page.id,
      data:        day(p.Data?.date),
      ore:         p.Ore?.number ?? 0,
      nota:        text(p.Nota?.rich_text),
      progettoIds: ids(p.Cliente?.relation),
      taskIds:     ids(p.Task?.relation),
      notionUrl:   page.url,
    };
  });

  const scenarios = raw.scenarios
    .filter(page => !page.properties.Archiviato?.checkbox)
    .map(page => ({ id: page.id, nome: text(page.properties.Nome?.title) || 'Scenario', dati: text(page.properties.Dati?.rich_text) }));

  return res.status(200).json({
    scenarios, hours, clienti, tasks, calls, milestones, errors,
    generatedAt: new Date().toISOString(),
  });
}
