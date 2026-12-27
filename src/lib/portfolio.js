// Portfolio simulator: pure calculations. A scenario is a self-contained copy of clients and settings.

export const YEAR = 2027;
export const STATI = ['Confermato', 'Incerto', 'Potenziale'];
export const CARICHI = ['Basso', 'Medio', 'Alto'];

const SEED = [
  // nome, fee, stato, ore/mese, automazione %
  ['ICL Growing Solutions', 1400, 'Confermato', 10, 35],
  ['Veneta Cucine', 1400, 'Confermato'],
  ['GAS Jeans', 1500, 'Confermato'],
  ['YouPower', 700, 'Potenziale', 4],
  ['OneLuxCab', 300, 'Incerto', 2],
  ['Adv SolPower', 300, 'Incerto', 4],
  ['Il Giardino di De Pra', 500, 'Incerto', 6],
  ['Beauty Star', 1200, 'Potenziale'],
  ['Design mobili', 800, 'Potenziale'],
  ["Caddy's", 1000, 'Potenziale'],
];

export const uid = () => Math.random().toString(36).slice(2, 10);

export const newClient = (nome = '', fee = null, stato = 'Potenziale', ore = null, auto = null) =>
  ({ id: uid(), on: stato !== 'Potenziale', nome, stato, fee, da: 1, mesi: null, ore, auto, carico: null });

export const defaultScenario = () => ({
  clients: SEED.map(row => newClient(...row)),
  settings: { target: 85000, soglia: 100000, tasse: 34, oreSettimana: 20, costi: null, extra: null, altreOre: null },
});

/** Billable months: what was typed, never more than the months left after the start month */
export const months = c => Math.max(0, Math.min(c.mesi ?? 12, 13 - (c.da ?? 1)));

const has = v => v !== null && v !== undefined && v !== '';

export function clientRow(c) {
  const fee = Number(c.fee) || 0;
  const ore = has(c.ore) ? Number(c.ore) : null;
  const auto = Math.max(0, Math.min(100, Number(c.auto) || 0));
  const dopo = ore === null ? null : ore * (1 - auto / 100);
  return {
    mesi: months(c), annuo: fee * months(c), ore, dopo,
    recuperabili: ore === null ? null : ore - dopo,
    resa: ore > 0 ? fee / ore : null,
    resaDopo: dopo > 0 ? fee / dopo : null,
  };
}

export function totals({ clients, settings }) {
  const rows = clients.filter(c => c.on).map(c => ({ c, ...clientRow(c) }));
  const sum = (list, f) => list.reduce((s, r) => s + f(r), 0);
  const ricorrente = sum(rows, r => r.annuo);
  const annuo = ricorrente + (Number(settings.extra) || 0);
  const netto = annuo * (1 - (Number(settings.tasse) || 0) / 100) - (Number(settings.costi) || 0) * 12;
  // hours and hourly value only use clients whose hours are known: missing is not zero
  const known = rows.filter(r => r.ore !== null && r.mesi > 0);
  const ore = sum(known, r => r.ore * r.mesi);
  const oreDopo = sum(known, r => r.dopo * r.mesi);
  const ricavoNoto = sum(known, r => r.annuo);
  const altre = Number(settings.altreOre) || 0;
  return {
    mensile: sum(rows, r => Number(r.c.fee) || 0),
    annuo, netto, nettoMese: netto / 12,
    margine: (Number(settings.target) || 0) - annuo,
    oreMese: ore / 12, oreMeseDopo: oreDopo / 12,
    oreSettimana: ore / 52 + altre, oreSettimanaDopo: oreDopo / 52 + altre,
    recuperabili: (ore - oreDopo) / 12,
    resa: ore > 0 ? ricavoNoto / ore : null,
    resaDopo: oreDopo > 0 ? ricavoNoto / oreDopo : null,
    mancanti: rows.filter(r => r.ore === null && r.mesi > 0).map(r => r.c.nome || 'senza nome'),
    scelti: rows.length,
  };
}

export function parseScenario(text) {
  try {
    const s = JSON.parse(text);
    if (!Array.isArray(s.clients)) return null;
    return { ...s, settings: { ...defaultScenario().settings, ...s.settings } };
  } catch { return null; }
}
