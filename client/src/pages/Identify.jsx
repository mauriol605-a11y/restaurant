import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { Icon, Logo } from '../components.jsx';
import { BRAND } from '../brand.js';

// Page d'accueil : le QR ouvre le site ici (/ ou /t/N, la table est alors déjà remplie).
export default function Identify() {
  const { table: qrTable } = useParams();
  const [qs] = useSearchParams();
  const qrCode = /^\d{4}$/.test(qs.get('c') || '') ? qs.get('c') : '';
  const { customer, setCustomer } = useStore();
  const nav = useNavigate();
  const t = Number(qrTable);
  const validQr = Number.isInteger(t) && t >= 1 && t <= 99;
  const [f, setF] = useState({ name: customer.name, phone: customer.phone, table: validQr ? String(t) : customer.table, code: qrCode || customer.code || '', ok: !!customer.name });
  const scanned = !!(validQr && qrCode);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (qrTable && !validQr) return <Navigate to="/" replace />;

  const submit = (e) => {
    e.preventDefault();
    const n = Number(f.table);
    if (!Number.isInteger(n) || n < 1 || n > 99) return setErr('Indiquez le numéro de votre table (il est sur le support QR).');
    if (!f.name.trim()) return setErr('Indiquez votre nom.');
    if (f.phone.replace(/\D/g, '').length < 8) return setErr('Indiquez un numéro de téléphone valide.');
    if (!/^\d{4}$/.test(f.code.trim())) return setErr('Indiquez le code à 4 chiffres inscrit sur votre table, à côté du QR code.');
    if (!f.ok) return setErr('Veuillez accepter l\'utilisation de vos informations pour passer commande.');
    setCustomer({ name: f.name.trim(), phone: f.phone.trim(), table: String(n), code: f.code.trim() });
    nav('/carte');
  };

  return (
    <div className="welcome">
      <img className="bg" src="/img/accueil.jpg" alt="" />
      <div className="veil" />
      <div className="wrap">
        <header className="w-top"><Logo color="#fff" /></header>
        <div className="w-title">
          <span className="w-kicker">{BRAND.tagline}</span>
          <h1 className="h">Bienvenue chez Ci&nbsp;Gusta</h1>
          <p>Commandez depuis votre table, sans attendre. Trois informations et c'est parti.</p>
        </div>
        <form className="w-card" onSubmit={submit} noValidate>
          <label className="w-table">
            <span className="w-ico"><Icon name="utensils" size={22} /></span>
            <span className="w-lbl">Numéro de votre table</span>
            <input value={f.table} onChange={set('table')} inputMode="numeric" maxLength={2} placeholder="12" aria-label="Numéro de table" />
          </label>
          <label className="w-field"><Icon name="user" size={20} /><input value={f.name} onChange={set('name')} autoComplete="name" placeholder="Votre nom" aria-label="Votre nom" /></label>
          <label className="w-field"><Icon name="phone" size={20} /><input value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="Votre téléphone" aria-label="Votre téléphone" /></label>
          {scanned
            ? <div className="w-verified"><Icon name="check" size={18} stroke={3} /> Table {f.table} vérifiée par le QR code</div>
            : <label className="w-field"><Icon name="alert" size={20} /><input value={f.code} onChange={set('code')} inputMode="numeric" maxLength={4} placeholder="Code de la table (4 chiffres)" aria-label="Code de la table" /></label>}
          <label className="w-consent"><input type="checkbox" checked={f.ok} onChange={e => setF({ ...f, ok: e.target.checked })} /><span>J'accepte que Ci Gusta utilise mon nom et mon téléphone pour ma commande. <Link to="/confidentialite">En savoir plus</Link></span></label>
          {err && <div className="err" role="alert">{err}</div>}
          <button className="send" type="submit">Voir la carte <Icon name="arrow" size={22} /></button>
          <div className="w-note">Aucun compte à créer · Aucune application à installer</div>
        </form>
      </div>
    </div>
  );
}

