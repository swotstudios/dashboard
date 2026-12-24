const STORE = 'swot-dashboard-key';

export const getKey = () => { try { return localStorage.getItem(STORE) ?? ''; } catch { return ''; } };
export const setKey = k => { try { localStorage.setItem(STORE, k); } catch { /* private mode */ } };

export async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-dashboard-key': encodeURIComponent(getKey()) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) window.dispatchEvent(new Event('dashboard-locked'));
  if (!r.ok) throw new Error(data.error || data.message || `Errore ${r.status}`);
  return data;
}
