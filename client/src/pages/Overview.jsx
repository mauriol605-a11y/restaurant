import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { useLive } from '../useLive.js';
import { hhmm, Icon } from '../components.jsx';
import { StaffShell, mins } from './Staff.jsx';

const ST = { new: ['Nouvelle', 'or'], preparing: ['En préparation', 'am'], ready: ['Prête', 'gr'], served: ['Servie', 'mu'] };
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
  const token = JSON.parse(localStorage.getItem('staff') || '{}').token;
  useLive({ token }, { connect: load, 'order:new': load, 'order:updated': load, 'call:new': load, 'call:updated': load });

  const count = (st) => orders.filter(o => o.status === st).length;
  const recent = [...orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 8);
  const dishes = {};
  orders.forEach(o => o.items.forEach(i => { dishes[i.name] = (dishes[i.name] || 0) + i.qty; }));
  const top = Object.entries(dishes).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const max = top[0]?.[1] || 1;

  return (
    <StaffShell active="overview" title="Vue d'ensemble" subtitle={`Aujourd'hui · ${today()}`}
      tabs={<div className="ops-tabs"><Link to="/staff/cuisine" className="lnk">Ouvrir la cuisine</Link><Link to="/staff/salle" className="lnk or">Ouvrir la salle</Link></div>}>
      {err && <div className="err" role="alert">{err}</div>}
      {stats && <div className="ops-kpis">
        <div className="k t"><span>Commandes</span><b>{stats.orders}</b></div>
        <div className="k o"><span>Chiffre du jour</span><b>{fcfa(stats.revenue)}</b></div>
        <div className="k b"><span>Panier moyen</span><b>{fcfa(stats.basket)}</b></div>
        <div className="k p"><span>Préparation moyenne</span><b>{stats.avgPrepMinutes} min</b></div>
      </div>}

      {calls.length > 0 && <div className="ops-alert"><Icon name="bell" size={24} /><b>{calls.length} appel{calls.length > 1 ? 's' : ''} en attente</b>{calls.map(c => <span key={c._id}>Table {c.table} · {c.type === 'bill' ? 'addition' : 'serveur'}</span>)}</div>}

      <div className="ov-grid">
        <section className="ops-panel">
          <h2>Flux des commandes</h2>
          <div className="flow">
            <div className="or"><b>{count('new')}</b><span>Nouvelles</span></div>
            <div className="am"><b>{count('preparing')}</b><span>En préparation</span></div>
            <div className="gr"><b>{count('ready')}</b><span>Prêtes</span></div>
            <div className="mu"><b>{count('served')}</b><span>Servies</span></div>
          </div>
          <div className="otable" role="table">
            <div className="ot-h" role="row"><span>N°</span><span>Table</span><span>Client</span><span>Statut</span><span>Heure</span><span className="r">Montant</span></div>
            {recent.map(o => (
              <div className="ot-r" role="row" key={o._id}>
                <span>#{o.number}</span><span><i className="tb">{o.table}</i></span><span className="cl">{o.customerName}</span>
                <span><em className={'chip ' + ST[o.status][1]}>{ST[o.status][0]}</em></span><span className="mu">{hhmm(o.createdAt)}</span><b className="r">{fcfa(o.total)}</b>
              </div>))}
            {!recent.length && <div className="ops-muted" style={{ padding: 16 }}>Aucune commande aujourd'hui.</div>}
          </div>
        </section>

        <section className="ops-panel">
          <h2>Plats les plus commandés</h2>
          {!top.length && <div className="ops-muted">Pas encore de commandes.</div>}
          <div className="bars">{top.map(([n, q]) => <div key={n} className="bar-r"><div className="bl"><span>{n}</span><b>{q}</b></div><div className="bt"><i style={{ width: (q / max * 100) + '%' }} /></div></div>)}</div>
        </section>
      </div>
    </StaffShell>
  );
}

