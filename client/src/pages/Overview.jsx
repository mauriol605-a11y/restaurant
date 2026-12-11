import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { useLive } from '../useLive.js';
import { hhmm, StatusPill } from '../components.jsx';
import AdminLayout from './AdminLayout.jsx';

export default function Overview() {
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [calls, setCalls] = useState([]);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    try { const [s, o, c] = await Promise.all([api('/stats', { auth: true }), api('/orders', { auth: true }), api('/calls', { auth: true })]); setStats(s); setOrders(o); setCalls(c); } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const token = JSON.parse(localStorage.getItem('staff') || '{}').token;
  useLive({ token }, { connect: load, 'order:new': load, 'order:updated': load, 'call:new': load, 'call:updated': load });
  const col = (st) => orders.filter(o => o.status === st);
  const Col = ({ st, title }) => (
    <div className="panel" style={{ padding: 16 }}>
      <div className="row"><b className="grow">{title}</b><span className="pill">{col(st).length}</span></div>
      {!col(st).length && <div className="mute" style={{ fontSize: 14, marginTop: 10 }}>Aucune</div>}
      {col(st).slice(-6).reverse().map(o => <div key={o._id} className="rowline"><span className="h" style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--sand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{o.table}</span><div className="grow"><b style={{ fontSize: 14.5 }}>{o.customerName}</b><div className="mute" style={{ fontSize: 12.5 }}>n° {o.number} · {hhmm(o.createdAt)}</div></div><b style={{ fontSize: 14 }}>{fcfa(o.total)}</b></div>)}
    </div>
  );
  return (
    <AdminLayout active="overview" title="Vue d'ensemble" subtitle="Tout le restaurant en direct : commandes, salle et chiffres du jour." image="resto" action={<div className="row wrap"><Link to="/staff/cuisine" className="btn sm white auto">Ouvrir la cuisine</Link><Link to="/staff/salle" className="btn sm red auto">Ouvrir la salle</Link></div>}>
      {err && <div className="err" role="alert">{err}</div>}
      {stats && <div className="kpis"><div className="kpi"><span className="lbl">Commandes aujourd'hui</span><b className="h">{stats.orders}</b></div><div className="kpi"><span className="lbl">Chiffre du jour</span><b className="h">{fcfa(stats.revenue)}</b></div><div className="kpi"><span className="lbl">Panier moyen</span><b className="h">{fcfa(stats.basket)}</b></div><div className="kpi"><span className="lbl">Préparation moyenne</span><b className="h">{stats.avgPrepMinutes} min</b></div></div>}
      {calls.length > 0 && <div className="panel" style={{ background: '#FFD5CF', borderColor: '#FFD5CF' }}><b style={{ color: '#6D0F05' }}>{calls.length} appel(s) en attente : </b>{calls.map(c => <span key={c._id} className="pill" style={{ background: '#fff', marginLeft: 6 }}>Table {c.table} · {c.type === 'bill' ? 'addition' : 'serveur'}</span>)}</div>}
      <div className="cols3"><Col st="new" title="Nouvelles" /><Col st="preparing" title="En préparation" /><Col st="ready" title="Prêtes à servir" /></div>
      <div className="panel"><div className="row"><b className="grow">Dernières commandes servies</b></div>
        {orders.filter(o => o.status === 'served').slice(-5).reverse().map(o => <div key={o._id} className="rowline"><span className="grow">Table {o.table} · {o.customerName}</span><StatusPill status="served" /><b>{fcfa(o.total)}</b></div>)}
        {!orders.some(o => o.status === 'served') && <div className="mute" style={{ marginTop: 10 }}>Aucune pour l'instant.</div>}
      </div>
    </AdminLayout>
  );
}
