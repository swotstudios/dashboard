export async function fetchData() {
  const r = await fetch('/api/notion');
  if (!r.ok) throw new Error(`Notion fetch error: ${r.status}`);
  return r.json(); // { fatture, clienti }
}

export async function updateFattura(pageId, { stato, importo }) {
  const r = await fetch('/api/notion', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pageId, stato, importo }),
  });
  if (!r.ok) {
    const err = await r.json();
    throw new Error(err.message || `PATCH error: ${r.status}`);
  }
}

export async function createFattura({ nome, tipoVoce, meseCompetenza, importo, stato, progettoId }) {
  const r = await fetch('/api/notion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome, tipoVoce, meseCompetenza, importo, stato, progettoId }),
  });
  if (!r.ok) {
    const err = await r.json();
    throw new Error(err.message || `POST error: ${r.status}`);
  }
  return r.json();
}
