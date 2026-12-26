// Revenue versus time: everything here is derived from Fatture and the logged hours.

/** MRR per client: this month, or the first month already entered after it */
export function mrrByClient(fatture, now) {
  const map = new Map();
  for (const f of fatture) {
    if (f.tipoVoce !== 'MRR ricorrente' || !f.progettoId || !(f.meseCompetenza >= now)) continue;
    const c = map.get(f.progettoId);
    if (!c || f.meseCompetenza < c.ym) map.set(f.progettoId, { ym: f.meseCompetenza, tot: f.importo });
    else if (f.meseCompetenza === c.ym) c.tot += f.importo;
  }
  return new Map([...map].map(([id, c]) => [id, c.tot]));
}

/** One row per client with hours or revenue in the month 'YYYY-MM' */
export function timeReport(hours, fatture, month) {
  const rows = new Map();
  const row = id => {
    if (!rows.has(id)) rows.set(id, { id, ore: 0, ricavo: 0, days: new Set(), tasks: new Map() });
    return rows.get(id);
  };
  for (const h of hours) {
    const id = h.progettoIds[0];
    if (!id || !(h.ore > 0) || h.data?.slice(0, 7) !== month) continue;
    const r = row(id);
    r.ore += h.ore;
    r.days.add(h.data);
    const task = h.taskIds[0] ?? '';
    r.tasks.set(task, (r.tasks.get(task) ?? 0) + h.ore);
  }
  for (const f of fatture) {
    if (f.progettoId && f.meseCompetenza === month) row(f.progettoId).ricavo += f.importo;
  }
  return [...rows.values()].map(r => ({
    id: r.id, ore: r.ore, ricavo: r.ricavo, giorni: r.days.size,
    media: r.days.size ? r.ore / r.days.size : 0,
    resa: r.ore ? r.ricavo / r.ore : null,
    tasks: [...r.tasks].sort((a, b) => b[1] - a[1]),
  }));
}
