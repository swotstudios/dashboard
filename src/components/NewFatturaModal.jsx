import React, { useState } from 'react';
import { X, Loader } from 'lucide-react';
import { createFattura } from '../lib/notion.js';

const STATI    = ['Da emettere', 'Previsionale', 'Emessa', 'Incassata'];
const TIPI     = ['MRR ricorrente', 'Una tantum'];

export default function NewFatturaModal({ clienti, onClose, onReload }) {
  const [form, setForm] = useState({
    tipoVoce:       'MRR ricorrente',
    progettoId:     clienti[0]?.progettoId ?? '',
    meseCompetenza: '',
    importo:        '',
    stato:          'Da emettere',
    nome:           '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState(null);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.meseCompetenza || !form.importo) return;
    setSaving(true);
    setError(null);
    try {
      await createFattura({
        nome:           form.nome || undefined,
        tipoVoce:       form.tipoVoce,
        meseCompetenza: form.meseCompetenza,
        importo:        parseFloat(form.importo.replace(',', '.')),
        stato:          form.stato,
        progettoId:     form.progettoId || undefined,
      });
      onReload?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const labelStyle = { fontSize: '10px', fontFamily: 'var(--mono)', color: '#555', letterSpacing: '.08em', textTransform: 'uppercase', marginBottom: '4px', display: 'block' };
  const inputStyle = { width: '100%', background: 'rgba(255,255,255,0.05)', border: '0.5px solid rgba(255,255,255,0.12)', borderRadius: '6px', color: 'var(--text)', fontFamily: 'var(--mono)', fontSize: '13px', padding: '8px 10px', outline: 'none' };
  const pillStyle  = (active) => ({
    fontSize: '11px', fontFamily: 'var(--mono)', padding: '4px 12px',
    borderRadius: '20px', cursor: 'pointer',
    border: `0.5px solid ${active ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.1)'}`,
    color: active ? '#e8e6e0' : '#555',
    background: active ? 'rgba(255,255,255,0.07)' : 'transparent',
    transition: 'all .1s',
  });

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 60, backdropFilter: 'blur(2px)' }} />
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 'min(480px, 95vw)',
        background: '#111', border: '0.5px solid rgba(255,255,255,0.1)',
        borderRadius: '12px', zIndex: 70,
        boxShadow: '0 24px 80px rgba(0,0,0,0.7)',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem 1.5rem', borderBottom: '0.5px solid var(--border)' }}>
          <div>
            <p style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: '#444', letterSpacing: '.1em', textTransform: 'uppercase', marginBottom: '3px' }}>
              nuova voce
            </p>
            <h2 style={{ fontSize: '17px', fontWeight: 400 }}>Aggiungi fattura</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#555', padding: '4px', display: 'flex' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

          {/* Tipo voce */}
          <div>
            <span style={labelStyle}>tipo voce</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              {TIPI.map(t => (
                <button key={t} type="button" onClick={() => set('tipoVoce', t)} style={pillStyle(form.tipoVoce === t)}>{t}</button>
              ))}
            </div>
          </div>

          {/* Progetto / cliente */}
          {clienti.length > 0 && (
            <div>
              <label style={labelStyle}>progetto / cliente</label>
              <select value={form.progettoId} onChange={e => set('progettoId', e.target.value)} style={{ ...inputStyle, appearance: 'none' }}>
                <option value="">— nessuno —</option>
                {clienti.map(c => (
                  <option key={c.progettoId} value={c.progettoId}>{c.cliente}</option>
                ))}
              </select>
            </div>
          )}

          {/* Mese + importo side by side */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={labelStyle}>mese di competenza</label>
              <input
                type="month"
                required
                value={form.meseCompetenza}
                onChange={e => set('meseCompetenza', e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>importo (€)</label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="0"
                value={form.importo}
                onChange={e => set('importo', e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>

          {/* Stato */}
          <div>
            <span style={labelStyle}>stato</span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {STATI.map(s => (
                <button key={s} type="button" onClick={() => set('stato', s)} style={pillStyle(form.stato === s)}>{s}</button>
              ))}
            </div>
          </div>

          {/* Nome opzionale */}
          <div>
            <label style={labelStyle}>nome (opzionale)</label>
            <input
              type="text"
              placeholder="es. Fattura #42"
              value={form.nome}
              onChange={e => set('nome', e.target.value)}
              style={inputStyle}
            />
          </div>

          {error && (
            <p style={{ fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--red)' }}>{error}</p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={saving}
            style={{
              marginTop: '4px',
              padding: '10px',
              background: saving ? 'rgba(200,240,74,0.3)' : 'rgba(200,240,74,0.15)',
              border: '0.5px solid var(--accent)',
              borderRadius: '6px',
              color: 'var(--accent)',
              fontFamily: 'var(--mono)',
              fontSize: '12px',
              cursor: saving ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              transition: 'background .1s',
            }}
          >
            {saving && <Loader size={12} style={{ animation: 'spin 1s linear infinite' }} />}
            {saving ? 'salvataggio…' : 'aggiungi fattura'}
          </button>
        </form>
      </div>
    </>
  );
}
