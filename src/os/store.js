import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchOps, createItem, updateItem, buildOps, todayStr } from '../lib/ops.js';
import { fetchData } from '../lib/notion.js';
import { mrrByClient } from '../lib/time.js';

const LISTS = { task: 'tasks', call: 'calls', milestone: 'milestones', client: 'clienti', time: 'hours', scenario: 'scenarios' };

export function useStore() {
  const [data, setData]       = useState(null);
  const [error, setError]     = useState(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast]     = useState(null);
  const [today, setToday]     = useState(todayStr);
  const timer = useRef();
  const latest = useRef(data);
  latest.current = data;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setToday(todayStr());
    try {
      // revenue only enriches the view: if it fails, the rest still loads
      const [ops, revenue] = await Promise.all([fetchOps(), fetchData().catch(() => ({ fatture: [] }))]);
      setData({ ...ops, hours: ops.hours ?? [], scenarios: ops.scenarios ?? [], fatture: revenue.fatture });
    }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // pick up changes made directly in Notion when coming back to the tab
  useEffect(() => {
    let last = Date.now();
    const onShow = () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 60000) { last = Date.now(); load(); }
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [load]);

  const notify = (text, extra = {}) => {
    clearTimeout(timer.current);
    setToast({ text, ...extra });
    timer.current = setTimeout(() => setToast(null), extra.bad ? 8000 : 4500);
  };

  const local = (kind, id, fields) => setData(d => ({
    ...d, [LISTS[kind]]: d[LISTS[kind]].map(x => (x.id === id ? { ...x, ...fields } : x)),
  }));

  // show the change at once, roll it back if Notion refuses
  const patch = async (kind, id, fields, { undoable = true } = {}) => {
    const before = latest.current[LISTS[kind]].find(x => x.id === id);
    const previous = Object.fromEntries(Object.keys(fields).map(k => [k, before[k] ?? null]));
    const mapped = fields.progettoId !== undefined
      ? { ...fields, progettoIds: fields.progettoId ? [fields.progettoId] : [] } : fields;
    local(kind, id, { ...mapped, editedAt: new Date().toISOString() });
    try {
      await updateItem(kind, id, fields);
      const undo = undoable && !('progettoId' in fields)
        ? () => { setToast(null); patch(kind, id, previous, { undoable: false }); } : null;
      notify('Salvato su Notion', { undo });
    } catch (e) {
      local(kind, id, { ...before });
      notify(`Non salvato: ${e.message}`, { bad: true });
    }
  };

  const create = async (kind, fields) => {
    try {
      await createItem(kind, fields);
      notify('Creato su Notion');
      await load();
      return true;
    } catch (e) {
      notify(`Non creato: ${e.message}`, { bad: true });
      return false;
    }
  };

  const model = useMemo(() => {
    if (!data) return null;
    const { boards } = buildOps(data, today);
    const owner = new Map();
    for (const b of boards) for (const t of b.tasks) owner.set(t.id, b);
    const byId = new Map(boards.map(b => [b.key, b]));
    const clienti = [...data.clienti].sort((a, b) => a.nome.localeCompare(b.nome));
    const mrr = mrrByClient(data.fatture, today.slice(0, 7));
    return { boards, byId, owner, clienti, mrr };
  }, [data, today]);

  return { data, model, error, loading, today, toast, load, patch, create };
}
