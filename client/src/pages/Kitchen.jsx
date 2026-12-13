import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useLive, useTick } from '../useLive.js';
import { StaffShell, mins, mmss } from './Staff.jsx';
import { Icon } from '../components.jsx';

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
  const active = orders.filter(o => o.status !== 'ready' && inStation(o));
  const ready = orders.filter(o => o.status === 'ready');
  const count = (k) => orders.filter(o => o.status !== 'ready' && (k === 'all' || o.items.some(i => i.station === k))).length;

  return (
    <StaffShell title="Cuisine · Service du soir" tabs={<div className="tabs">{STATIONS.map(([k, l]) => <button key={k} className={'tab' + (station === k ? ' on' : '')} onClick={() => setStation(k)}>{l}<b>{count(k)}</b></button>)}</div>}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="tickets">
        {!active.length && <div className="glass" style={{ borderRadius: 28, padding: 40, flex: 1, textAlign: 'center', color: '#BDB9AF' }}><div className="h" style={{ fontSize: 28, color: '#fff' }}>Aucun ticket en attente</div>Les nouvelles commandes apparaissent ici en direct.</div>}
        {active.map(o => {
          const s = mins(o.createdAt);
          const level = s > LIMIT ? 'late' : s > LIMIT * .66 ? 'warn' : 'ok';
          const c = { ok: '#2BD18B', warn: '#FFB02E', late: '#FF6B5A' }[level];
          const items = o.items.filter(i => station === 'all' || i.station === station);
          return (
            <div key={o._id} className="ticket glass" data-testid={`ticket-${o.number}`}>
              <div className="row">
                <div className="num h">{o.table}<small>TABLE</small></div>
                <div className="grow"><div style={{ fontSize: 16, fontWeight: 700 }}>{o.customerName}</div><div style={{ fontSize: 12.5, color: '#BDB9AF' }}>n° {o.number}{o.status === 'preparing' ? ' · en préparation' : ' · nouveau'}</div></div>
                <div className="h" style={{ fontSize: 28, color: c }}>{mmss(s)}</div>
              </div>
              <div className="meter"><i style={{ width: Math.min(100, s / LIMIT * 100) + '%', background: c }} /></div>
              <div className="col" style={{ gap: 14 }}>{items.map((i, k) => (
                <div key={k} className="item">
                  <div style={{ position: 'relative', flex: 'none' }}><div className="tile" style={{ width: 54, height: 54, borderRadius: 15 }}><img src={i.photo} alt="" /></div><span className="q">{i.qty}</span></div>
                  <div><div style={{ fontSize: 16.5, fontWeight: 700, lineHeight: 1.2 }}>{i.name}</div>{i.note && <div style={{ fontSize: 13, color: ALLERGY.test(i.note) ? '#FFB3A9' : '#BDB9AF', marginTop: 2 }}>{i.note}</div>}</div>
                </div>))}</div>
              {o.note && <div className={ALLERGY.test(o.note) ? 'warn' : ''} style={ALLERGY.test(o.note) ? null : { color: '#BDB9AF', fontSize: 13.5 }}>{ALLERGY.test(o.note) ? <><Icon name="alert" size={15} /> </> : 'Remarque : '}{o.note}</div>}
              <button className={'btn ' + (o.status === 'new' ? 'red' : 'white')} style={{ marginTop: 'auto' }} onClick={() => advance(o)}>{o.status === 'new' ? 'Lancer la préparation' : 'Plat prêt ✓'}</button>
            </div>
          );
        })}
      </div>
      <div className="glass bar"><span className="h" style={{ fontSize: 18 }}>Prêts à servir</span>
        {!ready.length && <span style={{ color: '#BDB9AF', fontSize: 14 }}>Rien pour le moment.</span>}
        {ready.map(o => <span key={o._id} className="pill" style={{ background: 'rgba(43,209,139,.2)', color: '#9BE9C6' }}>Table {o.table} · depuis {Math.max(1, Math.floor(mins(o.times?.ready || o.updatedAt) / 60))} min</span>)}
        <span style={{ marginLeft: 'auto', fontSize: 13.5, color: '#BDB9AF' }}>Les serveurs sont prévenus automatiquement.</span></div>
    </StaffShell>
  );
}
