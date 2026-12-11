import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, euro } from '../api.js';
import { useStore } from '../store.jsx';

export default function Cart() {
  const { customer, cart, setCart, add, dec, remove, total, rememberOrder } = useStore();
  const nav = useNavigate();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!customer.name) return <Navigate to="/identification" replace />;

  const send = async () => {
    setBusy(true); setErr('');
    try {
      const o = await api('/orders', { method: 'POST', body: { customerName: customer.name, phone: customer.phone, table: Number(customer.table), note, items: cart.map(l => ({ dishId: l.dishId, qty: l.qty, note: l.note })) } });
      rememberOrder(o); setCart([]);
      nav(`/suivi/${o._id}`, { replace: true });
    } catch (e) { setErr(e.message); setBusy(false); }
  };

  return (
    <div className="phone"><div className="page col" style={{ gap: 14 }}>
      <div className="top"><Link to="/carte" className="round" aria-label="Retour">←</Link><h1 className="h" style={{ margin: 0, fontSize: 32 }}>Mon panier</h1></div>
      <div className="row" style={{ background: 'var(--sand)', borderRadius: 20, padding: '14px 16px', justifyContent: 'space-between' }}>
        <div><div className="lbl">Commande de</div><div style={{ fontSize: 17, fontWeight: 700, marginTop: 3 }}>{customer.name}</div></div>
        <div style={{ textAlign: 'right' }}><div className="lbl">Table</div><div className="h" style={{ fontSize: 34, lineHeight: 1, color: 'var(--red)' }}>{customer.table}</div></div>
      </div>
      {cart.length === 0 ? (
        <div className="card mute" style={{ textAlign: 'center', padding: 32 }}>Votre panier est vide.<div style={{ marginTop: 14 }}><Link to="/carte" className="btn soft sm" style={{ display: 'inline-flex' }}>Voir la carte</Link></div></div>
      ) : (
        <div className="card col" style={{ gap: 14 }}>
          {cart.map((l, i) => (
            <div key={i} className="row">
              <div className="tile" style={{ width: 64, height: 64, borderRadius: 14 }}><img src={l.photo} alt="" /></div>
              <div className="grow"><div style={{ fontWeight: 700 }}>{l.name}</div>{l.note && <div className="mute" style={{ fontSize: 13 }}>{l.note}</div>}
                <div className="row" style={{ gap: 8, marginTop: 6 }}>
                  <button className="round" style={{ width: 32, height: 32, fontSize: 16 }} onClick={() => l.qty > 1 ? setCart(cart.map((x, j) => j === i ? { ...x, qty: x.qty - 1 } : x)) : remove(i)} aria-label="Moins">−</button>
                  <b>{l.qty}</b>
                  <button className="round" style={{ width: 32, height: 32, fontSize: 16 }} onClick={() => setCart(cart.map((x, j) => j === i ? { ...x, qty: x.qty + 1 } : x))} aria-label="Plus">+</button>
                </div></div>
              <div style={{ fontWeight: 800 }}>{euro(l.price * l.qty)}</div>
            </div>
          ))}
        </div>
      )}
      <label className="col" style={{ gap: 6 }}><span className="lbl">Une remarque pour la cuisine ?</span><textarea className="in" value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="Allergie, occasion…" /></label>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8 }}><span className="mute" style={{ fontWeight: 600 }}>Total</span><span className="h" style={{ fontSize: 38 }}>{euro(total)}</span></div>
      <button className="btn red" disabled={!cart.length || busy} onClick={send}>{busy ? 'Envoi…' : 'Envoyer en cuisine →'}</button>
      <div className="mute" style={{ textAlign: 'center', fontSize: 12 }}>Le règlement se fait à la fin du repas.</div>
    </div></div>
  );
}
