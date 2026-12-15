import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useLive, useTick } from '../useLive.js';
import { StaffShell, mins, mmss } from './Staff.jsx';
import { Icon } from '../components.jsx';
import { startAlarm, stopAlarm, testAlarm, printTicket } from '../alerts.js';

const LIMIT = 15 * 60; // 15 min = ticket « en retard »
const STATIONS = [['all', 'Tous'], ['chaud', 'Chaud'], ['froid', 'Froid'], ['dessert', 'Desserts'], ['bar', 'Bar']];
const ALLERGY = /allerg|gluten|arachide|noix|fruits à coque|lactose/i;

export default function Kitchen() {
  const [orders, setOrders] = useState([]);
  const [station, setStation] = useState('all');
  const [err, setErr] = useState('');
  const [sound, setSound] = useState(() => localStorage.getItem('kitchenSound') !== '0');
  const soundRef = React.useRef(sound);
  soundRef.current = sound;
  const toggleSound = () => { const v = !sound; setSound(v); localStorage.setItem('kitchenSound', v ? '1' : '0'); if (v) testAlarm(); else stopAlarm(); };
  const load = useCallback(() => api('/orders?status=new,preparing,ready', { auth: true }).then(setOrders).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useLive({ staff: true }, {
    connect: load,
    'order:new': (o) => { if (soundRef.current) startAlarm('cuisine', 'Nouvelle commande en cuisine !'); setOrders(a => a.some(x => x._id === o._id) ? a : [...a, o]); },
    'order:updated': (o) => setOrders(a => (o.status === 'served' || o.status === 'cancelled') ? a.filter(x => x._id !== o._id) : a.map(x => x._id === o._id ? o : x))
  });
  useTick(1000);
  useEffect(() => { if (!orders.some(o => o.status === 'new')) stopAlarm('cuisine'); }, [orders]);
  useEffect(() => () => stopAlarm('cuisine'), []);

  const advance = async (o) => {
    const next = o.status === 'new' ? 'preparing' : 'ready';
    try { const u = await api(`/orders/${o._id}/status`, { method: 'PATCH', body: { status: next }, auth: true }); setOrders(a => a.map(x => x._id === u._id ? u : x)); } catch (e) { setErr(e.message); }
  };
  const cancel = async (o) => {
    const reason = prompt(`Annuler la commande n° ${o.number} ? Motif :`, 'Plat épuisé');
    if (reason === null) return;
    try { await api(`/orders/${o._id}/cancel`, { method: 'PATCH', body: { reason }, auth: true }); setOrders(a => a.filter(x => x._id !== o._id)); } catch (e) { setErr(e.message); }
  };
  const inStation = (o) => station === 'all' || o.items.some(i => i.station === station);
  const col = (st) => orders.filter(o => o.status === st && inStation(o));
  const count = (k) => orders.filter(o => o.status !== 'ready' && (k === 'all' || o.items.some(i => i.station === k))).length;

  const Ticket = ({ o }) => {
    const s = mins(o.createdAt);
    const level = o.status === 'ready' ? 'done' : s > LIMIT ? 'late' : s > LIMIT * .66 ? 'warn' : 'ok';
    const items = o.items.filter(i => station === 'all' || i.station === station);
    const allergy = o.note && ALLERGY.test(o.note);
    return (
      <article className={'tk ' + level} data-testid={`ticket-${o.number}`}>
        <div className="tk-top">
          <div className="tk-num">{o.table}<small>TABLE</small></div>
          <div className="grow"><b>{o.customerName}</b><span>n° {o.number}</span></div>
          {o.status === 'ready'
            ? <span className="tk-ok"><Icon name="check" size={16} stroke={3} /> Prêt</span>
            : <div className="tk-time"><Icon name="clock" size={16} />{mmss(s)}</div>}
        </div>
        {o.status !== 'ready' && <div className="meter"><i style={{ width: Math.min(100, s / LIMIT * 100) + '%' }} /></div>}
        <div className="tk-items">{items.map((i, k) => (
          <div key={k} className="item">
            <div className="phw"><div className="tile" style={{ width: 56, height: 56, borderRadius: 16 }}><img src={i.photo} alt="" /></div><span className="q">{i.qty}</span></div>
            <div><b>{i.name}</b>{i.options?.length > 0 && <div className="in-note">{i.options.map(p => p.label).join(' · ')}</div>}{i.note && <div className={'in-note' + (ALLERGY.test(i.note) ? ' al' : '')}>{i.note}</div>}</div>
          </div>))}</div>
        {o.note && <div className={'tk-note' + (allergy ? ' al' : '')}>{allergy ? <Icon name="alert" size={16} /> : null}<span>{allergy ? '' : 'Remarque : '}{o.note}</span></div>}
        <div className="tk-tools"><button onClick={() => printTicket(o)}>Imprimer</button><button onClick={() => cancel(o)}>Annuler</button></div>
        {o.status === 'new' && <button className="tk-btn start" onClick={() => advance(o)}>Lancer la préparation</button>}
        {o.status === 'preparing' && <button className="tk-btn done" onClick={() => advance(o)}><Icon name="check" size={20} stroke={3} /> Plat prêt</button>}
        {o.status === 'ready' && <div className="tk-wait">Prêt depuis {Math.max(1, Math.floor(mins(o.times?.ready || o.updatedAt) / 60))} min · en attente du serveur</div>}
      </article>
    );
  };
  const Column = ({ st, title, hint, cls }) => (
    <section className={'kcol ' + cls}>
      <div className="kcol-h"><b>{title}</b><span>{col(st).length}</span></div>
      <div className="kcol-b">
        {!col(st).length && <div className="kcol-empty">{hint}</div>}
        {col(st).map(o => <Ticket key={o._id} o={o} />)}
      </div>
    </section>
  );

  return (
    <StaffShell title="Cuisine" subtitle="Les commandes arrivent ici en direct. Lancez la préparation, puis marquez le plat prêt."
      tabs={<div className="ws-tools"><button className={'sound-btn' + (sound ? ' on' : '')} onClick={toggleSound} aria-pressed={sound} title={sound ? 'Son activé' : 'Son coupé'}><Icon name={sound ? 'volume' : 'mute'} size={18} /><span>{sound ? 'Son activé' : 'Son coupé'}</span></button><div className="seg" role="group" aria-label="Poste">{STATIONS.map(([k, l]) => <button key={k} className={station === k ? 'on' : ''} aria-pressed={station === k} onClick={() => setStation(k)}>{l}<b>{count(k)}</b></button>)}</div></div>}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="kanban">
        <Column st="new" title="Nouvelles" hint="Aucune nouvelle commande." cls="c-new" />
        <Column st="preparing" title="En préparation" hint="Rien en préparation." cls="c-prep" />
        <Column st="ready" title="Prêtes à servir" hint="Aucun plat prêt." cls="c-ready" />
      </div>
    </StaffShell>
  );
}


