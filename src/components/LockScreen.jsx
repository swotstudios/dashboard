import React, { useEffect, useState } from 'react';
import { setKey } from '../lib/api.js';

export default function LockScreen() {
  const [locked, setLocked] = useState(false);
  const [value, setValue] = useState('');

  useEffect(() => {
    const lock = () => setLocked(true);
    window.addEventListener('dashboard-locked', lock);
    return () => window.removeEventListener('dashboard-locked', lock);
  }, []);

  if (!locked) return null;
  const submit = e => {
    e.preventDefault();
    setKey(value);
    window.location.reload();
  };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'var(--bg)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form onSubmit={submit} style={{ width: 'min(320px, 100%)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label htmlFor="key" style={{ fontSize: 15 }}>Chiave di accesso</label>
        <input id="key" type="password" autoFocus autoComplete="current-password" value={value} onChange={e => setValue(e.target.value)}
          style={{ fontSize: 16, padding: '10px 12px', borderRadius: 9, border: '1px solid var(--border2)', background: 'var(--surface)', color: 'var(--text)' }} />
        <button type="submit" style={{ background: 'var(--accent)', color: '#111', fontWeight: 600, padding: 10, borderRadius: 9 }}>entra</button>
      </form>
    </div>
  );
}
