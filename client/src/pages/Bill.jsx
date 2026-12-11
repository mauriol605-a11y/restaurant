import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api, euro } from '../api.js';
import { useStore } from '../store.jsx';

export default function Bill() {
  const { customer } = useStore();
  const [orders, setOrders] = useState(null);
  const [split, setSplit] = useState(1);
  const [tip, setTip] = useState(0);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (customer.name) api('/orders/lookup', { method: 'POST', body: { table: Number(customer.table), phone: customer.phone } }).then(setOrders).catch(e => setErr(e.message)); }, []);
  if (!customer.name) return <Navigate to="/identification" replace />;
  const lines = (orders || []).flatMap(o => o.items);
  const sub = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const total = sub + Math.round(sub * tip / 100);
  const ask = async () => { try { await api('/calls', { method: 'POST', body: { table: Number(customer.table), type: 'bill', customerName: customer.name } }); setSent(true); } catch (e) { setErr(e.message); } };
  return (
    <div className="phone"><div className="page col" style={{ gap: 14 }}>
      <div className="top"><Link to={orders?.length ? `/suivi/${orders[orders.length - 1]._id}` : '/carte'} className="round" aria-label="Retour">←</Link><h1 className="h" style={{ margin: 0, fontSize: 32 }}>L'addition</h1></div>
      {!orders && !err && <div className="mute">Chargement…</div>}
      {orders && !lines.length && <div className="card mute">Aucune commande sur cette table pour l'instant.</div>}
      {lines.length > 0 && <>
        <div className="card col" style={{ gap: 10 }}>
          {lines.map((l, i) => <div key={i} className="row"><span className="grow">{l.qty} × {l.name}</span><b>{euro(l.price * l.qty)}</b></div>)}
          <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 10, alignItems: 'baseline' }}><span className="grow mute">Total TTC</span><span className="h" style={{ fontSize: 32 }}>{euro(total)}</span></div>
        </div>
        <div><div className="lbl" style={{ marginBottom: 8 }}>Partager l'addition</div>
          <div className="row" style={{ background: 'var(--sand)', borderRadius: 20, padding: '10px 12px 10px 18px' }}><div className="grow"><b>{split} personne{split > 1 ? 's' : ''}</b><div className="mute" style={{ fontSize: 13 }}>{euro(Math.ceil(total / split))} chacune</div></div>
            <button className="round" style={{ background: '#fff' }} onClick={() => setSplit(Math.max(1, split - 1))} aria-label="Moins">−</button><b>{split}</b><button className="round" style={{ background: '#fff' }} onClick={() => setSplit(split + 1)} aria-label="Plus">+</button></div></div>
        <div><div className="lbl" style={{ marginBottom: 8 }}>Pourboire (facultatif)</div>
          <div className="row" style={{ gap: 8 }}>{[0, 5, 10].map(t => <button key={t} className="btn sm" style={{ background: tip === t ? 'var(--ink)' : 'var(--sand)', color: tip === t ? '#fff' : 'var(--ink)' }} onClick={() => setTip(t)}>{t ? t + ' %' : 'Non'}</button>)}</div></div>
        {err && <div className="err">{err}</div>}
        {sent ? <div className="pill" style={{ background: '#DDF3EA', color: 'var(--green)', alignSelf: 'flex-start' }}>Un serveur arrive avec le terminal de paiement</div>
          : <button className="btn red" onClick={ask}>Prévenir le serveur · {euro(total)}</button>}
        <div className="mute" style={{ textAlign: 'center', fontSize: 12 }}>Le règlement se fait au serveur, à votre table.</div>
      </>}
    </div></div>
  );
}
