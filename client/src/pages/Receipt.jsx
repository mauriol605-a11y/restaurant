import React, { useEffect, useState } from 'react';
import { t, useLang, dn } from '../i18n.js';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { BRAND } from '../brand.js';
import { Logo } from '../components.jsx';

const METHOD = { cash: 'Espèces', momo: 'Mobile Money', card: 'Carte' };

// Reçu client : à imprimer ou enregistrer en PDF depuis le navigateur.
export default function Receipt() {
  useLang();
  const { id } = useParams();
  const k = useSearchParams()[0].get('k') || '';
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api(`/orders/${id}?k=${encodeURIComponent(k)}`).then(setO).catch(e => setErr(e.message)); }, [id, k]);
  if (err) return <div className="receipt-wrap"><div className="err">{err}</div></div>;
  if (!o) return <div className="receipt-wrap mute">{t("Chargement…")}</div>;
  const d = new Date(o.createdAt);
  return (
    <div className="receipt-wrap">
      <article className="receipt" aria-label={t("Reçu")}>
        <div style={{ alignSelf: 'center' }}><Logo size={52} /></div>
        <div className="mute" style={{ textAlign: 'center', fontSize: 13 }}>{BRAND.tagline || ''}</div>
        <hr />
        <div className="row"><span className="grow">{t('Commande n°')} {o.number}</span><span>{t('Table')} {o.table}</span></div>
        <div className="mute" style={{ fontSize: 13 }}>{d.toLocaleDateString('fr-FR')} à {d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · {o.customerName}</div>
        <hr />
        {o.items.map((l, i) => <div key={i} className="row"><span className="grow">{l.qty} × {dn(l)}{l.options?.length > 0 && <small className="mute"> ({l.options.map(p => p.label).join(', ')})</small>}</span><span>{fcfa(l.price * l.qty)}</span></div>)}
        <hr />
        <div className="row"><b className="grow">{t("Total TTC")}</b><b className="h" style={{ fontSize: 22 }}>{fcfa(o.total)}</b></div>
        <div className="mute" style={{ fontSize: 13 }}>{o.paid ? `${t('Réglé')} : ${t(METHOD[o.payMethod] || '')}` : t('À régler à la table')}</div>
        <div style={{ textAlign: 'center', fontWeight: 700, marginTop: 8 }}>{t("Merci de votre visite !")}</div>
      </article>
      <div className="row no-print" style={{ gap: 10, maxWidth: 380, margin: '16px auto' }}>
        <button className="btn red" onClick={() => window.print()}>{t("Imprimer / enregistrer en PDF")}</button>
        <Link to={`/suivi/${id}?k=${k}`} className="btn line">{t("Retour")}</Link>
      </div>
    </div>
  );
}
