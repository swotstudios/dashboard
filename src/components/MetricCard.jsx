import React from 'react';

export default function MetricCard({ label, value, sub, accent, danger }) {
  const tone = danger ? 'var(--red)' : accent ? 'var(--accent)' : null;
  return (
    <div style={{
      background: accent ? 'linear-gradient(150deg, rgba(200,240,74,0.09), var(--surface) 60%)' : 'var(--surface)',
      border: `0.5px solid ${tone ?? 'var(--border)'}`,
      borderRadius: '16px',
      padding: '1rem 1.25rem',
    }}>
      <p style={{ fontSize: '11px', color: 'var(--muted)', letterSpacing: '.05em', textTransform: 'uppercase', marginBottom: '6px' }}>
        {label}
      </p>
      <p style={{
        fontSize: '24px',
        fontWeight: 500,
        fontFamily: 'var(--mono)',
        color: tone ?? 'var(--text)',
        letterSpacing: '-.02em',
      }}>
        {value}
      </p>
      {sub && (
        <p style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '4px' }}>{sub}</p>
      )}
    </div>
  );
}
