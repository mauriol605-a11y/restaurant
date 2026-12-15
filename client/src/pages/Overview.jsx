import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { useLive } from '../useLive.js';
import { hhmm, Icon, StatusPill } from '../components.jsx';
import AdminLayout from './AdminLayout.jsx';

const today = () => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

export default function Overview() {
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [calls, setCalls] = useState([]);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    try { const [s, o, c] = await Promise.all([api('/stats', { auth: true }), api('/orders', { auth: true }), api('/calls', { auth: true })]); setStats(s); setOrders(o); setCalls(c); } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useLive({ staff: true }, { connect: load, 'order:new': load, 'order:pending': load, 'order:updated': load, 'call:new': load, 'call:updated': load });
  const col = (st) => orders.filter(o => o.status === st);

  const Kpi = ({ icon, tone, label, value, sub }) => (
    <div className="kpi2"><span className={'kp-ic ' + tone}><Icon name={icon} size={22} /></span><div><span className="lbl">{label}</span><b className="h">{value}</b>{sub && <small>{sub}</small>}</div></div>
  );
  const Col = ({ st, title, tone }) => (
    <div className={'pipe ' + tone}>
      <div className="pipe-h"><b>{title}</b><span>{col(st).length}</span></div>
      {!col(st).length && <div className="mute" style={{ fontSize: 14, padding: '6px 2px' }}>Aucune</div>}
      {col(st).slice(-5).reverse().map(o => (
        <div key={o._id} className="pipe-row"><span className="tb">{o.table}</span><div className="grow"><b>{o.customerName}</b><small>n° {o.number} · {hhmm(o.createdAt)}</small></div><b>{fcfa(o.total)}</b></div>))}
    </div>
  );

  return (
    <AdminLayout active="overview" title="Vue d'ensemble" subtitle={`Aujourd'hui, ${today()} · tout le restaurant en direct.`}
      action={<div className="act-row"><Link to="/staff/cuisine" className="act-btn"><Icon name="flame" size={18} />Cuisine</Link><Link to="/staff/salle" className="act-btn"><Icon name="utensils" size={18} />Salle</Link><Link to="/staff/gerant/rapports" className="act-btn primary"><Icon name="chart" size={18} />Rapports</Link></div>}>
      {err && <div className="err" role="alert">{err}</div>}
      {stats && <div className="kpis2">
        <Kpi icon="bag" tone="t" label="Commandes aujourd'hui" value={stats.orders} />
        <Kpi icon="receipt" tone="o" label="Chiffre du jour" value={fcfa(stats.revenue)} />
        <Kpi icon="utensils" tone="b" label="Panier moyen" value={fcfa(stats.basket)} />
        <Kpi icon="clock" tone="p" label="Préparation moyenne" value={`${stats.avgPrepMinutes} min`} />
      </div>}
      {calls.length > 0 && <div className="alert-strip"><Icon name="bell" size={22} /><b>{calls.length} appel{calls.length > 1 ? 's' : ''} en attente</b><div className="row wrap" style={{ gap: 8 }}>{calls.map(c => <span key={c._id} className="pill">Table {c.table} · {c.type === 'bill' ? 'addition' : 'serveur'}</span>)}</div></div>}
      <div className="cols3">
        <Col st="new" title="Nouvelles" tone="n" />
        <Col st="preparing" title="En préparation" tone="p" />
        <Col st="ready" title="Prêtes à servir" tone="r" />
      </div>
      <div className="panel">
        <div className="row"><b className="h" style={{ fontSize: 20 }}>Dernières commandes servies</b></div>
        {orders.filter(o => o.status === 'served').slice(-5).reverse().map(o => <div key={o._id} className="rowline"><span className="tb">{o.table}</span><span className="grow">{o.customerName}</span><StatusPill status="served" /><b>{fcfa(o.total)}</b></div>)}
        {!orders.some(o => o.status === 'served') && <div className="mute" style={{ marginTop: 10 }}>Aucune pour l'instant.</div>}
      </div>
    </AdminLayout>
  );
}

