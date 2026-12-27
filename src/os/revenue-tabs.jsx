import React from 'react';
import Revenue from '../pages/Revenue.jsx';
import Configurator from './configurator.jsx';
import { useOS, Tabs, Empty } from './ui.jsx';

export default function Fatturato({ view }) {
  const { model, error, go } = useOS();
  const config = view === 'configuratore';
  return (
    <>
      <Tabs value={config ? 'config' : 'andamento'} tabs={[['andamento', 'Andamento'], ['config', 'Configuratore']]}
        onChange={v => go(v === 'config' ? 'fatturato/configuratore' : 'fatturato')} />
      {!config ? <Revenue /> : model ? <Configurator /> : !error && <Empty>Carico da Notion…</Empty>}
    </>
  );
}
