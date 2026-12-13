import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { useStore } from '../store.jsx';
import { Back } from '../components.jsx';

export default function Cart() {
  const { customer, setCustomer, cart, setCart, remove, total, rememberOrder } = useStore();
  const nav = useNavigate();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!customer.table) return <Navigate to="/" replace />;

  const send = async () => {
    if (!customer.name.trim()) return setErr('Indiquez votre nom.');
    if (customer.phone.replace(/\D/g, '').length < 8) return setErr('Indiquez un numéro de téléphone valide.');
    setBusy(true); setErr('');
    try {
      const o = await api('/orders', { method: 'POST', body: { customerName: customer.name, phone: customer.phone, table: Number(customer.table), note, items: cart.map(l => ({ dishId: l.dishId, qty: l.qty, note: l.note })) } });
      rememberOrder(o); setCart([]);
      nav('/espace', { replace: true, state: { justSent: o.number } });
    } catch (e) { setErr(e.message); setBusy(false); }
  };

  return (
    <div className="shell"><div className="phone"><div className="page">
      <div className="row"><Back to="/carte" label="La carte" /><h1 className="h" style={{ margin: 0, fontSize: 30 }}>Mon panier</h1></div>
      <div className="col" style={{ background: 'var(--sand)', borderRadius: 20, padding: '14px 16px', gap: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><div><div className="lbl">Votre commande</div><div className="mute" style={{ fontSize: 13, marginTop: 3 }}>La cuisine saura à qui l'apporter.</div></div><div style={{ textAlign: 'right' }}><div className="lbl">Table</div><div className="h" style={{ fontSize: 34, lineHeight: 1, color: 'var(--red)' }}>{customer.table}</div></div></div>
        <input className="in" value={customer.name} onChange={e => setCustomer({ ...customer, name: e.target.value })} autoComplete="name" placeholder="Votre nom" aria-label="Votre nom" />
        <input className="in" value={customer.phone} onChange={e => setCustomer({ ...customer, phone: e.target.value })} inputMode="tel" autoComplete="tel" placeholder="Téléphone, ex. +229 01 97 00 00 00" aria-label="Téléphone" />
      </div>
      {cart.length === 0 ? (
        <div className="card mute" style={{ textAlign: 'center', padding: 32 }}>Votre panier est vide.<div style={{ marginTop: 14 }}><Link to="/carte" className="btn soft sm auto" style={{ display: 'inline-flex' }}>Voir la carte</Link></div></div>
      ) : (
        <div className="card col" style={{ gap: 14 }}>
          {cart.map((l, i) => (
            <div key={i} className="row">
              <div className="tile" style={{ width: 64, height: 64, borderRadius: 14 }}><img src={l.photo} alt="" /></div>
              <div className="grow"><div style={{ fontWeight: 700 }}>{l.name}</div>{l.note && <div className="mute" style={{ fontSize: 13 }}>{l.note}</div>}
                <div className="row" style={{ gap: 8, marginTop: 6 }}>
                  <button className="round" style={{ width: 34, height: 34, fontSize: 16 }} onClick={() => l.qty > 1 ? setCart(cart.map((x, j) => j === i ? { ...x, qty: x.qty - 1 } : x)) : remove(i)} aria-label="Moins">−</button>
                  <b>{l.qty}</b>
                  <button className="round" style={{ width: 34, height: 34, fontSize: 16 }} onClick={() => setCart(cart.map((x, j) => j === i ? { ...x, qty: x.qty + 1 } : x))} aria-label="Plus">+</button>
                </div></div>
              <div style={{ fontWeight: 800, textAlign: 'right' }}>{fcfa(l.price * l.qty)}</div>
            </div>
          ))}
        </div>
      )}
      <label className="col" style={{ gap: 6 }}><span className="lbl">Une remarque pour la cuisine ?</span><textarea className="in" value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="Allergie, piment à part…" /></label>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}><span className="mute" style={{ fontWeight: 600 }}>Total</span><span className="h" style={{ fontSize: 34 }}>{fcfa(total)}</span></div>
      <button className="btn red" disabled={!cart.length || busy} onClick={send}>{busy ? 'Envoi…' : 'Envoyer en cuisine →'}</button>
      <div className="mute" style={{ textAlign: 'center', fontSize: 12 }}>Le règlement se fait à la fin du repas.</div>
    </div></div></div>
  );
}
