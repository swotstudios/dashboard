// api/ops.js — Vercel Serverless Function (read-only): tasks, calls, roadmap per client

// Database IDs (not secrets). Override with env vars if the databases ever move.
const DB = {
  calls:   process.env.NOTION_CALLS_DB_ID   || '440f4d7241f38152acbef198b1661f4e',
  roadmap: process.env.NOTION_ROADMAP_DB_ID || '3c0f4d7241f3803bacdef44752aa071d',
};
// The tasks database holds two data sources (one is an empty leftover), which the
// 2022-06-28 API rejects, so tasks are read straight from their data source.
const TASKS_DATA_SOURCE = process.env.NOTION_TASKS_DS_ID || 'd5be4f92-74e4-43b5-8b2d-498e2a978b71';

const text = rt => (rt ?? []).map(t => t.plain_text).join('');
const day  = d => (d?.start ? d.start.slice(0, 10) : null);
const ids  = rel => (rel ?? []).map(r => r.id);
const names = ms => (ms ?? []).map(o => o.name);

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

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

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    clienti, tasks, calls, milestones, errors,
    generatedAt: new Date().toISOString(),
  });
}
