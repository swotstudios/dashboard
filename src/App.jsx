import React, { useCallback, useEffect, useState } from 'react';
import { Sun, CheckSquare, Users, Phone, CalendarDays, Euro, Search, Plus, RefreshCw, MoreHorizontal } from 'lucide-react';
import LockScreen from './components/LockScreen.jsx';
import Fatturato from './os/revenue-tabs.jsx';
import { useStore } from './os/store.js';
import { Ctx, Overlay, useIsPhone } from './os/ui.jsx';
import { TaskSheet, NewSheet, Palette } from './os/dialogs.jsx';
import { Today, Tasks, Clients, Client, Calls, Plan } from './os/pages.jsx';
import './os/os.css';

const PAGES = [
  { id: 'oggi',      label: 'Oggi',      Icon: Sun,          Page: Today },
  { id: 'task',      label: 'Task',      Icon: CheckSquare,  Page: Tasks },
  { id: 'clienti',   label: 'Clienti',   Icon: Users,        Page: Clients },
  { id: 'call',      label: 'Call',      Icon: Phone,        Page: Calls },
  { id: 'piano',     label: 'Piano',     Icon: CalendarDays, Page: Plan },
  { id: 'fatturato', label: 'Fatturato', Icon: Euro,         Page: Fatturato },
];

const readRoute = () => window.location.hash.replace(/^#\/?/, '') || 'oggi';
const SOURCE = { clienti: 'Progetti', tasks: 'Task', calls: 'Call', milestones: 'Roadmap', hours: 'Ore lavorate', scenarios: 'Scenari portafoglio' };

export default function App() {
  const store = useStore();
  const [route, setRoute]     = useState(readRoute);
  const [taskId, setTaskId]   = useState(null);
  const [adding, setAdding]   = useState(null);
  const [search, setSearch]   = useState(false);
  const [more, setMore]       = useState(false);
  const phone = useIsPhone();

  useEffect(() => {
    const onHash = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback(id => { window.location.hash = `/${id}`; }, []);

  useEffect(() => {
    const onKey = e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'n') { e.preventDefault(); setAdding({}); }
      if (e.key === '/') { e.preventDefault(); setSearch(true); }
      const page = PAGES[Number(e.key) - 1];
      if (page) go(page.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const [section, param] = route.split('/');
  const clientPage = section === 'cliente';
  const current = PAGES.find(p => p.id === (clientPage ? 'clienti' : section)) ?? PAGES[0];
  const { data, model, error, loading, toast } = store;
  const failed = Object.keys(data?.errors ?? {});
  const ctx = { ...store, go, openTask: setTaskId, add: setAdding };
  const late = data?.tasks.filter(t => t.status !== 'Done' && t.status !== 'In attesa cliente' && t.scadenza && t.scadenza <= store.today).length;

  const tab = ({ id, label, Icon }) => (
    <button key={id} className={current.id === id ? 'on' : ''} aria-current={current.id === id ? 'page' : undefined} onClick={() => go(id)}>
      <Icon size={20} /><span>{label}</span>
      {id === 'oggi' && late > 0 && <em>{late}</em>}
    </button>
  );

  return (
    <Ctx.Provider value={ctx}>
      <LockScreen />
      <div className="shell">
        {!phone && (
        <aside className="nav">
          <div className="brand">swot<span>studios</span></div>
          <button className="btn primary" onClick={() => setAdding({})} disabled={!model} title="Nuovo (N)"><Plus size={16} /><span>Nuovo</span></button>
          <button className="btn" onClick={() => setSearch(true)} disabled={!model} title="Cerca (⌘K)"><Search size={15} /><span>Cerca</span></button>
          <nav>
            {PAGES.map(({ id, label, Icon }) => (
              <button key={id} className={current.id === id ? 'on' : ''} onClick={() => go(id)} title={label}>
                <Icon size={18} /><span>{label}</span>
                {id === 'oggi' && late > 0 && <em>{late}</em>}
              </button>
            ))}
          </nav>
          <button className="sync" onClick={store.load} disabled={loading} title="Aggiorna da Notion">
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>{loading ? 'Sincronizzo…' : data ? `Notion · ${new Date(data.generatedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : 'Aggiorna'}</span>
          </button>
        </aside>
        )}

        <main>
          {error && <div className="banner">{error} <button className="btn" onClick={store.load}>Riprova</button></div>}
          {failed.length > 0 && <div className="banner">Non riesco a leggere: {failed.map(k => `${SOURCE[k]} (${data.errors[k]})`).join(' · ')}</div>}
          {current.id === 'fatturato'
            ? <Fatturato view={param} />
            : !model
              ? !error && <p className="empty">Carico da Notion…</p>
              : clientPage ? <Client key={param} id={param} /> : <current.Page />}
        </main>
      </div>

      {phone && (
        <nav className="tabbar" aria-label="Sezioni">
          {PAGES.slice(0, 2).map(tab)}
          <button className="fab" onClick={() => setAdding({})} disabled={!model} aria-label="Nuovo"><Plus size={24} /></button>
          {tab(PAGES[2])}
          <button className={PAGES.slice(3).includes(current) ? 'on' : ''} onClick={() => setMore(true)}><MoreHorizontal size={20} /><span>Altro</span></button>
        </nav>
      )}
      {more && (
        <Overlay title="Altro" onClose={() => setMore(false)}>
          <div className="more">
            {PAGES.slice(3).map(({ id, label, Icon }) => (
              <button key={id} onClick={() => { setMore(false); go(id); }}><Icon size={22} />{label}</button>
            ))}
            <button disabled={!model} onClick={() => { setMore(false); setSearch(true); }}><Search size={22} />Cerca</button>
            <button disabled={loading} onClick={() => { setMore(false); store.load(); }}><RefreshCw size={22} />Aggiorna</button>
          </div>
        </Overlay>
      )}

      {model && taskId && <TaskSheet key={taskId} id={taskId} onClose={() => setTaskId(null)} />}
      {model && adding && <NewSheet preset={adding} onClose={() => setAdding(null)} />}
      {model && search && <Palette pages={PAGES} onClose={() => setSearch(false)} />}
      {toast && (
        <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">
          {toast.text}
          {toast.undo && <button onClick={toast.undo}>Annulla</button>}
        </div>
      )}
    </Ctx.Provider>
  );
}
