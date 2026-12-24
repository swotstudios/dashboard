import { api } from './api.js';

export const fetchData = () => api('/api/notion'); // { fatture, clienti }

export const updateFattura = (pageId, { stato, importo }) =>
  api('/api/notion', { method: 'PATCH', body: { pageId, stato, importo } });

export const createFattura = fattura => api('/api/notion', { method: 'POST', body: fattura });
