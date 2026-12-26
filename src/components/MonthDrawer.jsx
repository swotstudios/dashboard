import React, { useEffect, useState, useCallback } from 'react';
import { X, ExternalLink, Check, Loader } from 'lucide-react';
import { fmtLabel, fmt } from '../lib/forecast.js';
import { updateFattura } from '../lib/notion.js';

const TRATTENUTE = 0.34;
const netto = lordo => lordo * (1 - TRATTENUTE);

const STATI = ['Previsionale', 'Da emettere', 'Emessa', 'Incassata'];

const TIPO_COLOR = {
  'MRR ricorrente': { color: '#c8f04a', bg: 'rgba(200,240,74,0.08)' },
  'Una tantum':     { color: '#f0924a', bg: 'rgba(240,146,74,0.08)' },
};

const STATO_COLOR = {
  'Incassata':    { color: '#c8f04a', bg: 'rgba(200,240,74,0.1)' },
  'Emessa':       { color: '#5b9cf6', bg: 'rgba(91,156,246,0.1)' },
  'Da emettere':  { color: '#f0924a', bg: 'rgba(240,146,74,0.1)' },
  'Previsionale': { color: '#6b6b6b', bg: 'rgba(255,255,255,0.05)' },
};

function Badge({ label }) {
  const c = STATO_COLOR[label] || { color: '#6b6b6b', bg: 'rgba(255,255,255,0.05)' };
  return (
    <span style={{
      background: c.bg, color: c.color,
      fontSize: '10px', fontWeight: 500, letterSpacing: '.03em',
      padding: '2px 8px', borderRadius: '4px', whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

export default function MonthDrawer({ ym, fatture, onClose, onReload }) {
  useEffect(() => {
    const handler = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const rows    = fatture.filter(f => f.meseCompetenza === ym);
  const mrrRows = rows.filter(f => f.tipoVoce === 'MRR ricorrente');
  const utRows  = rows.filter(f => f.tipoVoce === 'Una tantum');
  const totalMrr = mrrRows.reduce((s, f) => s + f.importo, 0);
  const totalUt  = utRows.reduce((s, f) => s + f.importo, 0);

  return (
    <>
      <div onClick={onClose} style={{
        position: 'fixed', inset: 0,
        background: 'rgba(0,0,0,0.55)', zIndex: 40,
        backdropFilter: 'blur(2px)',
      }} />
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0,
        width: 'min(520px, 95vw)',
        background: '#111', border: '0.5px solid var(--border)',
        borderRadius: 'var(--radius-lg) 0 0 var(--radius-lg)',
        zIndex: 50, display: 'flex', flexDirection: 'column',
        boxShadow: '-20px 0 60px rgba(0,0,0,0.6)', overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '1.25rem 1.5rem', borderBottom: '0.5px solid var(--border)',
        }}>
          <div>
            <p style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: '#444', letterSpacing: '.1em', textTransform: 'uppercase', marginBottom: '3px' }}>
              dettaglio mese
            </p>
            <h2 style={{ fontSize: '18px', fontWeight: 400, letterSpacing: '-.02em' }}>
              {fmtLabel(ym)}
            </h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#555', padding: '4px', display: 'flex' }}>
            <X size={18} />
          </button>
        </div>

        {/* Summary */}
        <div style={{ display: 'flex', gap: '1px', borderBottom: '0.5px solid var(--border)', background: 'var(--border)' }}>
          <SummaryCell label="MRR ricorrente" value={fmt(totalMrr)} net={fmt(netto(totalMrr))} color="#c8f04a" />
          <SummaryCell label="Una tantum" value={fmt(totalUt)} color="#f0924a" />
          <SummaryCell label="Totale" value={fmt(totalMrr + totalUt)} net={fmt(netto(totalMrr + totalUt))} color="#e8e6e0" />
        </div>

        {/* Rows */}
        <div style={{ overflowY: 'auto', flex: 1, padding: '1rem 0' }}>
          {rows.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#444', fontFamily: 'var(--mono)', fontSize: '12px', padding: '2rem' }}>
              nessuna voce per questo mese
            </p>
          ) : (
            <>
              {mrrRows.length > 0 && <Section title="MRR ricorrente" rows={mrrRows} onReload={onReload} />}
              {utRows.length > 0  && <Section title="Una tantum"     rows={utRows}  onReload={onReload} />}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function SummaryCell({ label, value, net, color }) {
  return (
    <div style={{ flex: 1, background: '#111', padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
      <span style={{ fontSize: '9px', fontFamily: 'var(--mono)', color: '#444', letterSpacing: '.08em', textTransform: 'uppercase' }}>{label}</span>
      <span style={{ fontFamily: 'var(--mono)', fontSize: '15px', color }}>
        {value}
        {net && <span style={{ fontSize: '11px', color: 'var(--muted)', whiteSpace: 'nowrap' }}> (netto {net})</span>}
      </span>
    </div>
  );
}

function Section({ title, rows, onReload }) {
  return (
    <div style={{ marginBottom: '8px' }}>
      <p style={{ fontSize: '9px', fontFamily: 'var(--mono)', color: '#444', letterSpacing: '.1em', textTransform: 'uppercase', padding: '6px 1.5rem', marginBottom: '2px' }}>
        {title}
      </p>
      {rows.map(f => <FatturaRow key={f.id} f={f} onReload={onReload} />)}
    </div>
  );
}

function FatturaRow({ f, onReload }) {
  const [stato, setStato]         = useState(f.stato ?? 'Previsionale');
  const [importo, setImporto]     = useState(f.importo);
  const [editingImporto, setEditingImporto] = useState(false);
  const [importoInput, setImportoInput]     = useState(String(f.importo));
  const [saving, setSaving]       = useState(false);
  const [saved, setSaved]         = useState(false);

  const save = useCallback(async (newStato, newImporto) => {
    setSaving(true);
    setSaved(false);
    try {
      await updateFattura(f.id, {
        stato: newStato,
        importo: newImporto,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      onReload?.();
    } catch (e) {
      alert('Errore salvataggio: ' + e.message);
    } finally {
      setSaving(false);
    }
  }, [f.id, onReload]);

  const handleStatoChange = async (val) => {
    setStato(val);
    await save(val, importo);
  };

  const handleImportoBlur = async () => {
    setEditingImporto(false);
    const val = parseFloat(importoInput.replace(',', '.')) || 0;
    if (val === importo) return;
    setImporto(val);
    await save(stato, val);
  };

  return (
    <div style={{
      padding: '12px 1.5rem',
      borderBottom: '0.5px solid rgba(255,255,255,0.04)',
    }}
      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
    >
      {/* Top row: cliente + link + status indicator */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
          <span style={{ fontWeight: 500, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {f.cliente}
          </span>
          {f.notionUrl && (
            <a href={f.notionUrl} target="_blank" rel="noreferrer" style={{ color: '#444', display: 'flex', lineHeight: 1, flexShrink: 0 }}>
              <ExternalLink size={10} />
            </a>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {saving && <Loader size={11} color="#555" style={{ animation: 'spin 1s linear infinite' }} />}
          {saved  && <Check size={11} color="var(--accent)" />}
          {/* Importo editable */}
          {editingImporto ? (
            <input
              autoFocus
              value={importoInput}
              onChange={e => setImportoInput(e.target.value)}
              onBlur={handleImportoBlur}
              onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { setEditingImporto(false); setImportoInput(String(importo)); } }}
              style={{
                width: '90px', textAlign: 'right',
                fontFamily: 'var(--mono)', fontSize: '13px', fontWeight: 500,
                background: 'rgba(255,255,255,0.06)', border: '0.5px solid rgba(255,255,255,0.2)',
                borderRadius: '4px', color: 'var(--text)', padding: '2px 6px',
              }}
            />
          ) : (
            <span
              onClick={() => { setEditingImporto(true); setImportoInput(String(importo)); }}
              title="Clicca per modificare"
              style={{
                fontFamily: 'var(--mono)', fontSize: '13px', fontWeight: 500,
                cursor: 'pointer', borderBottom: '1px dashed #333', paddingBottom: '1px',
              }}
            >
              {fmt(importo)}
            </span>
          )}
        </div>
      </div>

      {/* Stato pills */}
      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
        {STATI.map(s => {
          const c = STATO_COLOR[s];
          const active = stato === s;
          return (
            <button
              key={s}
              onClick={() => handleStatoChange(s)}
              style={{
                fontSize: '10px', fontFamily: 'var(--mono)',
                padding: '2px 8px', borderRadius: '4px', cursor: 'pointer',
                border: `0.5px solid ${active ? c.color : 'rgba(255,255,255,0.08)'}`,
                background: active ? c.bg : 'transparent',
                color: active ? c.color : '#444',
                transition: 'all .1s',
              }}
            >
              {s}
            </button>
          );
        })}
      </div>

      {/* Servizi + note */}
      {(f.servizi?.length > 0 || f.note) && (
        <div style={{ marginTop: '6px', display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          {f.servizi?.map(s => (
            <span key={s} style={{ fontSize: '10px', color: '#555', fontFamily: 'var(--mono)' }}>{s}</span>
          ))}
          {f.note && <span style={{ fontSize: '10px', color: '#444', fontFamily: 'var(--mono)' }}>{f.note}</span>}
        </div>
      )}
    </div>
  );
}
