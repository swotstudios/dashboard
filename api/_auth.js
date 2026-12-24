// Shared access check. Files starting with "_" are not exposed as functions by Vercel.
import { createHash, timingSafeEqual } from 'node:crypto';

const hash = s => createHash('sha256').update(String(s)).digest();
const flat = id => String(id ?? '').replace(/-/g, '').toLowerCase();

const decode = v => { try { return decodeURIComponent(v ?? ''); } catch { return ''; } };

// With DASHBOARD_KEY set every request needs it. Without it reads stay open and writes are refused.
export function checkAccess(req, res) {
  const key = process.env.DASHBOARD_KEY;
  if (!key) {
    if (req.method === 'GET') return true;
    res.status(403).json({ error: 'Scrittura disattivata: imposta DASHBOARD_KEY su Vercel.' });
    return false;
  }
  if (timingSafeEqual(hash(decode(req.headers['x-dashboard-key'])), hash(key))) return true;
  res.status(401).json({ error: 'Chiave di accesso mancante o errata' });
  return false;
}

// Refuse to edit pages outside the database the request claims to target.
export async function pageBelongsTo(pageId, parentId, token) {
  if (!/^[0-9a-f]{32}$/.test(flat(pageId))) return false;
  const r = await fetch(`https://api.notion.com/v1/pages/${flat(pageId)}`, {
    headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2025-09-03' },
  });
  if (!r.ok) return false;
  const { parent } = await r.json();
  return [parent?.database_id, parent?.data_source_id].some(id => id && flat(id) === flat(parentId));
}
