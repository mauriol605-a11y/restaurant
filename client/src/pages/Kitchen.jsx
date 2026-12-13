import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useLive, useTick } from '../useLive.js';
import { StaffShell, mins, mmss } from './Staff.jsx';
import { hhmm, Icon } from '../components.jsx';

const LIMIT = 15 * 60; // 15 min = ticket « en retard »
const STATIONS = [['all', 'Tous'], ['chaud', 'Chaud'], ['froid', 'Froid'], ['dessert', 'Desserts'], ['bar', 'Bar']];
const ALLERGY = /allerg|gluten|arachide|noix|fruits à coque|lactose/i;

export default function Kitchen() {
  const [orders, setOrders] = useState([]);
  const [station, setStation] = useState('all');
  const [err, setErr] = useState('');
  const load = useCallback(() => api('/orders?status=new,preparing,ready', { auth: true }).then(setOrders).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const token = JSON.parse(localStorage.getItem('staff') || '{}').token;
  useLive({ token }, {
    connect: load,
    'order:new': (o) => setOrders(a => a.some(x => x._id === o._id) ? a : [...a, o]),
    'order:updated': (o) => setOrders(a => o.status === 'served' ? a.filter(x => x._id !== o._id) : a.map(x => x._id === o._id ? o : x))
  });
  useTick(1000);

  const advance = async (o) => {
    const next = o.status === 'new' ? 'preparing' : 'ready';
    try { const u = await api(`/orders/${o._id}/status`, { method: 'PATCH', body: { status: next }, auth: true }); setOrders(a => a.map(x => x._id === u._id ? u : x)); } catch (e) { setErr(e.message); }
  };
  const inStation = (o) => station === 'all' || o.items.some(i => i.station === station);
  const live = orders.filter(o => o.status !== 'ready' && inStation(o)).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const ready = orders.filter(o => o.status === 'ready');
  const count = (k) => orders.filter(o => o.status !== 'ready' && (k === 'all' || o.items.some(i => i.station === k))).length;
  const nNew = live.filter(o => o.status === 'new').length;
  const nPrep = live.filter(o => o.status === 'preparing').length;
  const oldest = live.length ? mins(live[0].createdAt) : 0;

  return (
    <StaffShell active="cuisine" title="Cuisine"
      tabs={<div className="ops-tabs">{STATIONS.map(([k, l]) => <button key={k} className={station === k ? 'on' : ''} onClick={() => setStation(k)}>{l}<b>{count(k)}</b></button>)}</div>}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="ops-strip">
        <div><span>À lancer</span><b className="c-or">{nNew}</b></div>
        <div><span>En préparation</span><b className="c-am">{nPrep}</b></div>
        <div><span>Prêts à servir</span><b className="c-gr">{ready.length}</b></div>
        <div><span>Plus ancien</span><b className={oldest > LIMIT ? 'c-re' : ''}>{live.length ? mmss(oldest) : '—'}</b></div>
      </div>

      {!live.length ? (
        <div className="ops-empty"><Icon name="check" size={40} stroke={2.4} /><b>Aucun ticket en attente</b><span>Les nouvelles commandes apparaissent ici en direct.</span></div>
      ) : (
        <div className="kt-grid">
          {live.map(o => {
            const s = mins(o.createdAt);
            const level = s > LIMIT ? 'late' : s > LIMIT * .66 ? 'warn' : 'ok';
            const items = o.items.filter(i => station === 'all' || i.station === station);
            const allergy = o.note && ALLERGY.test(o.note);
            return (
              <article key={o._id} className={'kt ' + level} data-testid={`ticket-${o.number}`}>
                <header className="kt-h">
                  <div className="kt-table"><small>TABLE</small><b>{o.table}</b></div>
                  <div className="kt-who"><b>{o.customerName}</b><span>n° {o.number} · {hhmm(o.createdAt)}</span><em>{o.status === 'new' ? 'NOUVELLE' : 'EN PRÉPARATION'}</em></div>
                  <div className="kt-clock">{mmss(s)}</div>
                </header>
                <ul className="kt-items">{items.map((i, k) => (
                  <li key={k}><span className="q">{i.qty}×</span><span className="n">{i.name}{i.note && <em className={ALLERGY.test(i.note) ? 'al' : ''}>{i.note}</em>}</span></li>))}</ul>
                {o.note && <div className={'kt-note' + (allergy ? ' al' : '')}>{allergy && <Icon name="alert" size={20} />}<span>{o.note}</span></div>}
                <button className={'kt-btn ' + (o.status === 'new' ? 'start' : 'done')} onClick={() => advance(o)}>
                  {o.status === 'new' ? 'LANCER LA PRÉPARATION' : <><Icon name="check" size={24} stroke={3} /> PLAT PRÊT</>}
                </button>
              </article>
            );
          })}
        </div>
      )}

      {ready.length > 0 && <section className="ops-panel">
        <h2>Prêts à servir <span>{ready.length}</span></h2>
        <div className="ready-row">{ready.map(o => <div key={o._id} className="ready-chip"><b>Table {o.table}</b><span>{o.customerName} · depuis {Math.max(1, Math.floor(mins(o.times?.ready || o.updatedAt) / 60))} min</span></div>)}</div>
      </section>}
    </StaffShell>
  );
}

