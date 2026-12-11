import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store.jsx';

export default function Identify() {
  const { table: qrTable } = useParams();
  const { customer, setCustomer } = useStore();
  const nav = useNavigate();
  const [f, setF] = useState({ name: customer.name, phone: customer.phone, table: qrTable || customer.table });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    const digits = f.phone.replace(/\D/g, '');
    if (!f.name.trim()) return setErr('Indiquez votre nom.');
    if (digits.length < 8) return setErr('Indiquez un numéro de téléphone valide.');
    const t = Number(f.table);
    if (!Number.isInteger(t) || t < 1) return setErr('Indiquez le numéro de votre table.');
    setCustomer({ name: f.name.trim(), phone: f.phone.trim(), table: String(t) });
    nav('/carte');
  };

  return (
    <div className="phone">
      <div className="hero" style={{ height: 290 }}>
        <img src="/img/chef.jpg" alt="" />
        <div className="in-hero"><span className="h" style={{ fontSize: 22 }}>Chez Marcel</span></div>
      </div>
      <form className="sheet col" style={{ gap: 14, paddingBottom: 30 }} onSubmit={submit}>
        {qrTable && <span className="pill" style={{ background: '#DDF3EA', color: 'var(--green)', alignSelf: 'flex-start' }}>Table {qrTable} reconnue</span>}
        <div>
          <h1 className="h" style={{ fontSize: 34, lineHeight: 1.02, margin: 0 }}>Qui dîne à cette table ?</h1>
          <div className="mute" style={{ fontSize: 14, marginTop: 6 }}>La cuisine saura à qui apporter chaque plat.</div>
        </div>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Nom</span><input className="in" value={f.name} onChange={set('name')} autoComplete="name" placeholder="Camille Durand" /></label>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Téléphone</span><input className="in" value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="06 12 34 56 78" /></label>
        <label className="col" style={{ gap: 6, width: 120 }}><span className="lbl">N° de table</span><input className="in" value={f.table} onChange={set('table')} inputMode="numeric" style={{ textAlign: 'center', fontWeight: 800, fontSize: 22 }} /></label>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn red" type="submit">Voir la carte →</button>
        <div className="mute" style={{ textAlign: 'center', fontSize: 12 }}>Aucun compte à créer · Aucune application à installer</div>
      </form>
    </div>
  );
}
