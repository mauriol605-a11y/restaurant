import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { Back } from '../components.jsx';
import { BRAND, DEMO_TABLE } from '../brand.js';

// /t/:table  : déjà identifié sur cet appareil → direct à la carte ; sinon formulaire.
export default function Identify() {
  const { table: qrTable } = useParams();
  const { customer, setCustomer } = useStore();
  const nav = useNavigate();
  const t = Number(qrTable);
  const validQr = Number.isInteger(t) && t >= 1 && t <= 99;
  const known = customer.name && customer.phone;
  const [f, setF] = useState({ name: customer.name, phone: customer.phone, table: validQr ? String(t) : customer.table });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => { if (known && validQr && String(t) !== customer.table) setCustomer({ ...customer, table: String(t) }); }, []); // eslint-disable-line
  if (known && validQr) return <Navigate to="/carte" replace />;
  if (qrTable && !validQr) return <Navigate to="/" replace />;

  const submit = (e) => {
    e.preventDefault();
    if (!f.name.trim()) return setErr('Indiquez votre nom.');
    if (f.phone.replace(/\D/g, '').length < 8) return setErr('Indiquez un numéro de téléphone valide.');
    const n = Number(f.table);
    if (!Number.isInteger(n) || n < 1) return setErr('Indiquez le numéro de votre table.');
    setCustomer({ name: f.name.trim(), phone: f.phone.trim(), table: String(n) });
    nav('/carte');
  };

  return (
    <div className="shell"><div className="phone">
      <div className="hero" style={{ height: 250 }}>
        <img src="/img/resto.jpg" alt="" style={{ objectPosition: '50% 30%' }} />
        <div className="top"><Back to="/" variant="glass" label="Scanner" /></div>
        <div className="in-hero"><span className="h" style={{ fontSize: 22 }}>{BRAND.name}</span></div>
      </div>
      <form className="sheet col" style={{ gap: 14, paddingBottom: 30 }} onSubmit={submit}>
        {f.table && <span className="pill" style={{ background: '#DDF3EA', color: 'var(--green)', alignSelf: 'flex-start' }}>Table {f.table}</span>}
        <div>
          <h1 className="h" style={{ fontSize: 32, lineHeight: 1.04, margin: 0 }}>Qui dîne à cette table ?</h1>
          <div className="mute" style={{ fontSize: 14, marginTop: 6 }}>La cuisine saura à qui apporter chaque plat.</div>
        </div>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Nom</span><input className="in" value={f.name} onChange={set('name')} autoComplete="name" placeholder="Ex. Afi Houngbo" /></label>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Téléphone</span><input className="in" value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="+229 01 97 00 00 00" /></label>
        <label className="col" style={{ gap: 6, width: 130 }}><span className="lbl">N° de table</span><input className="in" value={f.table} onChange={set('table')} inputMode="numeric" style={{ textAlign: 'center', fontWeight: 800, fontSize: 22 }} placeholder={String(DEMO_TABLE)} /></label>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn red" type="submit">Voir la carte →</button>
        <div className="mute" style={{ textAlign: 'center', fontSize: 12 }}>Aucun compte à créer · Aucune application à installer</div>
      </form>
    </div></div>
  );
}
