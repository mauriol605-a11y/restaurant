import React, { useState } from 'react';
import { t, useLang } from '../i18n.js';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { Icon, Logo, LangSwitch } from '../components.jsx';
import { BRAND } from '../brand.js';

// Page d'accueil : le QR ouvre le site ici (/ ou /t/N, la table est alors déjà remplie).
export default function Identify() {
  useLang();
  const { table: qrTable } = useParams();
  const [qs] = useSearchParams();
  const qrCode = /^\d{4}$/.test(qs.get('c') || '') ? qs.get('c') : '';
  const { customer, setCustomer } = useStore();
  const nav = useNavigate();
  const tn = Number(qrTable);
  const validQr = Number.isInteger(tn) && tn >= 1 && tn <= 99;
  const [first0, ...rest0] = (customer.name || '').trim().split(/\s+/);
  const [f, setF] = useState({ first: first0 || '', last: rest0.join(' '), phone: customer.phone, table: validQr ? String(tn) : customer.table, code: qrCode || customer.code || '', ok: !!customer.name });
  const scanned = !!(validQr && qrCode);
  // Table figée : fixée par le QR code scanné (ou mémorisée depuis un scan précédent). Le client ne peut pas la modifier.
  const locked = scanned || !!(!qrTable && customer.table && customer.code);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (qrTable && !validQr) return <Navigate to="/" replace />;

  const submit = (e) => {
    e.preventDefault();
    const n = Number(f.table);
    if (!Number.isInteger(n) || n < 1 || n > 99) return setErr(t("Indiquez le numéro de votre table (il est sur le support QR)."));
    if (!f.first.trim() || !f.last.trim()) return setErr(t("Indiquez votre prénom et votre nom."));
    if (f.phone.replace(/\D/g, '').length < 8) return setErr(t("Indiquez un numéro de téléphone valide."));
    if (!/^\d{4}$/.test(f.code.trim())) return setErr(t("Indiquez le code à 4 chiffres inscrit sur votre table, à côté du QR code."));
    if (!f.ok) return setErr(t("Veuillez accepter l'utilisation de vos informations pour passer commande."));
    setCustomer({ name: `${f.first.trim()} ${f.last.trim()}`, phone: f.phone.trim(), table: String(n), code: f.code.trim() });
    nav('/carte');
  };

  return (
    <div className="welcome">
      <img className="bg" src="/img/accueil.jpg" alt="" />
      <div className="veil" />
      <div className="wrap">
        <header className="w-top"><Logo color="#fff" /><LangSwitch /></header>
        <div className="w-title">
          <span className="w-kicker">{t(BRAND.tagline)}</span>
          <h1 className="h">{t('Bienvenue chez')} {BRAND.name}</h1>
          <p>{t("Commandez depuis votre table, sans attendre. Trois informations et c'est parti.")}</p>
        </div>
        <form className="w-card" onSubmit={submit} noValidate>
          {locked
            ? <div className="w-locked" role="status"><span className="w-ico"><Icon name="utensils" size={22} /></span><div><span className="w-lbl">{t("Votre table")}</span><b>{t('Table')} {f.table}</b></div><span className="w-lock"><Icon name="shield" size={16} stroke={2.4} />{t('Vérifiée par le QR code')}</span></div>
            : <label className="w-table">
              <span className="w-ico"><Icon name="utensils" size={22} /></span>
              <span className="w-lbl">{t("Numéro de votre table")}</span>
              <input value={f.table} onChange={set('table')} inputMode="numeric" maxLength={2} placeholder="12" aria-label={t("Numéro de table")} />
            </label>}
          <div className="w-two">
            <label className="w-field"><Icon name="user" size={20} /><input value={f.first} onChange={set('first')} autoComplete="given-name" placeholder={t("Prénom")} aria-label={t("Prénom")} /></label>
            <label className="w-field"><Icon name="user" size={20} /><input value={f.last} onChange={set('last')} autoComplete="family-name" placeholder={t("Nom")} aria-label={t("Nom")} /></label>
          </div>
          <label className="w-field"><Icon name="phone" size={20} /><input value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder={t("Votre téléphone")} aria-label={t("Votre téléphone")} /></label>
          {!locked && <label className="w-field"><Icon name="alert" size={20} /><input value={f.code} onChange={set('code')} inputMode="numeric" maxLength={4} placeholder={t("Code de la table (4 chiffres)")} aria-label={t("Code de la table")} /></label>}
          <label className="w-consent"><input type="checkbox" checked={f.ok} onChange={e => setF({ ...f, ok: e.target.checked })} /><span>{t("J'accepte que {name} utilise mon nom et mon téléphone pour ma commande.", { name: BRAND.name })} <Link to="/confidentialite">{t("En savoir plus")}</Link></span></label>
          {err && <div className="err" role="alert">{err}</div>}
          <button className="send" type="submit">{t("Voir la carte")} <Icon name="arrow" size={22} /></button>
          <div className="w-note">{t("Aucun compte à créer · Aucune application à installer")}</div>
        </form>
      </div>
    </div>
  );
}

